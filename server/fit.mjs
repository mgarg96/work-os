import { pushRoleTypeBlock } from "./role-type.mjs";
// Fit-score evaluator. Spawns `claude -p` with prompts/evaluate-fit.md against
// posting + profile + (optional) experience corpus, returns the structured
// score JSON. Wired into the generate flow (post CV+CL drafting) and exposed
// directly via POST /api/apps/:id/recompute-fit.
import path from "node:path";
import { fileURLToPath } from "node:url";

import { claudeOneShot } from "./claude.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIT_PROMPT = path.join(__dirname, "prompts", "evaluate-fit.md");

const FALLBACK = { global: 0, dimensions: {}, summary: "fit eval failed", verdict: "Weak" };

export async function evaluateFit({ posting, profile, corpus = [], careerNarrative = "" }) {
  const lines = [
    "Profile:",
    "```json",
    JSON.stringify(profile, null, 2),
    "```",
    "",
    "Posting:",
    "```json",
    JSON.stringify(posting, null, 2),
    "```",
    "",
  ];
  pushRoleTypeBlock(lines, posting);

  if (corpus.length > 0) {
    lines.push("Experience corpus (per-employer markdown files):");
    for (const block of corpus) {
      lines.push(`\n### ${block.slug} — ${block.company} · ${block.role}`);
      for (const f of block.files) {
        lines.push(`#### ${block.slug}/${f.name}`);
        lines.push("```markdown");
        lines.push(truncate(f.content, 12_000));
        lines.push("```");
        lines.push("");
      }
    }
  }

  if (careerNarrative) {
    lines.push("Career narrative:");
    lines.push("```markdown");
    lines.push(truncate(careerNarrative, 8_000));
    lines.push("```");
    lines.push("");
  }

  lines.push("Score per the rubric. Wrap the JSON between the sentinels.");

  const obj = await claudeOneShot({
    systemPromptFile: FIT_PROMPT,
    userMessage: lines.join("\n"),
    expectJson: true,
  });

  return normalize(obj);
}

// Defensive sanitiser — clamp the LLM's output into the documented shape so
// downstream code can trust it without re-validating.
export function normalizeFit(obj) { return normalize(obj); }
function normalize(obj) {
  if (!obj || typeof obj !== "object") return FALLBACK;
  const dims = obj.dimensions || {};
  const dim = (name, max = 5) => {
    const d = dims[name] || {};
    let s = Number(d.score);
    if (!Number.isFinite(s)) s = 3;
    if (s < 0) s = 0;
    if (s > max) s = max;
    return { score: s, rationale: typeof d.rationale === "string" ? d.rationale : "" };
  };
  const out = {
    dimensions: {
      cv_match:   dim("cv_match"),
      north_star: dim("north_star"),
      cultural:   dim("cultural"),
      red_flags:  dim("red_flags", 2),
    },
    summary: typeof obj.summary === "string" ? obj.summary : "",
    verdict: ["Strong", "Good", "Decent", "Weak"].includes(obj.verdict) ? obj.verdict : "Decent",
  };
  // Compute global server-side from the dims so the LLM can't drift.
  const w =
    out.dimensions.cv_match.score   * 0.45 +
    out.dimensions.north_star.score * 0.35 +
    out.dimensions.cultural.score   * 0.20
    - out.dimensions.red_flags.score;
  const clamped = Math.max(1, Math.min(5, w));
  out.global = Math.round(clamped * 20);
  // Update verdict if it disagrees with the unnormalised average.
  out.verdict = w >= 4.5 ? "Strong" : w >= 4.0 ? "Good" : w >= 3.5 ? "Decent" : "Weak";
  return out;
}

function truncate(s, n) {
  if (!s) return "";
  if (s.length <= n) return s;
  return s.slice(0, n) + `\n\n[…truncated, ${s.length - n} chars omitted]`;
}
