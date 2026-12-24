// Second-opinion polish by Google's Gemini ("Refine with Gemini" in the
// editor). Claude drafts from the corpus; Gemini only rewords one part of a
// finished draft. It is given the job, the pitch and the whole CV for context,
// and never the experience corpus: it has nothing to add facts from, and the
// checks below reject any number or skill that was not already in the part.
//
// Key: GEMINI_API_KEY, or the gitignored file data/.gemini-key.
// Models: GEMINI_MODEL, a comma-separated list tried in order (default: Pro,
// then Flash if Pro is busy or out of quota). A busy model is retried, then the next is tried.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolvePromptFile, parseLenient } from "./claude.mjs";
import { recordCall } from "./trace.mjs";
import { readPlaybook } from "./playbook.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROMPT = path.join(__dirname, "prompts", "refine-gemini.md");
const KEY_FILE = path.join(__dirname, "..", "data", ".gemini-key");
const MODELS = () => (process.env.GEMINI_MODEL || "gemini-pro-latest,gemini-flash-latest").split(",").map(m => m.trim()).filter(Boolean);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function apiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  try { return readFileSync(KEY_FILE, "utf8").trim(); } catch { return ""; }
}
export const geminiConfigured = () => !!apiKey();

async function geminiJson({ userMessage }) {
  const key = apiKey();
  if (!key) throw new Error("No Gemini key. Set GEMINI_API_KEY or put the key in data/.gemini-key.");
  const expandedPrompt = readFileSync(resolvePromptFile(PROMPT), "utf8");
  const startedAt = Date.now();
  let stdout = null, usage = null;
  try {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: expandedPrompt }] },
      contents: [{ role: "user", parts: [{ text: userMessage }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.8 },
    });
    // Busy (503) or timed out: one more try on the same model. No quota (429),
    // retired (404) or still busy: the next model in the list.
    let data = null, lastErr = null;
    outer: for (const model of MODELS()) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
            method: "POST",
            headers: { "content-type": "application/json", "x-goog-api-key": key },   // header, never the URL
            body, signal: AbortSignal.timeout(Number(process.env.GEMINI_TIMEOUT_MS || 90_000)),
          });
          const d = await res.json().catch(() => ({}));
          if (res.ok) { data = d; break outer; }
          lastErr = new Error(`Gemini (${model}) ${res.status}: ${String(d?.error?.message || "request failed").split("\n")[0].slice(0, 220)}`);
          if (res.status === 402) throw Object.assign(new Error("Your Gemini account has no credits left. Add credits in Google AI Studio (aistudio.google.com → your project → Billing), then try again."), { fatal: true });
          if (res.status === 400 || res.status === 401 || res.status === 403) throw Object.assign(lastErr, { fatal: true });
          if (res.status !== 503 && res.status !== 500) break;   // 429 / 404: next model
        } catch (err) {
          if (err?.fatal) throw err;
          lastErr = err?.name === "TimeoutError" ? new Error(`Gemini (${model}) did not answer in time`) : err;
        }
        await sleep(2500);
      }
    }
    if (!data) throw lastErr || new Error("Gemini request failed");
    stdout = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    const u = data?.usageMetadata || {};
    usage = { input: u.promptTokenCount || 0, cacheRead: u.cachedContentTokenCount || 0, output: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) };
    if (!stdout) throw new Error(`Gemini returned no text (${data?.candidates?.[0]?.finishReason || "empty"})`);
    const parsed = parseLenient(stdout);
    await recordCall({ promptFile: PROMPT, expandedPrompt, userMessage, stdout, usage, startedAt, endedAt: Date.now(), expectJson: true });
    return parsed;
  } catch (err) {
    await recordCall({ promptFile: PROMPT, expandedPrompt, userMessage, stdout, usage, error: err, startedAt, endedAt: Date.now(), expectJson: true });
    throw err;
  }
}

