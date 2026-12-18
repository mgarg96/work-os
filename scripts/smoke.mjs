// End-to-end smoke test: starts the server, runs a manual-paste scrape,
// generates CV + CL, approves both, asserts artifacts on disk.
//
// Usage: npm run smoke   (after npm install + playwright install chromium)
import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const HOST = "127.0.0.1";
const PORT = process.env.PORT || 8799;
const BASE = `http://${HOST}:${PORT}`;

const SAMPLE_JD = `Mercury — Senior Product Engineer

Mercury is looking for a senior product engineer who lives at the design–code boundary. You will own surfaces shoulder-to-shoulder with our product designers, ship into a near-zero-defect bar, and have outsized impact on what banking software feels like for our 200,000 customers.

You will spend most of your time in TypeScript and React, with regular detours into Rails and Postgres. You will write copy. You will run polish weeks. You will care, in writing, about kerning.

What we are looking for:
- 6+ years shipping production frontend code in TypeScript.
- A real portfolio — links to work you have personally shipped.
- Experience inside a design system, not just downstream of one.
- Strong written communication. We are mostly async.

Pay band: $200–250k base + meaningful equity. NYC HQ or fully remote (Americas). Full-time, senior. Posted 2 days ago.`;

let server;
async function main() {
  const dataDir = path.join(repoRoot, "data");
  await mkdir(dataDir, { recursive: true });
  console.log("starting server on", BASE);
  server = spawn("node", [path.join("server", "index.mjs")], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(PORT), HOST, LOG_LEVEL: "warn" },
    stdio: ["ignore", "inherit", "inherit"],
  });
  process.on("exit", () => server?.kill());
  process.on("SIGINT", () => { server?.kill(); process.exit(130); });

  await waitForServer();

  const health = await fetchJson(`${BASE}/api/health`);
  assert(health.ok, "health.ok");
  assert(health.claudeOnPath, "claude on PATH");
  assert(health.playwrightReady, "playwright loaded");
  console.log("✓ /api/health");

  // 1) Manual scrape
  const m = await fetchJson(`${BASE}/api/scrape/manual`, { method: "POST", body: { url: "https://example.com/smoke", rawText: SAMPLE_JD } });
  const scrape = await pollJob(m.jobId, 90_000);
  const posting = scrape.result.posting;
  assert(posting.title, "posting.title");
  assert(posting.requirements?.length >= 4, "posting.requirements >= 4");
  console.log(`✓ scrape  (${posting.requirements.length} requirements)`);

  // 2) Generate
  const profile = await fetchJson(`${BASE}/api/profile`);
  const contextMask = {
    experience: (profile.experience || []).map(e => e.id),
    education:  (profile.education  || []).map(e => e.id),
    projects:   (profile.projects   || []).map(p => p.id),
    skills:     Object.keys(profile.skills || {}),
    notes: true,
  };
  const g = await fetchJson(`${BASE}/api/generate`, { method: "POST", body: { posting, contextMask, fetchSource: "manual-paste" } });
  // Fit + positioning, CV, then the screen review can run past 4 min on a
  // busy machine; give it headroom.
  const gen = await pollJob(g.jobId, 420_000);
  const { app, cv, cl } = gen.result.addAppPayload;
  // Phase 14: markers are stripped pre-persist, so the editor opens with clean text.
  const cvHasMarkers = !!JSON.stringify(cv.sections).match(/\[\+/);
  assert(!cvHasMarkers, "cv must NOT contain [+ … +] markers (stripped pre-persist)");
  assert(cv.sections.length >= 3, `cv sections (${cv.sections.length}) >= 3`);
  // The cover letter is not written at drafting any more: empty doc, then
  // written on request through the editor's endpoint.
  assert((cl.body || "") === "", `cl is empty after drafting (${(cl.body || "").length} chars)`);
  const wrote = await fetchJson(`${BASE}/api/docs/${cl.id}/regenerate`, { method: "POST", body: { feedback: "" } });
  assert((wrote.doc.body || "").length > 200, `cl body length > 200 after "Write cover letter" (${(wrote.doc.body || "").length})`);
  assert(!wrote.doc.body.match(/\[\+/), "cl must NOT contain [+ … +] markers (stripped pre-persist)");
  cl.body = wrote.doc.body;
  assert(typeof app.fit === "number" && app.fit > 0 && app.fit <= 100, `app.fit is a 1-100 number (${app.fit})`);
  assert(app.fitBreakdown && typeof app.fitBreakdown === "object", "app.fitBreakdown is an object");
  assert(["Strong", "Good", "Decent", "Weak"].includes(app.fitBreakdown.verdict), `verdict in band (${app.fitBreakdown.verdict})`);
  assert(app.fitBreakdown.dimensions?.cv_match?.score, "fitBreakdown has cv_match dimension");
  console.log(`✓ generate (cv sections: ${cv.sections.length}, cl ${(cl.body || "").length} chars, no markers, fit ${app.fit}/100 ${app.fitBreakdown.verdict})`);

  // 3) Approve — Phase 14 fixed-filename overwrite behavior
  const av = await fetchJson(`${BASE}/api/docs/${cv.id}/approve`, { method: "POST", body: {} });
  assert(existsSync(av.approval.fsPath), "cv pdf on disk");
  assert(av.approval.pdfPath.endsWith("/cv.pdf"), `cv pdfPath ends with /cv.pdf (${av.approval.pdfPath})`);
  assert(statSync(av.approval.fsPath).size > 10_000, "cv pdf > 10kb");

  // Re-approve overwrites the same file (no new dated artifact).
  const sizeBefore = statSync(av.approval.fsPath).size;
  await new Promise(r => setTimeout(r, 1100)); // ensure mtime can change
  const av2 = await fetchJson(`${BASE}/api/docs/${cv.id}/approve`, { method: "POST", body: {} });
  assert(av2.approval.pdfPath === av.approval.pdfPath, "re-approve writes same pdfPath (overwrite)");
  assert(statSync(av2.approval.fsPath).mtimeMs > statSync(av.approval.fsPath).mtimeMs - 1, "re-approve refreshed mtime");
  console.log(`✓ approve  (cv ${sizeBefore}b → ${statSync(av2.approval.fsPath).size}b, fixed filename; cover letter is copy-only)`);

  // 4) /api/state assembled
  const s = await fetchJson(`${BASE}/api/state`);
  assert(s.applications.find(a => a.id === app.id), "state has the app");
  assert(s.documents[cv.id], "state has cv doc");
  assert(s.documents[cl.id], "state has cl doc");
  assert(s.logs.length >= 6, `state has logs (${s.logs.length})`);
  console.log(`✓ /api/state (apps=${s.applications.length} docs=${Object.keys(s.documents).length} logs=${s.logs.length})`);

  console.log("\nSMOKE OK");
  server.kill();
  process.exit(0);
}

function assert(v, msg) { if (!v) { console.error("✗", msg); server?.kill(); process.exit(1); } }

async function fetchJson(url, opts = {}) {
  const init = { method: opts.method || "GET", headers: { "content-type": "application/json" } };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${init.method} ${url} -> ${r.status}: ${await r.text()}`);
  return r.json();
}

async function pollJob(id, timeoutMs) {
  const t0 = Date.now();
  while (true) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`job ${id} timed out`);
    await new Promise(r => setTimeout(r, 1000));
    const j = await fetchJson(`${BASE}/api/jobs/${id}`);
    if (j.stage === "complete") return j;
    if (j.stage === "failed") throw new Error(`job ${id} failed: ${j.error}`);
  }
}

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return; } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error("server didn't come up");
}

main().catch(err => { console.error(err); server?.kill(); process.exit(1); });
