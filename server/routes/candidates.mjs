// Candidates: scraped postings waiting to be reviewed and drafted (the
// "Candidate" page). A finished scrape is saved here by scrape.mjs; drafting
// one (POST /api/generate with candidateId) turns it into an application and
// deletes the candidate.
import { listCandidates, readCandidate, writeCandidate, deleteCandidate, appendLog } from "../store.mjs";
import { newLogId } from "../ids.mjs";
import { buildBrief, attachBriefToCandidate } from "../brief.mjs";
import { resolveRoleType } from "../role-type.mjs";

// The list view: enough to render a row, without the JD text or the brief.
function summary(c) {
  const p = c.posting || {};
  return {
    id: c.id, url: c.url, createdAt: c.createdAt,
    title: p.title || "", company: p.company || "", companyMeta: p.companyMeta || "",
    location: p.location || "", salary: p.salary || "", posted: p.posted || "", source: p.source || "",
    companyStage: p.companyStage || "", remoteOk: !!p.remoteOk,
    roleType: resolveRoleType(p),
    // Fit score from the brief (null until it is built, or for older briefs).
    fit: typeof c.brief?.brief?.fit?.global === "number" ? c.brief.brief.fit.global : null,
    fitVerdict: c.brief?.brief?.fit?.verdict || null,
    fitSummary: c.brief?.brief?.fit?.summary || "",
    // A brief from before the signal list is rebuilt on first open (ensure-brief),
    // so the list must not call it ready.
    briefState: (c.brief?.state === "done" && !(c.brief.brief?.ask?.signals?.length > 0 && c.brief.brief?.fit)) ? null : (c.brief?.state || null),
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
  app.post("/api/candidates/:id/ensure-brief", async (req, reply) => {
    const c = await readCandidate(req.params.id);
    if (!c) { reply.code(404); return { error: "no such candidate" }; }
    const b = c.brief;
    const current = b?.state === "done" && b.brief?.ask?.signals?.length > 0 && !!b.brief?.fit;
    const building = b?.state === "running" && Date.now() - (b.startedAt || 0) < STALE_MS;
    if (current || building || b?.state === "failed") return { brief: b, started: false };
    await attachBriefToCandidate(c.id, c.posting);   // saves state "running", then builds in the background
    return { brief: { state: "running", startedAt: Date.now() }, started: true };
  });

  // Rebuild positioning options from the posting as edited on the review step
  // (e.g. after changing the role type), and keep them on the candidate.
  app.post("/api/candidates/:id/brief", async (req, reply) => {
    const c = await readCandidate(req.params.id);
    if (!c) { reply.code(404); return { error: "no such candidate" }; }
    const { posting, experience } = req.body || {};
    const startedAt = Date.now();
    try {
      const brief = await buildBrief({ posting: posting || c.posting, slugs: experience });
      const fresh = await readCandidate(c.id);
      if (fresh) await writeCandidate({ ...fresh, brief: { state: "done", brief, startedAt } });
      return { brief };
    } catch (err) {
      reply.code(502); return { error: err?.message || String(err) };
    }
  });
}
