// Background-generation tray endpoints.
//
// The application record on disk is the durable source of truth for a run
// (its `genStatus` field). These routes expose the active set, plus retry and
// dismiss for runs that failed (including ones orphaned by a server restart).
import { listApps, readApp, readProfile, deleteApp, appendLog } from "../store.mjs";
import { newLogId } from "../ids.mjs";
import { startGenerateJob } from "../tailor.mjs";
import { getJob } from "../jobs.mjs";

const ACTIVE = new Set(["queued", "running", "failed"]);

function project(app) {
  const gs = app.genStatus || {};
  // The in-memory job carries the freshest progress while the server is up;
  // fall back to the value persisted on the record (survives refresh/restart).
  const live = gs.jobId ? getJob(gs.jobId) : null;
  return {
    appId:     app.id,
    jobId:     gs.jobId || null,
    company:   app.company,
    role:      app.role,
    state:     gs.state,
    stage:     (live && live.stage !== "complete" && live.stage !== "failed" ? live.stage : gs.stage) || gs.stage,
    progress:  (live && typeof live.progress === "number" ? live.progress : gs.progress) ?? 0,
    error:     gs.error || null,
    startedAt: gs.startedAt || null,
  };
}

export default async function generationsRoutes(app) {
  // Active + failed runs, newest first.
  app.get("/api/generations", async () => {
    const apps = await listApps();
    const active = apps
      .filter(a => ACTIVE.has(a.genStatus?.state))
      .map(project)
      .sort((a, b) => (b.startedAt || "").localeCompare(a.startedAt || ""));
    return { generations: active };
  });

  // Re-run a failed application in place, reusing the same app/doc ids.
  app.post("/api/generations/:appId/retry", async (req, reply) => {
    const a = await readApp(req.params.appId);
    if (!a) { reply.code(404); return { error: "no such application" }; }
    const inputs = a.genStatus?.inputs;
    if (!inputs?.posting) { reply.code(400); return { error: "no saved inputs to retry from" }; }
    const profile = await readProfile();
    const { jobId, app: placeholder } = await startGenerateJob({
      posting: inputs.posting,
      profile,
      contextMask: inputs.contextMask || {},
      fetchSource: inputs.fetchSource,
      appId: a.id,
    });
    await appendLog({
      id: newLogId(), at: new Date().toISOString(), kind: "generate", appId: a.id,
      title: `Retried draft — ${a.company}`, detail: a.role || "", restorable: false,
    });
    return { ok: true, jobId, appId: a.id, app: placeholder };
  });

  // Remove a failed run (placeholder app + its docs/posting/exports).
  app.post("/api/generations/:appId/dismiss", async (req, reply) => {
    const a = await readApp(req.params.appId);
    if (!a) { reply.code(404); return { error: "no such application" }; }
    if (a.genStatus?.state !== "failed") {
      reply.code(409);
      return { error: "can only dismiss a failed run" };
    }
    await deleteApp(a.id);
    await appendLog({
      id: newLogId(), at: new Date().toISOString(), kind: "edit", appId: a.id,
      title: `Dismissed failed draft — ${a.company}`,
      detail: `${a.role}${a.genStatus?.error ? ` · ${String(a.genStatus.error).slice(0, 200)}` : ""}`,
      restorable: false,
    });
    return { ok: true, appId: a.id };
  });
}
