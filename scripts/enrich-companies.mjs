// One-shot backfill: for every application that is missing structured company
// metadata (companyStage, companyHeadcount, ...), re-read its cached posting
// and ask the LLM to fill in just those fields. Then PATCH the app via the
// live server so the change goes through the normal route (which also writes
// a revertable `company-meta-edit` log entry).
//
// Usage: node scripts/enrich-companies.mjs        (server running on :8787)
//        node scripts/enrich-companies.mjs --force (re-enrich even if filled)
//
// Idempotent without --force: apps that already carry a non-empty companyStage
// are left alone.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { claudeOneShot } from "../server/claude.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot  = path.resolve(__dirname, "..");
const appsDir   = path.join(repoRoot, "data", "applications");
const postingsDir = path.join(repoRoot, "data", "postings");
const PROMPT    = path.join(repoRoot, "server", "prompts", "enrich-company.md");
const BASE      = process.env.BASE || "http://127.0.0.1:8787";
const FORCE     = process.argv.includes("--force");

function isAlreadyEnriched(app) {
  return !!(app.companyStage && app.companyStage.length);
}

async function loadJson(p) {
  try { return JSON.parse(await readFile(p, "utf8")); }
  catch { return null; }
}

async function enrichOne(app, posting) {
  const userMessage = [
    `Company: ${app.company || posting?.company || ""}`,
    `Role: ${app.role || posting?.title || ""}`,
    "",
    "Posting JSON:",
    "```json",
    JSON.stringify(posting || {}, null, 2),
    "```",
    "",
    "Return the structured company fields per the schema. Wrap the JSON between the sentinels.",
  ].join("\n");
  return claudeOneShot({
    systemPromptFile: PROMPT,
    userMessage,
    expectJson: true,
  });
}

async function main() {
  let entries;
  try { entries = await readdir(appsDir); }
  catch (e) { console.error("no applications directory:", e.message); process.exit(1); }

  const apps = [];
  for (const f of entries) {
    if (!f.endsWith(".json")) continue;
    const app = await loadJson(path.join(appsDir, f));
    if (app) apps.push(app);
  }
  console.log(`scanning ${apps.length} applications (${FORCE ? "force-mode" : "idempotent"})`);

  let enriched = 0, skipped = 0, failed = 0, noPosting = 0;
  for (const a of apps) {
    if (!FORCE && isAlreadyEnriched(a)) { skipped++; continue; }
    const posting = await loadJson(path.join(postingsDir, `${a.id}.json`));
    if (!posting) {
      noPosting++;
      console.log(`  ${a.id} (${a.company || "?"}) — no cached posting, skipping`);
      continue;
    }
    process.stdout.write(`  ${a.id} (${a.company || "?"}) — enriching … `);
    try {
      const out = await enrichOne(a, posting);
      // Only overwrite empty fields (unless --force) so any manual edits the
      // user already made stick.
      const patch = {};
      const pick = (key, value, coerce = (v) => v) => {
        if (value == null) return;
        if (!FORCE && a[key] && (typeof a[key] !== "string" || a[key].trim())) return;
        patch[key] = coerce(value);
      };
      pick("companyStage",     out.companyStage,     (v) => String(v || ""));
      pick("companyHeadcount", out.companyHeadcount, (v) => (typeof v === "number" && isFinite(v) && v > 0 ? v : null));
      pick("companyHQ",        out.companyHQ,        (v) => String(v || ""));
      pick("companyFunding",   out.companyFunding,   (v) => String(v || ""));
      pick("companyIndustry",  out.companyIndustry,  (v) => String(v || ""));
      pick("companyWebsite",   out.companyWebsite,   (v) => String(v || ""));
      pick("jobCountry",       out.jobCountry,       (v) => String(v || ""));
      if (FORCE || typeof a.remoteOk !== "boolean") patch.remoteOk = !!out.remoteOk;

      if (Object.keys(patch).length === 0) {
        process.stdout.write(`no changes\n`);
        skipped++; continue;
      }
      const r = await fetch(`${BASE}/api/apps/${a.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      process.stdout.write(`ok (${Object.keys(patch).length} fields)\n`);
      enriched++;
    } catch (e) {
      failed++;
      process.stdout.write(`FAIL: ${e.message}\n`);
    }
  }
  console.log("\nDONE");
  console.log(`  enriched          : ${enriched}`);
  console.log(`  skipped (already) : ${skipped}`);
  console.log(`  no cached posting : ${noPosting}`);
  console.log(`  failures          : ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
