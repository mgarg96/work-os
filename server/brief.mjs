import { pushRoleTypeBlock, resolveRoleType } from "./role-type.mjs";
// Positioning brief: what the JD asks for, what the company does, and 4
// positioning options for the candidate (prompts/positioning-brief.md).
//
// The USER chooses: one option (`brief.selected`, 0-3), optionally with their
// own instructions (`contextMask.positioningNotes`), or no option and only
// their own instructions (`selected: null`). Nothing is auto-picked in the UI.
//
// Lifecycle:
//   - Built in the background as soon as a scrape finishes (`attachBriefToJob`),
//     so it is usually ready by the time the user reaches "Pick context".
//   - The wizard (and the editor's Regenerate dialog) render it with
//     `PositioningPicker` and send it as `contextMask.brief` with
//     `contextMask.positioning = "brief"`.
//   - If missing when generation starts (retry of an older app, or a legacy
//     `auto` app being regenerated), `runGenerate` builds it and uses
//     option 0. Saved on the app's contextMask, so retries, regenerates and
//     section regenerates all follow the same choice.
import path from "node:path";
import { fileURLToPath } from "node:url";

import { claudeOneShot } from "./claude.mjs";
import * as Jobs from "./jobs.mjs";
import { readExperienceManifest, readExperienceFile, readCandidate, writeCandidate, readProfile } from "./store.mjs";
import { normalizeFit } from "./fit.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIEF_PROMPT = path.join(__dirname, "prompts", "positioning-brief.md");
const BRIEF_FILES = ["overview.md", "projects.md", "metrics.md", "case-study.md"];

// The signal list in prompts/product-signals.md: what a product-leader CV has
// to prove today. The brief ranks the 4 this JD screens hardest for, each with
// the candidate's best proof and an honest strength (strong / partial / gap).
export const SIGNAL_LABEL = {
  outcome:    "Outcome and impact, not output",
  judgment:   "Judgment: what was worth building",
  customer:   "First-hand customer contact",
  ai:         "AI fluency with heft",
  builder:    "Builder leverage and technical depth",
  systems:    "Systems thinking and the core value",
  speed:      "Speed and adaptation",
  leadership: "Leading without authority, trajectory",
};
const STRENGTHS = ["strong", "partial", "gap"];

// "brief" is the current flow; "auto" / absent are legacy apps, which get a
// brief built at generation time. The manual modes (enterprise, technical, …)
// are legacy too and keep their old lead-employer directive.
export const usesBrief = (mask) => !mask?.positioning || mask.positioning === "auto" || mask.positioning === "brief";

// `brief.selected` may be one index (a single angle) or an array of indices
// (the user combined several angles). selectedOptions returns them all;
// selectedOption returns the primary (first) for single-use call sites.
export function selectedOptions(brief) {
  if (!brief) return [];
  const sel = brief.selected;
  const idx = sel === null || sel === undefined ? [] : Array.isArray(sel) ? sel : [sel];
  return idx.map(i => brief.options?.[i]).filter(Boolean);
}
export function selectedOption(brief) {
  return selectedOptions(brief)[0] || null;
}

// `slugs`: employers the options may draw from (contextMask.experience); all
// corpus employers when omitted.
export async function buildBrief({ posting, slugs }) {
  const manifest = await readExperienceManifest();
  const all = manifest?.experiences || {};
  const use = (slugs?.length ? slugs : Object.keys(all)).filter(s => all[s]);
  if (!use.length) throw new Error("no experience corpus to match against");

  const lines = [
    "Job posting JSON:",
    "```json",
    JSON.stringify({
      title: posting.title, company: posting.company, companyMeta: posting.companyMeta,
      companyIndustry: posting.companyIndustry, companyStage: posting.companyStage,
      companyWebsite: posting.companyWebsite, type: posting.type,
      description: posting.description, requirements: posting.requirements,
      roleType: posting.roleType,
    }, null, 2),
    "```",
    "",
  ];
  pushRoleTypeBlock(lines, posting);
  lines.push(
    "Candidate roles:",
    ...use.map(s => `- ${s}: ${all[s].company} · ${all[s].role} · ${all[s].duration || ""}`),
    "",
    "Experience corpus:",
  );
  for (const slug of use) {
    lines.push(`\n### ${slug} — ${all[slug].company} · ${all[slug].role}`);
    for (const name of BRIEF_FILES) {
      const r = await readExperienceFile(slug, name).catch(() => null);
      if (!r?.content) continue;
      lines.push(`#### ${slug}/${name}`, "```markdown", r.content.slice(0, 14_000), "```", "");
    }
  }
  // For the fit score (Part 4 of the prompt): who the candidate is beyond the
  // corpus. Traits are left out: they are for writing, not for scoring.
  const profile = await readProfile().catch(() => null);
  if (profile) {
    const { traits, ...rest } = profile;
    lines.push("Candidate profile JSON (for the fit score):", "```json", JSON.stringify(rest, null, 2), "```", "");
  }
  lines.push("Produce the fit score and the positioning options per the schema. Wrap the JSON between the sentinels.");

  const raw = await claudeOneShot({ systemPromptFile: BRIEF_PROMPT, userMessage: lines.join("\n"), expectJson: true });
  // Options are written for one role type; the editor rebuilds them if the
  // app's role type changes later.
  // `fit` rides on the brief (candidate card, then app.fit at drafting). Null
  // if the model left it out: drafting then scores it with evaluate-fit.md.
  const fit = raw?.fit?.dimensions ? normalizeFit(raw.fit) : null;
  const provenBy = provenSignalsBySlug(profile, all);
  return { ...normalizeBrief(raw, use, all, provenBy), fit, roleType: resolveRoleType(posting) };
}

