// Pipeline tracing for the Run History page.
//
// Every `claude -p` call (claude.mjs#claudeOneShot) is recorded with the exact
// system prompt (includes expanded), the user message, the raw output, timing
// and any error. Calls are filed by *scope* — the candidate or application they
// belong to — via AsyncLocalStorage, so no call site has to pass ids around:
//
//   - HTTP requests: an onRequest hook (index.mjs) picks the app_/cand_ id out
//     of the URL and names the run after the route ("Regenerate summary"…).
//   - Background work sets its own scope with withTrace(): scrape extraction
//     (`job_{jobId}`, moved onto the candidate once it exists), the candidate's
//     job read and web lookup, and each drafting run of an application.
//
// When a candidate is drafted its trace is copied onto the new application, so
// an application's trace reads extract → positioning → cover letter → CV → fit.
//
// Storage: data/traces/{scope}.jsonl (one line per call) and
// data/traces/prompts/{sha}.md (each distinct expanded system prompt, once).
// Recording never throws into the pipeline.
import { AsyncLocalStorage } from "node:async_hooks";
import { appendFile, readFile, writeFile, mkdir, unlink, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const TRACE_DIR = path.join(__dirname, "..", "data", "traces");
const PROMPT_DIR = path.join(TRACE_DIR, "prompts");

const als = new AsyncLocalStorage();

export const newRunId = () => `run_${Date.now().toString(36)}_${randomBytes(2).toString("hex")}`;

/** Run fn with trace context merged over the current one. */
export function withTrace(ctx, fn) {
  return als.run({ ...(als.getStore() || {}), ...ctx }, fn);
}
/** For the Fastify onRequest hook: run the rest of the request in ctx. */
export function enterTrace(ctx, done) {
  als.run({ ...ctx }, done);
}
export const currentTrace = () => als.getStore() || null;

const SAFE_SCOPE = /^[\w-]+$/;
const scopeFile = (scope) => path.join(TRACE_DIR, `${scope}.jsonl`);

// One write chain per file: a copy and a recording never interleave.
const chains = new Map();
function locked(file, fn) {
  const prev = chains.get(file) || Promise.resolve();
  const run = prev.then(fn, fn);
  chains.set(file, run.catch(() => {}));
  return run;
}

// Friendly step name per prompt file.
export const STEP_LABEL = {
  "extract-posting": "Extract posting",
  "job-read": "Read + Fit",
  "refresh-questions": "New questions",
  "refine-gemini": "Refine with Gemini",
  "company-lookup": "Company lookup (web)",
  "generate-cl": "Cover letter",
  "generate-cv": "Positioning + CV",
  "review-cv": "CV screen review",
  "product-signals": "Signal list: what the CV must prove",
  "evaluate-fit": "Fit score",
  "regenerate-cv-section": "CV section rewrite",
  "generate-email": "Recruiter email",
  "generate-linkedin-message": "LinkedIn message",
  "generate-referral-question": "Referral answer",
  "enrich-company": "Company enrichment",
};

export async function recordCall({ promptFile, expandedPrompt, userMessage, stdout, usage, stderr, error, startedAt, endedAt, expectJson }) {
  try {
    const ctx = als.getStore() || {};
    const scope = SAFE_SCOPE.test(ctx.scope || "") ? ctx.scope : "unscoped";
    await mkdir(PROMPT_DIR, { recursive: true });
    let promptSha = null;
    if (expandedPrompt != null) {
      promptSha = createHash("sha1").update(expandedPrompt).digest("hex").slice(0, 16);
      const pf = path.join(PROMPT_DIR, `${promptSha}.md`);
      if (!existsSync(pf)) await writeFile(pf, expandedPrompt, "utf8");
    }
    const prompt = promptFile ? path.basename(promptFile, ".md") : null;
    const entry = {
      id: `call_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`,
      at: new Date(startedAt).toISOString(),
      scope,
      run: ctx.run || null,
      runLabel: ctx.runLabel || null,
      step: STEP_LABEL[prompt] || prompt || "LLM call",
      prompt,
      promptSha,
      expectJson: !!expectJson,
      durationMs: endedAt - startedAt,
      usage: usage || null,   // real tokens from the CLI: {input, cacheRead, output}
      ok: !error,
      error: error ? (error.message || String(error)) : null,
      userMessage,
      output: stdout ?? (error?.raw ?? ""),
      stderr: error ? (stderr || error.stderr || "").slice(0, 4000) : "",
    };
    const file = scopeFile(scope);
    await locked(file, () => appendFile(file, JSON.stringify(entry) + "\n", "utf8"));
  } catch { /* tracing must never break generation */ }
}

/** Scrape traces live under job_{id} until the candidate exists. */
export async function moveTrace(from, to) {
  if (!SAFE_SCOPE.test(from) || !SAFE_SCOPE.test(to)) return;
  const src = scopeFile(from), dst = scopeFile(to);
  await locked(dst, async () => {
    if (!existsSync(src)) return;
    const raw = await readFile(src, "utf8");
    const fixed = raw.split("\n").filter(Boolean).map(l => { try { return JSON.stringify({ ...JSON.parse(l), scope: to }); } catch { return l; } }).join("\n");
    if (fixed) await appendFile(dst, fixed + "\n", "utf8");
    await unlink(src).catch(() => {});
  }).catch(() => {});
}

/** A drafted candidate's calls move onto its new application. */
export async function copyTrace(from, to, { removeSource = true } = {}) {
  if (!SAFE_SCOPE.test(from) || !SAFE_SCOPE.test(to)) return;
  const src = scopeFile(from), dst = scopeFile(to);
  await locked(dst, async () => {
    if (!existsSync(src)) return;
    const raw = await readFile(src, "utf8");
    const lines = raw.split("\n").filter(Boolean).map(l => { try { return JSON.stringify({ ...JSON.parse(l), scope: to, fromCandidate: from }); } catch { return null; } }).filter(Boolean);
    if (lines.length) await appendFile(dst, lines.join("\n") + "\n", "utf8");
    if (removeSource) await unlink(src).catch(() => {});
  }).catch(() => {});
}

// Clear recorded calls: one scope, or (no argument) every scope plus the
// saved prompt snapshots. Only the history goes: applications, candidates,
// documents and an application's saved CV review are not touched. Returns how
// many scopes were removed.
export async function clearTraces(scope) {
  if (scope != null) {
    if (!SAFE_SCOPE.test(scope)) return 0;
    const f = scopeFile(scope);
    return locked(f, async () => { if (!existsSync(f)) return 0; await unlink(f).catch(() => {}); return 1; });
  }
  let n = 0;
  for (const name of await readdir(TRACE_DIR).catch(() => [])) {
    if (!name.endsWith(".jsonl")) continue;
    const f = path.join(TRACE_DIR, name);
    await locked(f, () => unlink(f).catch(() => {}));
    n++;
  }
  for (const name of await readdir(PROMPT_DIR).catch(() => [])) {
    if (name.endsWith(".md")) await unlink(path.join(PROMPT_DIR, name)).catch(() => {});
  }
  return n;
}

export async function listTraceScopes() {
  let names = [];
  try { names = await readdir(TRACE_DIR); } catch { return []; }
  const out = [];
  for (const n of names) {
    if (!n.endsWith(".jsonl")) continue;
    const scope = n.slice(0, -6);
    const s = await stat(path.join(TRACE_DIR, n)).catch(() => null);
    if (s) out.push({ scope, updatedAt: s.mtime.toISOString(), bytes: s.size });
  }
  return out;
}

export async function readTrace(scope) {
  if (!SAFE_SCOPE.test(scope)) return null;
  try {
    const raw = await readFile(scopeFile(scope), "utf8");
    return raw.split("\n").filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return null; }
}

export async function readTracedPrompt(sha) {
  if (!/^[a-f0-9]{8,40}$/.test(sha)) return null;
  try { return await readFile(path.join(PROMPT_DIR, `${sha}.md`), "utf8"); } catch { return null; }
}
