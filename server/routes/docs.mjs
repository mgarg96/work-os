import { withRoleType } from "../role-type.mjs";
import path from "node:path";

import { readDoc, writeDoc, readApp, writeApp, readProfile, readPosting, readPreInc42, appendLog, appendOrMergeLog, STORE_PATHS } from "../store.mjs";
import { newLogId } from "../ids.mjs";
import { renderCv, renderCl, stripMarkers } from "../render.mjs";
import { renderPdf } from "../pdf.mjs";
import {
  applyMask, loadCorpus, loadCorpusFiles,
  regenerateCvSummary, regenerateCvExperienceEntry, regenerateCvProjectEntry, regenerateCvSkills,
  regenerateCoverLetterDoc, generateReferralQuestionAnswer,
} from "../tailor.mjs";

// Shared by every section-level regenerate route below: reconstruct the
// cached posting (or fall back to the app's own fields if the cache is
// somehow missing) and mask the profile the same way a full generation
// would, so a section regenerate stays consistent with the original call.
async function loadRegenContext(app) {
  const posting = await readPosting(app.id);
  const postingPayload = posting || {
    title: app.role, company: app.company, location: app.location, salary: app.salary,
    type: app.type, url: app.url, source: app.source,
    description: app.jobDescription, requirements: app.requirements,
  };
  const rawProfile = await readProfile();
  const contextMask = app.contextMask || {};
  const profile = applyMask(rawProfile, contextMask);
  return { posting: withRoleType(postingPayload, app), profile, contextMask };
}

// Snapshot + revert wiring shared by every regenerate-with-feedback route —
// identical to the manual-edit PATCH handler above, so these regenerates show
// up in the change log exactly like a hand edit and can be reverted the same way.
async function writeRegeneratedDoc({ doc, patch, appId, title, detail }) {
  const before = {
    body: doc.body ?? null, sections: doc.sections ?? null,
    title: doc.title ?? null, subject: doc.subject ?? null, addressee: doc.addressee ?? null,
    question: doc.question ?? null,
  };
  const merged = { ...doc, ...patch, approvedAt: null, approvedVersionId: null };
  await writeDoc(merged);
  await appendLog({
    id: newLogId(), at: new Date().toISOString(), kind: "generate",
    appId, docId: doc.id, title, detail, restorable: true,
    inverse: { kind: "doc-content-replace", payload: { docId: doc.id, before } },
  });
  return merged;
}

// Clears the approval for one doc-kind on the parent app (new content means
// any previously-approved PDF is stale) without touching the other kind's
// approval. Returns the updated app so the caller can hand it back to the
// frontend.
async function invalidateApproval(app, kind) {
  const approvals = { ...(app.approvals || {}) };
  approvals[kind] = null;
  const merged = { ...app, approvals };
  await writeApp(merged);
  return merged;
}