// ---- Truthfulness checks (code decides, not the model) -------------------
const numbersIn = (t) => new Set((String(t || "").match(/\d[\d,.]*\d|\d/g) || []).map(n => n.replace(/,/g, "").replace(/\.$/, "")));
// A refinement rewords: every number in it must already be in the text it replaces.
export function newNumbers(before, after) {
  const had = numbersIn(before);
  return [...numbersIn(after)].filter(n => !had.has(n));
}
const str = (v) => (typeof v === "string" ? v.trim() : "");

const cvAsText = (sections) => (sections || []).map(s => {
  const head = `## ${s.id === "summary" ? "About" : s.name || s.id}`;
  const body = (s.entries || []).map(e => e.kvs
    ? e.kvs.map(([k, v]) => (s.id === "summary" ? v : `${k}: ${v}`)).join("\n")
    : `${e.role || ""} · ${e.org || ""}${e.when ? ` · ${e.when}` : ""}\n${(e.bullets || []).map(b => `- ${b}`).join("\n")}`).join("\n\n");
  return `${head}\n${body}`;
}).join("\n\n");

// `part`: {kind: "summary"|"experience"|"project"|"skills"|"letter", ...}
//   summary  {text}                    -> {text, read, adjustments}
//            (always the "tight, high-impact" version: the candidate's choice)
//   experience / project {role, org, when, bullets}  -> {bullets} (same count)
//   project (key/value row) {name, text}             -> {text}
//   skills   {rows: [[label, items]]}  -> {rows} (same labels, no new skill)
//   letter   {text}                    -> {text}
export async function refineWithGemini({ app, posting, sections, part, feedback = "" }) {
  const pitch = app?.cvPositioning || app?.contextMask?.brief?.chosen || null;
  const keywords = (app?.contextMask?.brief?.keywords || []).filter(k => k.claimable).map(k => k.term);
  const playbook = await readPlaybook().catch(() => null);
  const lines = [
    "## The job this application is for", "```json",
    JSON.stringify({ title: posting?.title, company: posting?.company, roleType: posting?.roleType, requirements: posting?.requirements, description: String(posting?.description || "").slice(0, 4000) }, null, 2),
    "```", "",
  ];
  if (pitch) lines.push("## The pitch this CV makes (decided when it was drafted)", "```json",
    JSON.stringify({ hire: pitch.hire, pitch: pitch.pitch, identity: pitch.identity, lead: pitch.lead, support: pitch.support, why: pitch.why }, null, 2), "```", "");
  if (keywords.length) lines.push("## Screening keywords the candidate can truthfully claim", keywords.join(", "), "");
  if (playbook?.rules?.length) lines.push("## The candidate's standing rules for every CV", ...playbook.rules.map(r => `- ${r.text}`), "");
  if (sections?.length) lines.push("## The whole CV as it stands (context only: do not rewrite it)", cvAsText(sections), "");

  let before = "";
  if (part.kind === "summary") {
    before = part.text;
    lines.push("## PART TO REFINE: the Summary (\"About\")", part.text, "", "Return the read, the tight high-impact summary and the adjustments.");
  } else if (part.kind === "letter") {
    before = part.text;
    lines.push("## PART TO REFINE: the cover letter", part.text, "", 'Return {"text": "<the refined letter, same paragraphs separated by a blank line>"}.');
  } else if (part.kind === "skills") {
    before = part.rows.map(r => r.join(": ")).join("\n");
    lines.push("## PART TO REFINE: the Skills section", ...part.rows.map(([k, v]) => `${k}: ${v}`), "", `Return {"rows": [["<label>", "<items, comma separated>"], ...]} with the same ${part.rows.length} labels in the same order.`);
  } else if (part.name !== undefined) {
    before = part.text;
    lines.push(`## PART TO REFINE: one project, "${part.name}"`, part.text, "", 'Return {"text": "<the refined project text>"}.');
  } else {
    before = (part.bullets || []).join("\n");
    const what = part.kind === "project" ? "one Projects entry" : "one Experience entry";
    lines.push(`## PART TO REFINE: ${what}`, `${part.role || ""} · ${part.org || ""}${part.when ? ` · ${part.when}` : ""}`,
      ...(part.bullets || []).map((b, i) => `${i + 1}. ${b}`), "",
      `Return {"bullets": ["...", ...]} with exactly ${part.bullets.length} bullets in the same order. The role, employer and dates are fixed and are not yours to change.`);
  }
  if (feedback) lines.push("", "## The candidate's note for this refinement (follow it, within the rules)", feedback);

  const raw = await geminiJson({ userMessage: lines.join("\n") });

  let after = "", out = {};
  if (part.kind === "summary") {
    const text = str(raw?.text) || str(raw?.options?.[0]?.text);
    if (!text) throw new Error("Gemini returned no summary; nothing was changed.");
    const added = newNumbers(before, text);
    if (added.length) throw new Error(`Gemini introduced a number that was not in your text (${added.slice(0, 4).join(", ")}); nothing was changed.`);
    // A screening keyword the summary carried must still be there, same spelling.
    const has = (t, k) => t.toLowerCase().includes(k.toLowerCase());
    const lost = keywords.filter(k => has(before, k) && !has(text, k));
    if (lost.length) throw new Error(`Gemini dropped a screening keyword (${lost.slice(0, 4).join(", ")}); nothing was changed.`);
    return { text, read: str(raw?.read), adjustments: (Array.isArray(raw?.adjustments) ? raw.adjustments : []).map(str).filter(Boolean).slice(0, 4) };
  }
  if (part.kind === "skills") {
    const have = before.toLowerCase();
    const rows = Array.isArray(raw?.rows) ? raw.rows : [];
    if (rows.length !== part.rows.length) throw new Error("Gemini changed the number of skill rows; nothing was changed.");
    // Labels stay as they were; an item that was not already in Skills is dropped.
    out.rows = part.rows.map(([label, old], i) => {
      const items = str(Array.isArray(rows[i]) ? rows[i][1] : rows[i]?.items).split(",").map(s => s.trim()).filter(Boolean)
        .filter(it => have.includes(it.toLowerCase()));
      return [label, items.length ? items.join(", ") : old];
    });
    after = out.rows.map(r => r.join(": ")).join("\n");
  } else if (part.bullets) {
    const bullets = (Array.isArray(raw?.bullets) ? raw.bullets : []).map(str);
    if (bullets.length !== part.bullets.length || bullets.some(b => !b)) throw new Error("Gemini changed the number of bullets; nothing was changed.");
    out.bullets = bullets; after = bullets.join("\n");
  } else {
    out.text = str(raw?.text);
    if (!out.text) throw new Error("Gemini returned no text; nothing was changed.");
    after = out.text;
  }
  const added = newNumbers(before, after);
  if (added.length) throw new Error(`Gemini introduced a number that was not in your text (${added.slice(0, 4).join(", ")}); nothing was changed. Try again.`);
  return out;
}

