// One-shot: re-approve every already-approved CV / CL across data/applications/*.json
// so they pick up template changes. Calls the live server's POST /api/docs/:id/approve
// (which overwrites the same fixed cv.pdf / cl.pdf paths — no new dated artifacts).
//
// Usage: node scripts/reapprove-all.mjs   (server must be running on 127.0.0.1:8787)
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const appsDir = path.join(repoRoot, "data", "applications");
const BASE = process.env.BASE || "http://127.0.0.1:8787";

async function main() {
  let entries;
  try { entries = await readdir(appsDir); }
  catch (e) { console.error("no applications directory:", e.message); process.exit(1); }
  const apps = [];
  for (const f of entries) {
    if (!f.endsWith(".json")) continue;
    try { apps.push(JSON.parse(await readFile(path.join(appsDir, f), "utf8"))); } catch {}
  }
  console.log(`found ${apps.length} applications on disk`);

  let cvDone = 0, clDone = 0, skipped = 0, failed = 0;
  for (const a of apps) {
    const tasks = [];
    if (a.approvals?.cv && a.cv?.docId) tasks.push({ kind: "cv", docId: a.cv.docId });
    if (tasks.length === 0) { skipped++; continue; }
    for (const t of tasks) {
      process.stdout.write(`re-approving ${t.kind} for ${a.id} (${a.company || "?"}) … `);
      try {
        const r = await fetch(`${BASE}/api/docs/${t.docId}/approve`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        process.stdout.write(`ok (${j.approval?.pdfPath || "?"})\n`);
        if (t.kind === "cv") cvDone++; else clDone++;
      } catch (e) {
        failed++;
        process.stdout.write(`FAIL: ${e.message}\n`);
      }
    }
  }
  console.log("\nDONE");
  console.log(`  CVs re-approved : ${cvDone}`);
  console.log(`  CLs re-approved : ${clDone}`);
  console.log(`  apps skipped (no prior approval): ${skipped}`);
  console.log(`  failures        : ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