// Map each signal id -> the employers the user says prove it, parsed from
// profile.yml `proven_signals` (each `where` entry begins with the slug). This
// is the breadth shown as chips under a signal; it does not change strength.
function provenSignalsBySlug(profile, manifest) {
  const out = {};
  for (const e of (Array.isArray(profile?.proven_signals) ? profile.proven_signals : [])) {
    const id = typeof e?.signal === "string" ? e.signal.trim() : "";
    if (!id) continue;
    const slugs = [];
    for (const w of (Array.isArray(e?.where) ? e.where : [])) {
      const m = String(w).trim().match(/^([a-z0-9_-]+)/i);
      const slug = m ? m[1].toLowerCase() : "";
      if (slug && manifest[slug] && !slugs.includes(slug)) slugs.push(slug);
    }
    if (slugs.length) out[id] = slugs;
  }
  return out;
}

function normalizeBrief(raw, slugs, manifest, provenBy = {}) {
  const ok = new Set(slugs);
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const arr = (v) => (Array.isArray(v) ? v : []);
  const ask = raw?.ask || {};
  const mustHaves = arr(ask.mustHaves).slice(0, 3)
    .map(m => ({ need: str(m?.need), jdQuote: str(m?.jdQuote) }))
    .filter(m => m.need);
  const story = (s) => ({ slug: str(s?.slug), company: manifest[str(s?.slug)]?.company || "", story: str(s?.story), proof: str(s?.proof) });
  // Optional: briefs built before the signal list existed have none.
  const seen = new Set();
  const signals = arr(ask.signals)
    .map(g => {
      const id = str(g?.id);
      const proof = story(g?.proof);
      const hasProof = ok.has(proof.slug) && !!proof.story;
      let strength = STRENGTHS.includes(str(g?.strength)) ? str(g?.strength) : (hasProof ? "partial" : "gap");
      if (!hasProof) strength = "gap";
      const provenAt = (provenBy[id] || []).filter(s => manifest[s]).map(s => ({ slug: s, company: manifest[s]?.company || s }));
      return { id, why: str(g?.why), proof: hasProof ? proof : null, strength, provenAt };
    })
    .filter(g => SIGNAL_LABEL[g.id] && !seen.has(g.id) && seen.add(g.id))
    .slice(0, 4);
  const options = arr(raw?.options)
    .map(o => ({
      title: str(o?.title),
      pitch: str(o?.pitch),
      lead: story(o?.lead),
      support: arr(o?.support).map(story).filter(s => ok.has(s.slug) && s.story).slice(0, 3),
      emphasise: str(o?.emphasise),
      downplay: str(o?.downplay),
      covers: arr(o?.covers).filter(v => Number.isInteger(v) && v >= 0 && v < mustHaves.length),
      tradeoff: str(o?.tradeoff),
    }))
    .filter(o => o.title && ok.has(o.lead.slug) && o.lead.story)
    .slice(0, 4);
  if (!options.length) throw new Error("no usable positioning options came back");
  return {
    company: { what: str(raw?.company?.what), source: str(raw?.company?.source) || "jd" },
    ask: {
      summary: str(ask.summary), mandateQuote: str(ask.mandateQuote),
      domain: str(ask.domain), userType: str(ask.userType), stage: str(ask.stage), mustHaves, signals,
    },
    options,
    selected: null,          // the user's choice; null = none yet / custom only
    slugs,
    generatedAt: new Date().toISOString(),
  };
}

// Kick off a brief for a finished scrape job; the wizard reads `job.brief`
// via GET /api/jobs/:id. Never throws.
export function attachBriefToJob(jobId, posting) {
  const j = Jobs.getJob(jobId);
  if (!j) return;
  const startedAt = Date.now();   // lets the UI show elapsed time after a refresh
  j.brief = { state: "running", startedAt };
  buildBrief({ posting })
    .then(brief => { j.brief = { state: "done", brief, startedAt }; })
    .catch(err => { j.brief = { state: "failed", error: err?.message || String(err), startedAt }; });
}