// The default last step for the About / Summary (and only for it): Gemini's
// tight, high-impact version replaces the drafted one. Used by drafting
// (tailor.mjs#runGenerate) and by "Regenerate summary". Never throws: when
// Gemini is unavailable or a check rejects its version, the draft stands and
// the record says why. GEMINI_ABOUT=off turns the step off.
export async function refineAbout({ app, posting, sections, feedback = "" }) {
  const at = new Date().toISOString();
  const si = (sections || []).findIndex(sec => sec.id === "summary");
  const before = si < 0 ? "" : str(sections[si].entries?.[0]?.kvs?.[0]?.[1]);
  const skip = (reason) => ({ sections, record: { applied: false, reason, at } });
  if (process.env.GEMINI_ABOUT === "off") return skip("turned off (GEMINI_ABOUT=off)");
  if (!before) return skip("no summary to refine");
  if (!geminiConfigured()) return skip("no Gemini key");
  try {
    const out = await refineWithGemini({ app, posting, sections, part: { kind: "summary", text: before }, feedback });
    const label = sections[si].entries[0].kvs[0][0] || "Summary";
    return {
      sections: sections.map((sec, i) => i !== si ? sec : { ...sec, entries: [{ kvs: [[label, out.text]] }] }),
      record: { applied: true, reason: "", read: out.read, adjustments: out.adjustments, before, at },
    };
  } catch (err) { return skip(err?.message || String(err)); }
}
