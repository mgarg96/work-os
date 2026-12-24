// Candidates: scraped postings waiting to be reviewed and drafted (the
// "Candidate" page). A finished scrape is saved here by scrape.mjs; drafting
// one (POST /api/generate with candidateId) turns it into an application and
// deletes the candidate.
import { listCandidates, readCandidate, writeCandidate, deleteCandidate, appendLog } from "../store.mjs";
import { newLogId } from "../ids.mjs";
import { buildBrief, attachBriefToCandidate, attachLookupToCandidate, patchCandidate, briefIsCurrent, questionsStale, refreshQuestions } from "../brief.mjs";
import { readPlaybook } from "../playbook.mjs";
import { resolveRoleType } from "../role-type.mjs";

// The list view: enough to render a row, without the JD text or the brief.
function summary(c) {
  const p = c.posting || {};
  return {
    id: c.id, url: c.url, createdAt: c.createdAt,
    title: p.title || "", company: p.company || "", companyMeta: p.companyMeta || "",
    location: p.location || "", salary: p.salary || "", posted: p.posted || "", source: p.source || "",
    companyStage: p.companyStage || "", remoteOk: !!p.remoteOk,
    companyHeadcount: typeof p.companyHeadcount === "number" ? p.companyHeadcount : null,
    companyHQ: p.companyHQ || "", companyFounded: typeof p.companyFounded === "number" ? p.companyFounded : null,
    companyIndustry: p.companyIndustry || "",
    roleType: resolveRoleType(p),
    // Fit score from the brief (null until it is built, or for older briefs).
    fit: typeof c.brief?.brief?.fit?.global === "number" ? c.brief.brief.fit.global : null,
    fitVerdict: c.brief?.brief?.fit?.verdict || null,
    fitSummary: c.brief?.brief?.fit?.summary || "",
    // A brief from before the signal list is rebuilt on first open (ensure-brief),
    // so the list must not call it ready.
    briefState: (c.brief?.state === "done" && !briefIsCurrent(c.brief.brief)) ? null : (c.brief?.state || null),
    // Web lookup: how many "worth knowing before you apply" items it found.
    lookupState: c.lookup?.state || null,
    watchCount: c.lookup?.state === "done" ? (c.lookup.data?.watch?.length || 0) : null,
  };
}

export default async function candidateRoutes(app) {
  app.get("/api/candidates", async () => ({ candidates: (await listCandidates()).map(summary) }));

  app.get("/api/candidates/:id", async (req, reply) => {
    const c = await readCandidate(req.params.id);
    if (!c) { reply.code(404); return { error: "no such candidate" }; }
    return c;
  });

  // Dismiss: the user doesn't want to apply. The log entry keeps the whole
  // candidate so "Restore" on the Change log brings it back.
  app.delete("/api/candidates/:id", async (req) => {
    const c = await readCandidate(req.params.id);
    await deleteCandidate(req.params.id);
    if (c) {
      await appendLog({
        id: newLogId(), at: new Date().toISOString(), kind: "candidate", candidateId: c.id,
        title: `Dismissed candidate — ${c.posting?.company || "unknown company"}`,
        detail: c.posting?.title || "",
        restorable: true,
        inverse: { kind: "candidate-restore", payload: { candidate: c } },
      });
    }
    return { ok: true, id: req.params.id };
  });

  // Opening a candidate for review: make sure it has current positioning
  // options, building them in the background if not (the page polls the
  // candidate until `brief.state` leaves "running"). Built here, on first
  // open, instead of at scrape time. "Current" means done and carrying
  // ask.signals; a brief from before the signal list is rebuilt once, and a
  // build that a server restart interrupted is started again. A failed build
  // is left alone: the page offers "Re-read JD".
  const STALE_MS = 6 * 60_000;
  // Three new questions for a job that is already read, written against the
  // playbook as it is now. Nothing else on the candidate changes.
  app.post("/api/candidates/:id/refresh-questions", async (req, reply) => {
    try { return { brief: await refreshQuestions(req.params.id) }; }
    catch (err) { reply.code(/no such candidate/.test(err?.message || "") ? 404 : 502); return { error: err?.message || String(err) }; }
  });

  app.post("/api/candidates/:id/ensure-brief", async (req, reply) => {
    const c = await readCandidate(req.params.id);
    if (!c) { reply.code(404); return { error: "no such candidate" }; }
    const b = c.brief;
    const current = b?.state === "done" && briefIsCurrent(b.brief);
    const building = b?.state === "running" && Date.now() - (b.startedAt || 0) < STALE_MS;
    // The web lookup is ensured the same way: started when missing or when a
    // restart interrupted it; a failed one waits for "Look up again".
    const l = c.lookup;
    const lookupBuilding = l?.state === "running" && Date.now() - (l.startedAt || 0) < STALE_MS;
    let lookup = l || null;
    if (!(l?.state === "done" || l?.state === "failed" || lookupBuilding)) {
      await attachLookupToCandidate(c.id, c.posting);
      lookup = { state: "running", startedAt: Date.now() };
    }
    // A current read whose questions were written before the latest playbook
    // entry: the page asks for new ones (POST …/refresh-questions).
    const stale = current && questionsStale(b.brief, await readPlaybook().catch(() => null));
    if (current || building || b?.state === "failed") return { brief: b, lookup, started: false, questionsStale: !!stale };
    await attachBriefToCandidate(c.id, c.posting);   // saves state "running", then builds in the background
    return { brief: { state: "running", startedAt: Date.now() }, lookup, started: true };
  });

  // Re-read the job from the posting as edited on the review step
  // (e.g. after changing the role type), and keep them on the candidate.
  app.post("/api/candidates/:id/brief", async (req, reply) => {
    const c = await readCandidate(req.params.id);
    if (!c) { reply.code(404); return { error: "no such candidate" }; }
    const { posting, experience } = req.body || {};
    const startedAt = Date.now();
    try {
      const brief = await buildBrief({ posting: posting || c.posting, slugs: experience });
      await patchCandidate(c.id, { brief: { state: "done", brief, startedAt } });
      return { brief };
    } catch (err) {
      reply.code(502); return { error: err?.message || String(err) };
    }
  });

  // "Look up again": rerun the web lookup in the background.
  app.post("/api/candidates/:id/lookup", async (req, reply) => {
    const c = await readCandidate(req.params.id);
    if (!c) { reply.code(404); return { error: "no such candidate" }; }
    await attachLookupToCandidate(c.id, c.posting);
    return { lookup: { state: "running", startedAt: Date.now() } };
  });
}
