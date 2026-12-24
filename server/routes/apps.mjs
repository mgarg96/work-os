import { withRoleType, ROLE_TYPE_LABEL, normalizeRoleType } from "../role-type.mjs";
import { readApp, writeApp, deleteApp, appendLog, readProfile, readPosting, readPreInc42, writeDoc, readDoc, deleteDoc, readExperienceFile , appendOrMergeLog } from "../store.mjs";
import { newLogId, newEmailDocId, newLinkedinDocId, newReferralQuestionDocId } from "../ids.mjs";
import { evaluateFit } from "../fit.mjs";
import { loadCorpus, corpusForFit, loadCorpusFiles, generateEmail, generateLinkedinMessage, generateReferralQuestionAnswer } from "../tailor.mjs";
import { stripMarkers } from "../render.mjs";

// Shared by both referral generators below — the user's current (first-
// listed) employer, trimmed to a one-line context block. Neither generator
// is given the full experience corpus; this is the only work-history input
// either of them sees.
async function loadCurrentRole(profile) {
  const current = (profile.experience || [])[0] || null;
  if (!current) return null;
  const overview = await readExperienceFile(current.id, "overview.md").catch(() => null);
  return {
    company: current.org,
    role: current.role,
    overview: overview?.content ? overview.content.slice(0, 2_000) : (current.summary || ""),
  };
}

