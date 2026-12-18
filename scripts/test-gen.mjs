// Focused test for the background-generation feature (concurrency tray):
//   - placeholder app + /api/generations listing while running
//   - completion clears genStatus (app drops to the board)
//   - restart reconciliation flips orphaned running → failed
//   - retry + dismiss endpoints
// Uses a tiny contextMask so the LLM calls (fit + positioning, CV, review) finish fast. Cleans up its apps.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const HOST = "127.0.0.1";
const PORT = process.env.PORT || 8793;
const BASE = `http://${HOST}:${PORT}`;

const SAMPLE_JD = `Acme — Staff Product Manager

Acme needs a staff PM to own its data platform. 7+ years in B2B SaaS. Strong on
analytics, experimentation, and stakeholder management. Remote. $220k+.`;

let server;
function startServer() {
  server = spawn("node", [path.join("server", "index.mjs")], {
    cwd: repoRoot, env: { ...process.env, PORT: String(PORT), HOST, LOG_LEVEL: "warn" },
    stdio: ["ignore", "inherit", "inherit"],
  });
}
function stopServer() { return new Promise(res => { if (!server) return res(); server.once("exit", res); server.kill(); }); }

async function main() {
  process.on("exit", () => server?.kill());
  startServer();
  await waitForServer();

  // 1) manual scrape → posting
  const m = await j(`${BASE}/api/scrape/manual`, { method: "POST", body: { url: "https://example.com/acme-gen-test", rawText: SAMPLE_JD } });
  const scrape = await pollJob(m.jobId, 90_000);
  const posting = scrape.result.posting;
  assert(posting.title, "posting.title");
  console.log("✓ scrape");

  // tiny mask → fast LLM calls
  const mask = { experience: [], education: [], projects: [], skills: [], notes: false };

  // 2) kick off generate — assert new response shape + placeholder
  const g = await j(`${BASE}/api/generate`, { method: "POST", body: { posting, contextMask: mask, fetchSource: "manual-paste" } });
  assert(g.jobId && g.appId && g.app, "generate returns {jobId, appId, app}");
  assert(g.app.genStatus?.state === "queued", `placeholder genStatus queued (${g.app.genStatus?.state})`);
  assert(g.app.genStatus?.inputs?.posting?.title, "placeholder carries saved inputs");
  const appId = g.appId;
  console.log(`✓ generate kicked off (appId ${appId})`);

  // 3) /api/generations lists it as active; /api/state carries the placeholder
  const gens = (await j(`${BASE}/api/generations`)).generations;
  assert(gens.find(x => x.appId === appId), "/api/generations lists the run");
  const st = await j(`${BASE}/api/state`);
  assert(st.applications.find(a => a.id === appId)?.genStatus, "placeholder present in /api/state");
  console.log(`✓ /api/generations + /api/state expose the in-flight run`);

  // 4) wait for completion → drops out of /api/generations, genStatus cleared
  const done = await pollGenDone(appId, 300_000);
  assert(done.genStatus == null, `completed app genStatus cleared (got ${JSON.stringify(done.genStatus)})`);
  assert(typeof done.fit === "number" && done.fit > 0, `completed app has fit (${done.fit})`);
  const cv = await j(`${BASE}/api/docs/${done.cv.docId}`);
  const cl = await j(`${BASE}/api/docs/${done.coverLetter.docId}`);
  assert((cv.sections || []).length >= 1, `cv has sections (${(cv.sections||[]).length})`);
  assert((cl.body || "") === "", `cover letter is left empty at drafting (${(cl.body||"").length} chars): it is written on request`);
  console.log(`✓ completion cleared genStatus, real content written (fit ${done.fit})`);

  // 5) restart reconciliation: forge a running app, restart, expect failed
  const orphanId = "app_genorphan_test";
  await j(`${BASE}/api/apps`, { method: "POST", body: {
    id: orphanId, company: "Orphan Co", role: "Tester", stage: "drafting",
    cv: { docId: "doc_cv_" + orphanId }, coverLetter: { docId: "doc_cl_" + orphanId },
    genStatus: { state: "running", stage: "drafting-cl", progress: 0.55, jobId: "job_fake",
                 startedAt: new Date().toISOString(),
                 inputs: { posting, contextMask: mask, fetchSource: "manual-paste" } },
  }});
  await stopServer();
  startServer();
  await waitForServer();
  const after = await j(`${BASE}/api/apps/${orphanId}`);
  assert(after.genStatus?.state === "failed", `orphan reconciled to failed (${after.genStatus?.state})`);
  assert(after.genStatus?.error?.includes("restart"), "orphan failure mentions restart");
  assert((await j(`${BASE}/api/generations`)).generations.find(x => x.appId === orphanId)?.state === "failed", "orphan listed as failed");
  console.log("✓ restart reconciliation: running → failed (retryable)");

  // 6) retry → flips back to running; then dismiss-guard rejects (not failed)
  const r = await j(`${BASE}/api/generations/${orphanId}/retry`, { method: "POST" });
  assert(r.app?.genStatus?.state === "queued", `retry returns queued placeholder (${r.app?.genStatus?.state})`);
  const rejected = await jRaw(`${BASE}/api/generations/${orphanId}/dismiss`, { method: "POST" });
  assert(rejected.status === 409, `dismiss on a running run is rejected (got ${rejected.status})`);
  console.log("✓ retry re-arms the run; dismiss refuses a non-failed run");

  // cleanup: delete the orphan + completed test apps
  await jRaw(`${BASE}/api/apps/${orphanId}`, { method: "DELETE" });
  await jRaw(`${BASE}/api/apps/${appId}`, { method: "DELETE" });
  console.log("\nGEN TEST OK");
  await stopServer();
  process.exit(0);
}

function assert(v, msg) { if (!v) { console.error("✗", msg); server?.kill(); process.exit(1); } }
async function j(url, opts = {}) {
  const init = { method: opts.method || "GET", headers: {} };
  if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers["content-type"] = "application/json"; }
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${init.method} ${url} -> ${r.status}: ${await r.text()}`);
  return r.json();
}
async function jRaw(url, opts = {}) {
  const init = { method: opts.method || "GET", headers: {} };
  if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers["content-type"] = "application/json"; }
  return fetch(url, init);
}
async function pollJob(id, timeoutMs) {
  const t0 = Date.now();
  while (true) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`job ${id} timed out`);
    await new Promise(r => setTimeout(r, 1000));
    const job = await j(`${BASE}/api/jobs/${id}`);
    if (job.stage === "complete") return job;
    if (job.stage === "failed") throw new Error(`job ${id} failed: ${job.error}`);
  }
}
async function pollGenDone(appId, timeoutMs) {
  const t0 = Date.now();
  while (true) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`gen for ${appId} timed out`);
    await new Promise(r => setTimeout(r, 2000));
    const app = await j(`${BASE}/api/apps/${appId}`);
    if (app.genStatus == null) return app;
    if (app.genStatus.state === "failed") throw new Error(`gen failed: ${app.genStatus.error}`);
  }
}
async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return; } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error("server didn't come up");
}
main().catch(err => { console.error(err); server?.kill(); process.exit(1); });