export default async function docsRoutes(app) {
  app.get("/api/docs/:id", async (req, reply) => {
    const d = await readDoc(req.params.id);
    if (!d) { reply.code(404); return { error: "not found" }; }
    return d;
  });

  // Direct edits from the editor — debounced PATCHes from each keystroke.
  // Each meaningful change emits a restorable log entry so /logs Revert works.
  app.patch("/api/docs/:id", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc) { reply.code(404); return { error: "not found" }; }
    const patch = req.body || {};

    // Capture pre-patch state for the inverse before we mutate.
    const before = {
      body: doc.body ?? null,
      sections: doc.sections ?? null,
      title: doc.title ?? null,
      subject: doc.subject ?? null,
      addressee: doc.addressee ?? null,
      question: doc.question ?? null,
    };

    const merged = { ...doc };
    if (patch.body !== undefined)      merged.body = stripMarkers(patch.body);
    if (patch.sections !== undefined)  merged.sections = patch.sections;
    if (patch.title !== undefined)     merged.title = stripMarkers(patch.title);
    if (patch.subject !== undefined)   merged.subject = stripMarkers(patch.subject);
    if (patch.addressee !== undefined) merged.addressee = stripMarkers(patch.addressee);
    if (patch.question !== undefined)  merged.question = stripMarkers(patch.question);
    // Direct edits invalidate any prior approval — the user must re-approve.
    merged.approvedAt = null;
    merged.approvedVersionId = null; // legacy field kept null for backwards compat

    const changedKeys = [];
    for (const k of ["body", "sections", "title", "subject", "addressee", "question"]) {
      if (patch[k] !== undefined && JSON.stringify(merged[k]) !== JSON.stringify(before[k])) {
        changedKeys.push(k);
      }
    }
    if (changedKeys.length === 0) {
      return merged; // no-op
    }

    await writeDoc(merged);

    const at = new Date().toISOString();
    const human = doc.type === "cv" ? "CV"
      : doc.type === "email" ? "recruiter email"
      : doc.type === "linkedin-message" ? "LinkedIn message"
      : doc.type === "referral-question" ? "referral-question answer"
      : "cover letter";
    // One entry per editing session: autosave PATCHes within 10 minutes of
    // each other update the same entry, keeping the oldest `before` so a
    // revert undoes the whole session.
    await appendOrMergeLog({
      id: newLogId(),
      at,
      kind: "snapshot",
      appId: doc.appId,
      docId: doc.id,
      mergeKey: `doc:${doc.id}`,
      title: `Edited ${human}`,
      detail: `Changed: ${changedKeys.join(", ")}`,
      changed: changedKeys,
      edits: 1,
      restorable: true,
      inverse: {
        kind: "doc-content-replace",
        payload: { docId: doc.id, before },
      },
    }, {
      merge: (prev, next) => {
        const changed = [...new Set([...(prev.changed || []), ...next.changed])];
        const edits = (prev.edits || 1) + 1;
        return { ...next, id: prev.id, inverse: prev.inverse, changed, edits,
          detail: `Changed: ${changed.join(", ")} · ${edits} saves since ${new Date(prev.firstAt || prev.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`,
          firstAt: prev.firstAt || prev.at };
      },
    });

    return merged;
  });

  // Approval: render the PDF to a fixed filename per doc-kind so re-approving
  // overwrites instead of accumulating dated artifacts.
  app.post("/api/docs/:id/approve", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc) { reply.code(404); return { error: "doc not found" }; }
    const application = await readApp(doc.appId);
    if (!application) { reply.code(404); return { error: "application not found" }; }
    // Only the CV is rendered to PDF; the cover letter is copied as text.
    if (doc.type !== "cv") { reply.code(400); return { error: "only the CV can be approved to PDF" }; }
    const profile = await readProfile();

    const at = new Date().toISOString();
    const kind = "cv";
    const filename = `${kind}.pdf`;
    const outPath = path.join(STORE_PATHS.exportsDir, application.id, filename);

    const html = doc.type === "cv" ? await renderCv(doc, profile, application) : await renderCl(doc, profile, application);
    await renderPdf(html, outPath, { format: "Letter" });

    const pdfUrl = `/exports/${application.id}/${filename}`;

    const mergedDoc = { ...doc, approvedAt: at, approvedVersionId: null };
    await writeDoc(mergedDoc);

    const approvals = { ...(application.approvals || {}) };
    approvals[kind] = { pdfPath: pdfUrl, fsPath: outPath, approvedAt: at };
    const mergedApp = { ...application, approvals, updatedAt: at };
    await writeApp(mergedApp);

    await appendLog({
      id: newLogId(),
      at,
      kind: "export",
      appId: application.id,
      docId: doc.id,
      title: `Approved ${kind === "cv" ? "CV" : "cover letter"}`,
      detail: `Rendered ${filename}`,
      restorable: false,
    });

    return { doc: mergedDoc, app: mergedApp, approval: approvals[kind] };
  });

  // ---- Section-level regenerate (CV) + whole-doc regenerate (cover letter) ----
  // All four CV routes below take only `{ feedback }` (plus an entry index
  // where relevant) — never a positioning change. Positioning stays whatever
  // the application already has; redoing ONE piece shouldn't require
  // re-deciding the framing for the whole CV. `feedback` is used for this one
  // call only and is never written to the doc, the app, or anywhere else.

  app.post("/api/docs/:id/regenerate-summary", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc || doc.type !== "cv") { reply.code(404); return { error: "CV doc not found" }; }
    const application = await readApp(doc.appId);
    if (!application) { reply.code(404); return { error: "application not found" }; }

    const sections = doc.sections || [];
    const si = sections.findIndex(s => s.id === "summary");
    if (si < 0) { reply.code(400); return { error: "no summary section on this CV" }; }
    const currentSummary = sections[si].entries?.[0]?.kvs?.[0]?.[1] || "";

    const { posting, profile, contextMask } = await loadRegenContext(application);
    const slugs = contextMask.experience || [];
    // projects.md carries most lead stories and their exact numbers.
    const corpus = await loadCorpusFiles(slugs, ["overview.md", "case-study.md", "projects.md", "metrics.md"]);
    const careerNarrative = (await readPreInc42()) || "";

    const result = await regenerateCvSummary({
      posting, profile, contextMask, corpus, careerNarrative,
      currentSummary, cvSections: sections, feedback: req.body?.feedback || "",
    });

    const newSections = sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: [{ kvs: [["Summary", stripMarkers(result.summary || currentSummary)]] }],
    });
    const merged = await writeRegeneratedDoc({
      doc, patch: { sections: newSections }, appId: application.id,
      title: "Regenerated Summary", detail: `${application.company}`,
    });
    const mergedApp = await invalidateApproval(application, "cv");
    return { doc: merged, app: mergedApp };
  });

  app.post("/api/docs/:id/regenerate-experience", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc || doc.type !== "cv") { reply.code(404); return { error: "CV doc not found" }; }
    const application = await readApp(doc.appId);
    if (!application) { reply.code(404); return { error: "application not found" }; }

    const entryIndex = req.body?.entryIndex;
    const sections = doc.sections || [];
    const si = sections.findIndex(s => s.id === "experience");
    if (si < 0) { reply.code(400); return { error: "no experience section on this CV" }; }
    const entry = sections[si].entries?.[entryIndex];
    if (!entry) { reply.code(400); return { error: "entryIndex out of range" }; }

    const { posting, profile, contextMask } = await loadRegenContext(application);
    // Experience entries are generated newest-first, one per contextMask.experience
    // slug, in the same order — so the slug for this entry is just the same index
    // into that array. If the index ever drifts (e.g. a manually added entry),
    // fall back to no corpus rather than guessing the wrong employer's facts.
    const slug = (contextMask.experience || [])[entryIndex];
    const corpus = slug ? await loadCorpusFiles([slug], ["overview.md", "metrics.md", "projects.md"]) : [];

    const result = await regenerateCvExperienceEntry({
      posting, profile, contextMask, corpus, entry, feedback: req.body?.feedback || "",
    });

    const newSections = sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j !== entryIndex ? e : { ...e, bullets: (result.bullets || e.bullets).map(stripMarkers) }),
    });
    const merged = await writeRegeneratedDoc({
      doc, patch: { sections: newSections }, appId: application.id,
      title: `Regenerated experience — ${entry.org || entry.role}`, detail: `${application.company}`,
    });
    const mergedApp = await invalidateApproval(application, "cv");
    return { doc: merged, app: mergedApp };
  });

  app.post("/api/docs/:id/regenerate-project", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc || doc.type !== "cv") { reply.code(404); return { error: "CV doc not found" }; }
    const application = await readApp(doc.appId);
    if (!application) { reply.code(404); return { error: "application not found" }; }

    const { entryIndex, rowIndex } = req.body || {};
    const sections = doc.sections || [];
    const si = sections.findIndex(s => s.id === "projects");
    if (si < 0) { reply.code(400); return { error: "no projects section on this CV" }; }
    const entry = sections[si].entries?.[entryIndex];
    if (!entry) { reply.code(400); return { error: "entryIndex out of range" }; }

    const isKv = !!entry.kvs;
    if (isKv && typeof rowIndex !== "number") {
      reply.code(400);
      return { error: "rowIndex is required when the projects entry is a combined key/value list" };
    }
    const entryKind = isKv ? "kv" : "job";
    const currentEntry = isKv
      ? { name: entry.kvs[rowIndex]?.[0], value: entry.kvs[rowIndex]?.[1] }
      : { role: entry.role, org: entry.org, bullets: entry.bullets };
    if (isKv && !entry.kvs[rowIndex]) { reply.code(400); return { error: "rowIndex out of range" }; }

    const { posting, profile, contextMask } = await loadRegenContext(application);

    const result = await regenerateCvProjectEntry({
      posting, profile, contextMask, entry: currentEntry, entryKind, feedback: req.body?.feedback || "",
    });

    const newSections = sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => {
        if (j !== entryIndex) return e;
        if (isKv) {
          return { ...e, kvs: e.kvs.map((kv, k) => k !== rowIndex ? kv : [kv[0], stripMarkers(result.value || kv[1])]) };
        }
        return { ...e, bullets: (result.bullets || e.bullets).map(stripMarkers) };
      }),
    });
    const label = isKv ? currentEntry.name : (entry.role || entry.org);
    const merged = await writeRegeneratedDoc({
      doc, patch: { sections: newSections }, appId: application.id,
      title: `Regenerated project — ${label}`, detail: `${application.company}`,
    });
    const mergedApp = await invalidateApproval(application, "cv");
    return { doc: merged, app: mergedApp };
  });

  app.post("/api/docs/:id/regenerate-skills", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc || doc.type !== "cv") { reply.code(404); return { error: "CV doc not found" }; }
    const application = await readApp(doc.appId);
    if (!application) { reply.code(404); return { error: "application not found" }; }

    const sections = doc.sections || [];
    const si = sections.findIndex(s => s.id === "skills");
    if (si < 0) { reply.code(400); return { error: "no skills section on this CV" }; }
    const currentSkills = sections[si].entries?.[0]?.kvs || [];

    const { posting, profile, contextMask } = await loadRegenContext(application);
    const slugs = contextMask.experience || [];
    const corpus = await loadCorpusFiles(slugs, ["skills.md"]);

    const result = await regenerateCvSkills({
      posting, profile, contextMask, corpus, currentSkills, feedback: req.body?.feedback || "",
    });

    const newRows = (result.skills || currentSkills).map(([k, v]) => [stripMarkers(k), stripMarkers(v)]);
    const newSections = sections.map((s, i) => i !== si ? s : { ...s, entries: [{ kvs: newRows }] });
    const merged = await writeRegeneratedDoc({
      doc, patch: { sections: newSections }, appId: application.id,
      title: "Regenerated Skills", detail: `${application.company}`,
    });
    const mergedApp = await invalidateApproval(application, "cv");
    return { doc: merged, app: mergedApp };
  });

  // Whole cover-letter regenerate with one-time feedback — distinct from the
  // top-level "Regenerate application" flow (editor.jsx's RegenerateModal),
  // which also redoes the CV and lets positioning change. This keeps the
  // existing positioning/contextMask as-is and only redrafts the letter.
  app.post("/api/docs/:id/regenerate", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc || doc.type !== "cover-letter") { reply.code(404); return { error: "cover letter doc not found" }; }
    const application = await readApp(doc.appId);
    if (!application) { reply.code(404); return { error: "application not found" }; }

    const { posting, profile, contextMask } = await loadRegenContext(application);
    const corpus = await loadCorpus(contextMask);
    const careerNarrative = (await readPreInc42()) || "";

    const result = await regenerateCoverLetterDoc({
      posting, profile, contextMask, corpus, careerNarrative, currentDoc: doc, feedback: req.body?.feedback || "",
    });

    const patch = {
      title: stripMarkers(result.title || doc.title),
      addressee: stripMarkers(result.addressee || doc.addressee),
      subject: stripMarkers(result.subject || doc.subject),
      body: stripMarkers(result.body || doc.body),
    };
    const merged = await writeRegeneratedDoc({
      doc, patch, appId: application.id,
      title: "Regenerated cover letter", detail: `${application.company}`,
    });
    const mergedApp = await invalidateApproval(application, "cl");
    return { doc: merged, app: mergedApp };
  });

  // Regenerate ONE existing referral-question answer (keeps the stored
  // `question` text, redoes only `body`). Creating a brand-new question
  // lives on the app route (POST /api/apps/:id/referral-questions) since it
  // also has to mint a doc id and append to app.referralQuestions; this one
  // only ever touches a doc that already exists.
  app.post("/api/docs/:id/regenerate-referral-answer", async (req, reply) => {
    const doc = await readDoc(req.params.id);
    if (!doc || doc.type !== "referral-question") { reply.code(404); return { error: "referral-question doc not found" }; }
    const application = await readApp(doc.appId);
    if (!application) { reply.code(404); return { error: "application not found" }; }

    const { posting, profile, contextMask } = await loadRegenContext(application);
    const slugs = contextMask.experience || [];
    const corpus = await loadCorpusFiles(slugs, ["overview.md", "challenges.md"]);
    const careerNarrative = (await readPreInc42()) || "";
    const clDoc = application.coverLetter?.docId ? await readDoc(application.coverLetter.docId) : null;

    const result = await generateReferralQuestionAnswer({
      posting, profile, corpus, careerNarrative,
      question: doc.question, currentCoverLetterBody: clDoc?.body || "",
      feedback: req.body?.feedback || "",
    });

    const merged = await writeRegeneratedDoc({
      doc, patch: { body: stripMarkers(result.answer || doc.body) }, appId: application.id,
      title: "Regenerated referral-question answer", detail: `${application.company} · "${(doc.question || "").slice(0, 60)}"`,
    });
    return { doc: merged };
  });
}