export default async function appsRoutes(app) {
  app.post("/api/apps", async (req, reply) => {
    const a = req.body;
    if (!a?.id || !a?.company || !a?.role) {
      reply.code(400);
      return { error: "missing id/company/role" };
    }
    a.updatedAt = a.updatedAt || new Date().toISOString();
    a.createdAt = a.createdAt || a.updatedAt;
    await writeApp(a);
    return { ok: true, app: a };
  });

  app.get("/api/apps/:id", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    return a;
  });

  app.patch("/api/apps/:id", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const patch = req.body || {};
    const merged = { ...a, ...patch };
    merged.updatedAt = new Date().toISOString();

    if (patch.stage === "submitted" && !a.submittedAt) {
      merged.submittedAt = new Date().toISOString();
    }
    await writeApp(merged);

    // Auto-log stage moves only when the client hasn't already logged
    // locally (the reducer's MOVE_STAGE handler does the same thing).
    const clientLogged = req.headers["x-client-logged"] === "1";
    if (patch.stage && patch.stage !== a.stage && !clientLogged) {
      await appendLog({
        id: newLogId(),
        at: merged.updatedAt,
        kind: patch.stage === "submitted" ? "submit" : "edit",
        appId: a.id,
        title: `Moved ${a.company} → ${patch.stage[0].toUpperCase() + patch.stage.slice(1)}`,
        detail: `${a.role} · ${a.stage} → ${patch.stage}.`,
        restorable: patch.stage !== "submitted",
        inverse: { kind: "stage-move", payload: { appId: a.id, fromStage: a.stage, toStage: patch.stage } },
      });
    }

    // Auto-log company-metadata edits as one revertable entry per gesture so
    // the user can undo a bad manual override. The "before" snapshot captures
    // only the keys that changed — re-applied verbatim by the logs revert.
    const COMPANY_KEYS = [
      "companyStage", "companyHeadcount", "companyHQ", "companyFounded", "companyFunding",
      "companyIndustry", "companyWebsite", "companyMeta", "remoteOk", "jobCountry",
      "roleType",
    ];
    if (!clientLogged) {
      const changed = COMPANY_KEYS.filter(k => Object.prototype.hasOwnProperty.call(patch, k) && patch[k] !== a[k]);
      if (changed.length) {
        const before = {};
        for (const k of changed) before[k] = a[k] ?? null;
        const roleOnly = changed.length === 1 && changed[0] === "roleType";
        // Same fields edited again within 10 minutes (form autosave) update one
        // entry; the oldest `before` wins so a revert undoes the whole burst.
        await appendOrMergeLog({
          id: newLogId(),
          at: merged.updatedAt,
          kind: "edit",
          appId: a.id,
          mergeKey: `meta:${a.id}:${[...changed].sort().join(",")}`,
          title: roleOnly
            ? `Changed role type — ${a.company} → ${ROLE_TYPE_LABEL[normalizeRoleType(patch.roleType)] || patch.roleType}`
            : `Edited company info — ${a.company}`,
          detail: roleOnly
            ? `${a.role} · was ${ROLE_TYPE_LABEL[normalizeRoleType(a.roleType) || "product"]}.`
            : `Updated ${changed.join(", ")}.`,
          restorable: true,
          inverse: { kind: "company-meta-edit", payload: { appId: a.id, before } },
        }, {
          merge: (prev, next) => ({ ...next, id: prev.id,
            detail: roleOnly ? prev.detail : next.detail,
            inverse: { ...prev.inverse, payload: { ...prev.inverse.payload, before: { ...next.inverse.payload.before, ...prev.inverse.payload.before } } } }),
        });
      }
    }

    // Recruiter contact (name/LinkedIn/email) — same generic snapshot-revert
    // mechanism as the company-meta block above, just keyed on one nested
    // field. The client always sends the full merged recruiter object (never
    // a partial patch), so this snapshot/restore is safe.
    if (!clientLogged && Object.prototype.hasOwnProperty.call(patch, "recruiter")
        && JSON.stringify(patch.recruiter) !== JSON.stringify(a.recruiter || null)) {
      await appendOrMergeLog({
        id: newLogId(),
        at: merged.updatedAt,
        kind: "edit",
        appId: a.id,
        mergeKey: `recruiter:${a.id}`,
        title: `Edited recruiter info — ${a.company}`,
        detail: `${patch.recruiter?.name || patch.recruiter?.email || patch.recruiter?.linkedinUrl || "recruiter details"} updated.`,
        restorable: true,
        inverse: { kind: "company-meta-edit", payload: { appId: a.id, before: { recruiter: a.recruiter ?? null } } },
      });
    }

    return merged;
  });

  // ---- How the application was sent ----
  // app.submissions = [{id, channel, date, via, contactName, contactRole,
  // contactUrl, contactEmail, emailSource, note, outcome, loggedAt}]. One
  // entry per method (and per person). `markSubmitted` also moves a drafting
  // application to Submitted; without it the entries are just logged (e.g. a
  // referral asked for before applying).
  const SUB_CHANNELS = { portal: "Job portal", linkedin: "LinkedIn message", email: "Email", referral: "Referral request", other: "Other" };
  const SUB_OUTCOMES = ["sent", "replied", "referred", "no-reply", "failed"];
  const cleanStr = (v, max = 400) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const cleanSubmission = (e) => {
    if (!e || !SUB_CHANNELS[e.channel]) return null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") ? e.date : new Date().toISOString().slice(0, 10);
    return {
      id: `sub_${Math.random().toString(36).slice(2, 10)}`,
      channel: e.channel, date,
      via: cleanStr(e.via, 120),
      contactName: cleanStr(e.contactName, 120),
      contactRole: ["recruiter", "hiring-manager", "employee", "other", ""].includes(e.contactRole) ? (e.contactRole || "") : "",
      contactUrl: cleanStr(e.contactUrl, 300),
      contactEmail: cleanStr(e.contactEmail, 200),
      emailSource: cleanStr(e.emailSource, 80),
      note: cleanStr(e.note, 1000),
      outcome: SUB_OUTCOMES.includes(e.outcome) ? e.outcome : "sent",
      loggedAt: new Date().toISOString(),
    };
  };

  app.post("/api/apps/:id/submissions", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const entries = (Array.isArray(req.body?.entries) ? req.body.entries : []).map(cleanSubmission).filter(Boolean);
    if (!entries.length) { reply.code(400); return { error: "pick at least one way the application was sent" }; }
    const now = new Date().toISOString();
    const merged = { ...a, submissions: [...(a.submissions || []), ...entries], updatedAt: now };
    const moving = !!req.body?.markSubmitted && a.stage !== "submitted";
    if (moving) {
      merged.stage = "submitted";
      if (!a.submittedAt) merged.submittedAt = now;
    }
    await writeApp(merged);
    const names = entries.map(e => SUB_CHANNELS[e.channel] + (e.contactName ? ` (${e.contactName})` : "")).join(", ");
    await appendLog({
      id: newLogId(), at: now, kind: "submit", appId: a.id,
      title: moving ? `Moved ${a.company} → Submitted` : `Logged how it was sent — ${a.company}`,
      detail: `${a.role} · via ${names}.`,
      restorable: false,
    }).catch(() => {});
    return { app: merged };
  });

  app.patch("/api/apps/:id/submissions/:sid", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const cur = (a.submissions || []).find(s => s.id === req.params.sid);
    if (!cur) { reply.code(404); return { error: "no such entry" }; }
    const p = req.body || {};
    const next = { ...cur };
    if (SUB_OUTCOMES.includes(p.outcome)) next.outcome = p.outcome;
    if (typeof p.note === "string") next.note = cleanStr(p.note, 1000);
    const merged = { ...a, submissions: a.submissions.map(s => s.id === cur.id ? next : s), updatedAt: new Date().toISOString() };
    await writeApp(merged);
    return { app: merged };
  });

  app.delete("/api/apps/:id/submissions/:sid", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const merged = { ...a, submissions: (a.submissions || []).filter(s => s.id !== req.params.sid), updatedAt: new Date().toISOString() };
    await writeApp(merged);
    return { app: merged };
  });

  app.delete("/api/apps/:id", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    await deleteApp(req.params.id);
    await appendLog({
      id: newLogId(),
      at: new Date().toISOString(),
      kind: "edit",
      appId: a.id,
      title: `Deleted application — ${a.company}`,
      detail: `${a.role}`,
      restorable: false,
    });
    return { ok: true };
  });

  app.post("/api/apps/:id/recompute-fit", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const posting = await readPosting(a.id);
    if (!posting) { reply.code(409); return { error: "no cached posting for this application" }; }
    const profile = await readProfile();
    const slugs = (profile.experience || []).map(e => e.id);
    const corpus = await loadCorpus({ experience: slugs });
    const careerNarrative = (await readPreInc42()) || "";

    // Same narrower corpus the drafting run scores with (tailor.mjs#corpusForFit).
    const fit = await evaluateFit({ posting: withRoleType(posting, a), profile, corpus: corpusForFit(corpus, a.contextMask), careerNarrative });
    const merged = { ...a, fit: fit.global, fitBreakdown: fit, updatedAt: new Date().toISOString() };
    await writeApp(merged);
    await appendLog({
      id: newLogId(), at: merged.updatedAt, kind: "fit", appId: a.id,
      title: `Recomputed fit — ${a.company}`,
      detail: `${a.role} · ${a.fit ?? "—"} → ${fit.global}/100.`,
      restorable: false,
    });
    return { app: merged, fit };
  });

  // Recruiter / hiring-manager referral-request email. Synchronous (single
  // short LLM call, same pattern as recompute-fit above) — no
  // background-job/genStatus plumbing. Requires recruiter contact info to
  // already be saved on the application (via the regular PATCH above) since
  // not every posting has one; the Email tab asks for it before offering
  // this button. Deliberately does NOT pass the cover letter or the full
  // experience corpus — this email only ever states one current-role
  // sentence, sourced from the user's most recent (first-listed) employer.
  app.post("/api/apps/:id/generate-email", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const recruiter = a.recruiter;
    if (!recruiter || !(recruiter.name || recruiter.linkedinUrl || recruiter.email)) {
      reply.code(400);
      return { error: "Add recruiter info (name, LinkedIn URL, or email) above before generating." };
    }

    const posting = await readPosting(a.id);
    const postingPayload = posting || {
      title: a.role, company: a.company, location: a.location,
      description: a.jobDescription, requirements: a.requirements, url: a.url,
    };

    const profile = await readProfile();
    const currentRole = await loadCurrentRole(profile);

    const result = await generateEmail({
      posting: postingPayload,
      profile,
      recruiter,
      currentRole,
      feedback: req.body?.feedback || "",
    });

    const isRegenerate = !!a.email?.docId;
    const emailId = a.email?.docId || newEmailDocId(a.id);
    const emailDoc = {
      id: emailId,
      type: "email",
      appId: a.id,
      title: stripMarkers(result.title || `Email — ${a.company}`),
      addressee: stripMarkers(result.addressee || recruiter.name || `${a.company} Recruiting`),
      subject: stripMarkers(result.subject || `${a.role} — ${profile.personal?.fullName || ""}`),
      body: stripMarkers(result.body || ""),
      versions: [],
      approvedAt: null,
    };
    await writeDoc(emailDoc);

    const at = new Date().toISOString();
    const merged = { ...a, email: { docId: emailId }, updatedAt: at };
    await writeApp(merged);

    await appendLog({
      id: newLogId(),
      at,
      kind: "generate",
      appId: a.id,
      docId: emailId,
      title: isRegenerate ? "Regenerated recruiter email" : "Drafted recruiter email",
      detail: `To ${recruiter.name || recruiter.email || "recruiter"} · ${(emailDoc.body || "").split(/\s+/).filter(Boolean).length} words.`,
      restorable: false,
    });

    return { app: merged, doc: emailDoc };
  });

  // Same referral ask as generate-email, reshaped for a LinkedIn DM. Shares
  // the recruiter-contact gate and the current-role lookup; the only real
  // difference is the prompt/generator and the doc's `type`.
  app.post("/api/apps/:id/generate-linkedin-message", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const recruiter = a.recruiter;
    if (!recruiter || !recruiter.linkedinUrl) {
      reply.code(400);
      return { error: "Add the recruiter's LinkedIn profile URL above before generating." };
    }

    const posting = await readPosting(a.id);
    const postingPayload = posting || {
      title: a.role, company: a.company, location: a.location,
      description: a.jobDescription, requirements: a.requirements, url: a.url,
    };

    const profile = await readProfile();
    const currentRole = await loadCurrentRole(profile);

    const result = await generateLinkedinMessage({
      posting: postingPayload,
      profile,
      recruiter,
      currentRole,
      feedback: req.body?.feedback || "",
    });

    const isRegenerate = !!a.linkedinMessage?.docId;
    const docId = a.linkedinMessage?.docId || newLinkedinDocId(a.id);
    const liDoc = {
      id: docId,
      type: "linkedin-message",
      appId: a.id,
      title: stripMarkers(result.title || `LinkedIn message — ${a.company}`),
      addressee: stripMarkers(result.addressee || recruiter.name || `${a.company} Recruiting`),
      body: stripMarkers(result.body || ""),
      versions: [],
      approvedAt: null,
    };
    await writeDoc(liDoc);

    const at = new Date().toISOString();
    const merged = { ...a, linkedinMessage: { docId }, updatedAt: at };
    await writeApp(merged);

    await appendLog({
      id: newLogId(),
      at,
      kind: "generate",
      appId: a.id,
      docId,
      title: isRegenerate ? "Regenerated LinkedIn message" : "Drafted LinkedIn message",
      detail: `To ${recruiter.name || recruiter.email || "recruiter"} · ${(liDoc.body || "").split(/\s+/).filter(Boolean).length} words.`,
      restorable: false,
    });

    return { app: merged, doc: liDoc };
  });

  // Referral tab, question list — add a new question (verbatim text pasted
  // from whatever portal/referrer asked it) and generate its first answer in
  // one call. Standalone and opt-in: never auto-triggered during CV+CL
  // generation, since most applications never need any of these. No
  // recruiter-contact gate — this text never addresses anyone by name, so
  // there's nothing to withhold it on. The SAME endpoint/generator handles
  // every question that gets pasted in; the prompt itself works out whether
  // it's referrer-directed ("recommendation for this person") or
  // candidate-directed ("your interest in working here") from the question's
  // own wording — see generate-referral-question.md.
  app.post("/api/apps/:id/referral-questions", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const question = (req.body?.question || "").trim();
    if (!question) { reply.code(400); return { error: "question text is required" }; }

    const posting = await readPosting(a.id);
    const postingPayload = posting || {
      title: a.role, company: a.company, location: a.location, description: a.jobDescription,
    };

    const profile = await readProfile();
    const slugs = (a.contextMask?.experience && a.contextMask.experience.length)
      ? a.contextMask.experience
      : (profile.experience || []).map(e => e.id);
    const corpus = await loadCorpusFiles(slugs, ["overview.md", "challenges.md"]);
    const careerNarrative = (await readPreInc42()) || "";
    const clDoc = a.coverLetter?.docId ? await readDoc(a.coverLetter.docId) : null;

    const result = await generateReferralQuestionAnswer({
      posting: postingPayload, profile, corpus, careerNarrative,
      question, currentCoverLetterBody: clDoc?.body || "", feedback: req.body?.feedback || "",
    });

    const docId = newReferralQuestionDocId(a.id);
    const qDoc = {
      id: docId,
      type: "referral-question",
      appId: a.id,
      question,
      title: `Referral question — ${a.company}`,
      body: stripMarkers(result.answer || ""),
      versions: [],
      approvedAt: null,
    };
    await writeDoc(qDoc);

    const at = new Date().toISOString();
    const merged = { ...a, referralQuestions: [...(a.referralQuestions || []), { docId }], updatedAt: at };
    await writeApp(merged);

    await appendLog({
      id: newLogId(),
      at,
      kind: "generate",
      appId: a.id,
      docId,
      title: "Drafted referral-question answer",
      detail: `${a.company} · "${question.slice(0, 60)}"`,
      restorable: false,
    });

    return { app: merged, doc: qDoc };
  });

  // Remove one question from the Referral tab's list — deletes its doc and
  // drops the {docId} pointer from app.referralQuestions. Scoped under the
  // app so cleanup can never orphan a doc not attached to any application.
  app.delete("/api/apps/:id/referral-questions/:docId", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const { docId } = req.params;
    const next = (a.referralQuestions || []).filter(q => q.docId !== docId);
    if (next.length === (a.referralQuestions || []).length) {
      reply.code(404); return { error: "question not found on this application" };
    }
    const removed = await readDoc(docId).catch(() => null);
    await deleteDoc(docId);
    const merged = { ...a, referralQuestions: next, updatedAt: new Date().toISOString() };
    await writeApp(merged);
    await appendLog({
      id: newLogId(), at: merged.updatedAt, kind: "edit", appId: a.id, docId,
      title: `Deleted referral question — ${a.company}`,
      detail: removed?.question ? String(removed.question).slice(0, 160) : "",
      restorable: false,
    });
    return { app: merged };
  });
}
