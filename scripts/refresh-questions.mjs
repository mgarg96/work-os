#!/usr/bin/env node
// New questions for candidates that are already read, written against the
// resume playbook as it is now (POST /api/candidates/:id/refresh-questions:
// one small call each; the fit score and the job read are not redone).
// Only candidates whose questions are older than the latest playbook entry.
//
//   node scripts/refresh-questions.mjs --min-fit 80      (server on :8787)
//   node scripts/refresh-questions.mjs --min-fit 80 --dry-run
const BASE = process.env.BASE || "http://127.0.0.1:8787";
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const MIN = Number(arg("--min-fit", 80)), DRY = process.argv.includes("--dry-run"), CONC = Number(arg("--concurrency", 2));
const j = async (p, o) => { const r = await fetch(BASE + p, o); const b = await r.json(); if (!r.ok) throw new Error(b.error || r.status); return b; };

const pb = await j("/api/playbook");
const latest = [...(pb.rules || []), ...(pb.facts || [])].filter(e => e.source !== "seed").map(e => e.at || "").sort().pop() || "";
const list = (await j("/api/candidates")).candidates.filter(c => typeof c.fit === "number" && c.fit >= MIN && c.briefState === "done");
const todo = [];
for (const c of list) {
  const b = (await j(`/api/candidates/${c.id}`)).brief?.brief;
  if ((b?.questionsAt || b?.generatedAt || "") < latest) todo.push(c);
}
console.log(`fit >= ${MIN}: ${list.length} candidates, ${todo.length} with questions older than the playbook`);
if (DRY) { todo.forEach(c => console.log(`  ${c.fit}  ${c.company} · ${c.title}`)); process.exit(0); }
let ok = 0, fail = 0, n = 0;
const one = async (c, attempt = 0) => {
  try { await j(`/api/candidates/${c.id}/refresh-questions`, { method: "POST", signal: AbortSignal.timeout(200000) }); ok++; console.log(`[${++n}/${todo.length}] ok    ${c.fit}  ${c.company} · ${c.title}`); }
  catch (e) { if (attempt < 1) return one(c, attempt + 1); fail++; console.log(`[${++n}/${todo.length}] FAIL  ${c.company}: ${String(e.message || e).slice(0, 80)}`); }
};
const q = [...todo];
await Promise.all(Array.from({ length: CONC }, async () => { while (q.length) await one(q.shift()); }));
console.log(`DONE ok=${ok} fail=${fail} of ${todo.length}`);