// Build a candidate's positioning options in the background and save them on
// the candidate file. If the candidate was drafted or dismissed meanwhile, the
// result is dropped. Never throws.
export async function attachBriefToCandidate(candidateId, posting) {
  const startedAt = Date.now();
  const save = async (brief) => {
    const c = await readCandidate(candidateId).catch(() => null);
    if (c) await writeCandidate({ ...c, brief });
  };
  await save({ state: "running", startedAt });
  buildBrief({ posting })
    .then(brief => save({ state: "done", brief, startedAt }))
    .catch(err => save({ state: "failed", error: err?.message || String(err), startedAt }))
    .catch(() => {});
}

// The brief + the user's choice, as a prompt block for the CV / CL / section
// regenerators. `slugs` (contextMask.experience) drops stories from employers
// the user excluded after the brief was built.
export function pushBriefBlock(lines, brief, { slugs, notes } = {}) {
  const n = (notes || "").trim().slice(0, 2000);
  if (!brief) {
    if (n) lines.push("## Positioning chosen by the user", `User's own instructions: ${n}`, "");
    return;
  }
  const allowed = slugs?.length ? new Set(slugs) : null;
  const keep = (s) => !allowed || allowed.has(s.slug);
  const opts = selectedOptions(brief);

  lines.push("## Positioning brief (the user chose this positioning for this application: follow it)");
  if (brief.company?.what) lines.push(`What the company does: ${brief.company.what}`);
  if (brief.ask?.summary) lines.push(`What the role asks for: ${brief.ask.summary}`);
  if (brief.ask?.mandateQuote) lines.push(`JD says: "${brief.ask.mandateQuote}"`);
  lines.push(`Domain: ${brief.ask?.domain || "?"} · Users: ${brief.ask?.userType || "?"} · Stage: ${brief.ask?.stage || "?"}`);
  if (brief.ask?.mustHaves?.length) {
    lines.push("Must-haves, ranked:");
    brief.ask.mustHaves.forEach((m, i) => lines.push(`${i + 1}. ${m.need}${m.jdQuote ? ` (JD: "${m.jdQuote}")` : ""}`));
  }
  if (brief.ask?.signals?.length) {
    lines.push("Signals this reader screens for, ranked (ids from the signal list; strength = how well the corpus proves it):");
    brief.ask.signals.forEach((g, i) => {
      const proof = g.proof && keep(g.proof) ? `best proof: [${g.proof.slug}] ${g.proof.story}: ${g.proof.proof}` : "no proof in the selected experience: leave it out, never imply it";
      const strength = g.proof && keep(g.proof) ? g.strength : "gap";
      lines.push(`${i + 1}. ${g.id} (${strength})${g.why ? `: ${g.why}` : ""} | ${proof}`);
    });
  }
  if (opts.length > 1) {
    lines.push(`CHOSEN POSITIONING: the user picked ${opts.length} angles to COMBINE into one CV. Build a single, coherent positioning that draws on all of them: open with the angle strongest for this reader, then weave the other angles' lead and supporting stories through the rest of the CV. Keep one consistent story and never contradict an angle. If the angles disagree on what to emphasise versus downplay, prefer to include (emphasise wins).`);
    opts.forEach((o, i) => {
      lines.push(`Angle ${i + 1} — "${o.title}": ${o.pitch}`);
      if (keep(o.lead)) lines.push(`  lead: [${o.lead.slug}] ${o.lead.story}: ${o.lead.proof}`);
      o.support.filter(keep).forEach(s => lines.push(`  support: [${s.slug}] ${s.story}: ${s.proof}`));
      if (o.emphasise) lines.push(`  emphasise: ${o.emphasise}`);
      if (o.downplay) lines.push(`  downplay: ${o.downplay}`);
    });
  } else if (opts.length === 1) {
    const opt = opts[0];
    lines.push(`CHOSEN POSITIONING: "${opt.title}": ${opt.pitch}`);
    if (keep(opt.lead)) lines.push(`LEAD STORY: [${opt.lead.slug}] ${opt.lead.story}: ${opt.lead.proof}`);
    const support = opt.support.filter(keep);
    if (support.length) {
      lines.push("Supporting stories:");
      support.forEach(s => lines.push(`- [${s.slug}] ${s.story}: ${s.proof}`));
    }
    if (opt.emphasise) lines.push(`Emphasise: ${opt.emphasise}`);
    if (opt.downplay) lines.push(`Downplay: ${opt.downplay}`);
  } else {
    lines.push("CHOSEN POSITIONING: the user picked none of the generated options; follow their own instructions below and choose the lead story that fits them.");
  }
  if (n) lines.push(`User's own instructions (override everything above where they conflict): ${n}`);
  lines.push("");
}
