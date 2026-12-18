// Backfill: rebuild existing candidates' positioning briefs so they carry
// `ask.signals` (the 4 ranked signals added 17 Dec 2026). Candidates created
// before that change have a brief with no signals; the Review & draft page
// and the CV pipeline both tolerate that, but the signals panel and the
// signal-led CV only light up once the brief is rebuilt.
//
// Rebuilds through the LIVE server (POST /api/candidates/:id/brief), which is
// the same path the wizard's "Re-read JD" uses and which writes the result
// back onto the candidate file. Each rebuild is one `claude -p` call
// (~45-70s), so this runs a few at a time, not over the whole backlog.
//
// Usage:
//   node scripts/rebuild-briefs.mjs            # default: 5 candidates
//   node scripts/rebuild-briefs.mjs --limit 10 # rebuild up to 10
//   node scripts/rebuild-briefs.mjs --dry-run  # list what WOULD rebuild
//
// Idempotent: candidates whose brief already has ask.signals are skipped, so
// re-running picks up where it left off. Honors BASE (default :8787). The
// server must already be running.

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const DRY = process.argv.includes("--dry-run");
const limitArg = process.argv.indexOf("--limit");
const LIMIT = limitArg !== -1 ? Number(process.argv[limitArg + 1]) : 5;

if (!Number.isFinite(LIMIT) || LIMIT < 1) {
  console.error(`--limit must be a positive number (got ${process.argv[limitArg + 1]})`);
  process.exit(1);
}

async function j(url, opts = {}) {
  const init = { method: opts.method || "GET", headers: {} };
  if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body);
    init.headers["content-type"] = "application/json";
  }
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${init.method} ${url} -> ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

const hasSignals = (c) => Array.isArray(c?.brief?.brief?.ask?.signals) && c.brief.brief.ask.signals.length > 0;

async function main() {
  // Confirm the server is up before we start making LLM calls.
  try { await j(`${BASE}/api/health`); }
  catch { console.error(`No server at ${BASE}. Start it with "npm run dev" (or set BASE).`); process.exit(1); }

  const { candidates } = await j(`${BASE}/api/candidates`);
  // The list view is summaries only; read each candidate to see its brief.
  const needsRebuild = [];
  for (const row of candidates) {
    const c = await j(`${BASE}/api/candidates/${row.id}`);
    if (!hasSignals(c)) needsRebuild.push(c);
  }

  const total = candidates.length;
  const already = total - needsRebuild.length;
  console.log(`${total} candidates · ${already} already have signals · ${needsRebuild.length} to rebuild`);

  const batch = needsRebuild.slice(0, LIMIT);
  if (!batch.length) { console.log("Nothing to do."); return; }

  console.log(`${DRY ? "Would rebuild" : "Rebuilding"} ${batch.length} (of ${needsRebuild.length} remaining):\n`);
  if (DRY) {
    for (const c of batch) console.log(`  - ${c.id}  ${c.posting?.company} — ${c.posting?.title}`);
    console.log(`\nDry run: nothing was changed. Re-run without --dry-run to rebuild.`);
    return;
  }

  let ok = 0;
  for (const c of batch) {
    const label = `${c.posting?.company} — ${c.posting?.title}`;
    const t0 = Date.now();
    try {
      const { brief } = await j(`${BASE}/api/candidates/${c.id}/brief`, { method: "POST", body: {} });
      const sigs = (brief?.ask?.signals || []).map(s => `${s.id}/${s.strength}`).join(", ");
      console.log(`  ✓ ${c.id} ${label} (${((Date.now() - t0) / 1000).toFixed(0)}s) — ${sigs || "no signals returned"}`);
      ok++;
    } catch (err) {
      console.log(`  ✗ ${c.id} ${label} — ${err.message}`);
    }
  }
  console.log(`\nDone: ${ok}/${batch.length} rebuilt. ${needsRebuild.length - ok} still without signals; re-run to continue.`);
}

main().catch(err => { console.error(err); process.exit(1); });
