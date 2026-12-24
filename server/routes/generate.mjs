import { withRoleType } from "../role-type.mjs";
import { startGenerateJob } from "../tailor.mjs";
import { buildBrief } from "../brief.mjs";
import { readProfile, readApp, readPosting, readCandidate, deleteCandidate, appendLog } from "../store.mjs";
import { addFromAnswers } from "../playbook.mjs";
import { newLogId } from "../ids.mjs";
import { copyTrace } from "../trace.mjs";
import { duplicateResponse } from "../dedupe.mjs";

export default async function generateRoutes(app) {
  // (Re)build a positioning brief for a posting: the wizard's "Re-read JD".
  // Synchronous (one claude call, ~30-60s). The scrape normally builds one in
  // the background already; see server/brief.mjs.
  app.post("/api/brief", async (req, reply) => {
    const { posting, experience } = req.body || {};
    if (!posting?.description && !posting?.requirements?.length) {
      reply.code(400); return { error: "posting has no description to read" };
    }
    try {
      return { brief: await buildBrief({ posting, slugs: experience }) };
    } catch (err) {
      reply.code(502); return { error: err?.message || String(err) };
    }
  });

  app.post("/api/generate", async (req, reply) => {
    const { posting, contextMask, fetchSource, candidateId } = req.body || {};
    // Granular field-level errors so the wizard can name the missing field
    // in its retry banner.
    if (!posting?.title) {
      reply.code(400);
      return { error: "Posting is missing the role title — fill it in and retry.", field: "title" };
    }
    if (!posting?.company) {
      reply.code(400);
      return { error: "Posting is missing the company name — fill it in and retry.", field: "company" };
    }
    // Last line of defence against a second application for the same job.
    // Applications only — the posting being drafted is itself still a queue row.
    const dup = await duplicateResponse(posting.url, { checkQueue: false });
    if (dup) { reply.code(409); return dup; }
    // The questions from the job read are answered before every draft (the
    // candidate asked for this to be mandatory). A verbatim CV skips them.
    const questions = contextMask?.brief?.questions || [];
    const answers = Array.isArray(contextMask?.answers) ? contextMask.answers : [];
    if (!contextMask?.skipCvTailoring) {
      const open = questions.filter(q => !answers.some(a => a?.id === q.id && String(a?.answer || "").trim()));
      if (open.length) {
        reply.code(400);
        return { error: `Answer ${open.length === 1 ? "the remaining question" : `the ${open.length} remaining questions`} before drafting.`, field: "questions" };
      }
    }
    // Answers scoped "always" / "fact" join the resume playbook, so the next
    // job is not asked the same thing and every later CV follows them.
    const learned = await addFromAnswers(answers).catch(() => ({ rules: 0, facts: 0 }));
    if (learned.rules || learned.facts) {
      await appendLog({
        id: newLogId(), at: new Date().toISOString(), kind: "profile",
        title: "Resume playbook updated from your answers",
        detail: `${posting.company}: ${learned.rules} rule${learned.rules === 1 ? "" : "s"}, ${learned.facts} fact${learned.facts === 1 ? "" : "s"} added`,
        restorable: false,
      }).catch(() => {});
    }
    // The web lookup stays with the application for reference (never sent to
    // the CV writer).
    const cand = candidateId ? await readCandidate(candidateId).catch(() => null) : null;
    const appExtras = cand?.lookup?.state === "done" ? { companyLookup: cand.lookup.data } : {};
    const profile = await readProfile();
    // Persists a placeholder app + empty docs synchronously, then runs the LLM
    // pipeline in the background. Returns the placeholder so the wizard can drop
    // it into the progress tray and navigate away immediately.
    const { jobId, appId, app: placeholder } = await startGenerateJob({ posting, profile, contextMask: contextMask || {}, fetchSource, appExtras });
    // Drafted from the Candidate page: it is an application now.
    if (candidateId) {
      // Its extract + positioning-options calls join the application's trace.
      await copyTrace(candidateId, appId);
      await deleteCandidate(candidateId).catch(() => {});
      await appendLog({
        id: newLogId(), at: new Date().toISOString(), kind: "candidate", appId, candidateId,
        title: `Drafting from Candidates — ${posting.company}`,
        detail: `${posting.title} · draft started`,
        restorable: false,
      });
    }
    return { jobId, appId, app: placeholder };
  });

  // The job read for an existing application, from its cached posting
  // (the editor's Regenerate dialog, for apps drafted before briefs existed).
  app.post("/api/apps/:id/brief", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }
    const posting = (await readPosting(a.id)) || {
      title: a.role, company: a.company, companyMeta: a.companyMeta, companyIndustry: a.companyIndustry,
      description: a.jobDescription, requirements: a.requirements,
    };
    try {
      return { brief: await buildBrief({ posting: withRoleType(posting, a), slugs: a.contextMask?.experience }) };
    } catch (err) {
      reply.code(502); return { error: err?.message || String(err) };
    }
  });

  // Regenerate an already-generated application — same pipeline as
  // /api/generate, but sourced from the cached posting + the app's existing
  // contextMask (overridden with whatever positioning/positioningNotes the
  // user changed their mind about) instead of a fresh scrape. Runs through
  // startGenerateJob with `appId` set, so it reuses the SAME app/doc ids
  // (retry-in-place) and — per the fixes in tailor.mjs — preserves stage,
  // submittedAt, recruiter contact, and the email/LinkedIn-message drafts,
  // none of which this pipeline touches.
  app.post("/api/apps/:id/regenerate", async (req, reply) => {
    const a = await readApp(req.params.id);
    if (!a) { reply.code(404); return { error: "not found" }; }

    const posting = await readPosting(a.id);
    const postingPayload = posting || {
      title: a.role, company: a.company, location: a.location, salary: a.salary,
      type: a.type, url: a.url, source: a.source,
      description: a.jobDescription, requirements: a.requirements,
      companyStage: a.companyStage, companyHeadcount: a.companyHeadcount, companyHQ: a.companyHQ,
      companyFunding: a.companyFunding, companyIndustry: a.companyIndustry, companyWebsite: a.companyWebsite,
      companyMeta: a.companyMeta, remoteOk: a.remoteOk, jobCountry: a.jobCountry,
    };

    const { positioning, positioningNotes, brief } = req.body || {};
    const contextMask = {
      ...(a.contextMask || {}),
      positioning: positioning !== undefined ? positioning : (a.contextMask?.positioning || "auto"),
      positioningNotes: positioningNotes !== undefined ? (positioningNotes || undefined) : a.contextMask?.positioningNotes,
      // The option the user picked in the Regenerate dialog (with its brief).
      ...(brief !== undefined ? { brief: brief || undefined } : {}),
    };

    const profile = await readProfile();
    const fetchSource = posting?.source_kind || "cached";
    const { jobId, appId, app: placeholder } = await startGenerateJob({
      posting: postingPayload, profile, contextMask, fetchSource, appId: a.id,
    });
    return { jobId, appId, app: placeholder };
  });
}
