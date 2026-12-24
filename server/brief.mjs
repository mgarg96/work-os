import { pushRoleTypeBlock, resolveRoleType } from "./role-type.mjs";
// Step 1, "Read + Fit" (three-step pipeline, 19 Dec 2026).
//
// buildBrief (prompts/job-read.md) reads one posting against the candidate's
// experience and returns the "job read": what the company does, what the role
// asks for, the signals this reader screens for, a requirement-by-requirement
// match, the ATS keywords, the fit score and 2-3 questions for the candidate.
// It no longer proposes positioning options: the pitch is decided by the CV
// writer (step 2, prompts/generate-cv.md), which saves it back onto the brief
// as `brief.chosen` so the screen review, section rewrites and the cover
// letter all follow the same pitch.
//
// buildLookup (prompts/company-lookup.md) is the web lookup: what the company
// does today, its direction, how the role fits and anything worth knowing
// before applying. It is shown to the candidate only and is never sent to the
// CV writer.
//
// Lifecycle: both are built in the background as soon as a scrape finishes and
// saved on the candidate file (`brief`, `lookup`). The Review & draft screen
// shows them; the brief travels to drafting as `contextMask.brief`.
// Older briefs carry `options` + `selected` (the candidate picked an angle by
// hand): those still work everywhere below.
import path from "node:path";
import { fileURLToPath } from "node:url";

import { claudeOneShot } from "./claude.mjs";
import * as Jobs from "./jobs.mjs";
import { readExperienceManifest, readExperienceFile, readCandidate, writeCandidate, readProfile, listCandidates } from "./store.mjs";
import { normalizeFit } from "./fit.mjs";
import { readPlaybook, pushPlaybookBlock } from "./playbook.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIEF_PROMPT  = path.join(__dirname, "prompts", "job-read.md");
const LOOKUP_PROMPT = path.join(__dirname, "prompts", "company-lookup.md");
const QUESTIONS_PROMPT = path.join(__dirname, "prompts", "refresh-questions.md");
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
const MATCH_STATUS = ["met", "partial", "gap"];
const KEYWORD_KINDS = ["title", "skill", "tool", "method", "domain"];
const SCOPES = ["job", "always", "fact"];

// "brief" is the current flow; "auto" / absent are legacy apps, which get a
// brief built at generation time. The manual modes (enterprise, technical, …)
// are legacy too and keep their old lead-employer directive.
export const usesBrief = (mask) => !mask?.positioning || mask.positioning === "auto" || mask.positioning === "brief";

// Legacy: `brief.selected` may be one index or an array of indices into
// `brief.options` (the candidate picked angles by hand before 19 Dec 2026).
export function selectedOptions(brief) {
  if (!brief) return [];
  const sel = brief.selected;
  const idx = sel === null || sel === undefined ? [] : Array.isArray(sel) ? sel : [sel];
  return idx.map(i => brief.options?.[i]).filter(Boolean);
}
export function selectedOption(brief) {
  return selectedOptions(brief)[0] || null;
}
// The questions the candidate answers before a draft (question-rules.md):
// three, each with detailed suggested answers. If the model came back short,
// pad with the two that are worth asking on any job.
function normalizeQuestions(rawQuestions) {
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const questions = (Array.isArray(rawQuestions) ? rawQuestions : [])
    .map(q => ({
      question: str(q?.question), why: str(q?.why),
      options: (Array.isArray(q?.options) ? q.options : []).map(str).filter(Boolean).slice(0, 4),
      scopeHint: SCOPES.includes(str(q?.scopeHint)) ? str(q.scopeHint) : "fact",
    }))
    .filter(q => q.question)
    .slice(0, 3);
  const fallback = [
    { question: "Is there anything this posting asks for that you have done and that is not in your experience files yet?", why: "A real story can turn a gap or a missing keyword into evidence, here and on every later CV.", options: [], scopeHint: "fact" },
    { question: "What is the one thing this reader should remember about you after reading the CV?", why: "It becomes the claim the Summary opens with.", options: [], scopeHint: "job" },
  ];
  for (const f of fallback) { if (questions.length >= 2) break; if (!questions.some(q => q.question === f.question)) questions.push(f); }
  questions.forEach((q, i) => { q.id = `q${i + 1}`; });
  return questions;
}

// The saved questions are out of date when the candidate has added to the
// playbook (an answer kept as a rule or a fact) since they were written.
export function questionsStale(brief, playbook) {
  const stamp = brief?.questionsAt || brief?.generatedAt || "";
  if (!stamp) return false;
  const latest = [...(playbook?.rules || []), ...(playbook?.facts || [])]
    .filter(e => e.source !== "seed").map(e => e.at || "").sort().pop() || "";
  return latest > stamp;
}

// New questions for a job that was read earlier, without reading it again:
// one small call (refresh-questions.md) that gets the saved job read, the
// profile's roles and the playbook as it is now. The fit score, match,
// keywords and lookup are left exactly as they are.
export async function refreshQuestions(candidateId) {
  const c = await readCandidate(candidateId);
  if (!c) throw new Error("no such candidate");
  const b = c.brief?.state === "done" ? c.brief.brief : null;
  if (!b || !briefIsCurrent(b)) throw new Error("this job has not been read yet");
  const p = c.posting || {};
  const profile = await readProfile().catch(() => null);
  const lines = [
    "Job posting JSON:", "```json",
    JSON.stringify({ title: p.title, company: p.company, roleType: p.roleType, requirements: p.requirements, description: String(p.description || "").slice(0, 7000) }, null, 2),
    "```", "",
    "Saved job read:", "```json",
    JSON.stringify({
      ask: { summary: b.ask?.summary, newBet: b.ask?.newBet, mustHaves: (b.ask?.mustHaves || []).map(m => m.need),
             signals: (b.ask?.signals || []).map(g => ({ id: g.id, strength: g.strength, why: g.why, proof: g.proof ? `${g.proof.story} (${g.proof.company || g.proof.slug})` : null })) },
      match: b.match, keywords: (b.keywords || []).map(k => ({ term: k.term, claimable: k.claimable })),
      fit: b.fit ? { verdict: b.fit.verdict, summary: b.fit.summary } : null,
    }, null, 2),
    "```", "",
    "Candidate roles (from their profile):", "```json",
    JSON.stringify((profile?.experience || []).map(e => ({ role: e.role, org: e.org, from: e.from, to: e.to, summary: e.summary, bullets: e.bullets })), null, 2),
    "```", "",
  ];
  pushPlaybookBlock(lines, await readPlaybook().catch(() => null));
  lines.push("Questions already asked for this job:", ...(b.questions || []).map(q => `- ${q.question}`), "",
    "Write the 3 new questions. Wrap the JSON between the sentinels.");
  const raw = await claudeOneShot({ systemPromptFile: QUESTIONS_PROMPT, userMessage: lines.join("\n"), expectJson: true });
  const questions = normalizeQuestions(raw?.questions);
  if (!(Array.isArray(raw?.questions) && raw.questions.length)) throw new Error("no questions came back");
  const brief = { ...b, questions, questionsAt: new Date().toISOString() };
  await patchCandidate(candidateId, { brief: { ...c.brief, brief } });
  return brief;
}

// A brief the Review & draft screen can use as it is: read, scored, and
// carrying the questions the candidate must answer before drafting.
export const briefIsCurrent = (b) => !!(b?.ask?.signals?.length > 0 && b?.fit && b?.questions?.length > 0);

// `slugs`: employers the read may draw from (contextMask.experience); all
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
  // For the fit score: who the candidate is beyond the corpus. Traits are
  // left out: they are for writing, not for scoring.
  const profile = await readProfile().catch(() => null);
  if (profile) {
    const { traits, ...rest } = profile;
    lines.push("Candidate profile JSON (for the fit score):", "```json", JSON.stringify(rest, null, 2), "```", "");
  }
  pushPlaybookBlock(lines, await readPlaybook().catch(() => null));
  lines.push("Produce the job read per the schema: company, ask, match, keywords, fit and questions. Wrap the JSON between the sentinels.");

  const raw = await claudeOneShot({ systemPromptFile: BRIEF_PROMPT, userMessage: lines.join("\n"), expectJson: true, timeoutMs: Number(process.env.CLAUDE_READ_TIMEOUT_MS || 300_000) });
  // `fit` rides on the brief (candidate card, then app.fit at drafting). Null
  // if the model left it out: drafting then scores it with evaluate-fit.md.
  const fit = raw?.fit?.dimensions ? normalizeFit(raw.fit) : null;
  const provenBy = provenSignalsBySlug(profile, all);
  return { ...normalizeBrief(raw, use, all, provenBy, fit), fit, roleType: resolveRoleType(posting) };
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

const str = (v) => (typeof v === "string" ? v.trim() : "");
const arr = (v) => (Array.isArray(v) ? v : []);

function normalizeBrief(raw, slugs, manifest, provenBy = {}, fit = null) {
  const ok = new Set(slugs);
  const ask = raw?.ask || {};
  const mustHaves = arr(ask.mustHaves).slice(0, 3)
    .map(m => ({ need: str(m?.need), jdQuote: str(m?.jdQuote) }))
    .filter(m => m.need);
  const story = (s) => ({ slug: str(s?.slug), company: manifest[str(s?.slug)]?.company || "", story: str(s?.story), proof: str(s?.proof) });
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
  if (!str(ask.summary) && !signals.length) throw new Error("the job read came back empty");

  const match = arr(raw?.match)
    .map(m => {
      const slug = ok.has(str(m?.slug)) ? str(m.slug) : "";
      return {
        requirement: str(m?.requirement), evidence: str(m?.evidence), slug,
        company: slug ? (manifest[slug]?.company || "") : "",
        status: MATCH_STATUS.includes(str(m?.status)) ? str(m.status) : "gap",
      };
    })
    .filter(m => m.requirement)
    .slice(0, 8);

  const kwSeen = new Set();
  const keywords = arr(raw?.keywords)
    .map(k => ({
      term: str(k?.term).slice(0, 80),
      kind: KEYWORD_KINDS.includes(str(k?.kind)) ? str(k.kind) : "skill",
      claimable: k?.claimable === true,
      evidence: str(k?.evidence),
    }))
    .filter(k => k.term && !kwSeen.has(k.term.toLowerCase()) && kwSeen.add(k.term.toLowerCase()))
    .slice(0, 20);

  const questions = normalizeQuestions(raw?.questions);

  return {
    company: { what: str(raw?.company?.what), source: str(raw?.company?.source) || "jd" },
    ask: {
      summary: str(ask.summary), newBet: str(ask.newBet), mandateQuote: str(ask.mandateQuote),
      domain: str(ask.domain), userType: str(ask.userType), stage: str(ask.stage), mustHaves, signals,
    },
    match, keywords, questions,
    selected: null,          // legacy field (hand-picked option); always null now
    chosen: null,            // the pitch the CV writer decides (set at drafting)
    slugs,
    generatedAt: new Date().toISOString(),
  };
}

// ---- Web lookup (shown to the candidate only) ----------------------------
// Gets the company name, site, title and JD: nothing about the candidate, so
// a page that tries to steer the model has nothing personal to reach.
export async function buildLookup({ posting }) {
  if (!str(posting?.company)) throw new Error("no company name to look up");
  const lines = [
    `Company: ${posting.company}`,
    posting.companyWebsite ? `Website: ${posting.companyWebsite}` : "",
    posting.companyMeta ? `Known about it (from the posting): ${posting.companyMeta}` : "",
    posting.location ? `Job location: ${posting.location}` : "",
    `Job title: ${posting.title || ""}`,
    `Today's date: ${new Date().toISOString().slice(0, 10)}`,
    "",
    "Job description:",
    String(posting.description || "").slice(0, 8_000),
    "",
    "Look the company up and report per the schema. Wrap the JSON between the sentinels.",
  ].filter(l => l !== "");
  const raw = await claudeOneShot({
    systemPromptFile: LOOKUP_PROMPT, userMessage: lines.join("\n"), expectJson: true,
    tools: "WebSearch", timeoutMs: Number(process.env.CLAUDE_LOOKUP_TIMEOUT_MS || 300_000),
  });
  const url = (v) => (/^https?:\/\//i.test(str(v)) ? str(v) : "");
  const item = (n) => ({ headline: str(n?.headline), detail: str(n?.detail), date: str(n?.date), url: url(n?.url) });
  return {
    what: str(raw?.what), direction: str(raw?.direction), roleFit: str(raw?.roleFit),
    watch: arr(raw?.watch).map(item).filter(n => n.headline).slice(0, 8),
    good:  arr(raw?.good).map(item).filter(n => n.headline).slice(0, 4),
    sources: arr(raw?.sources).map(s => ({ title: str(s?.title), url: url(s?.url) })).filter(s => s.url).slice(0, 12),
    confidence: ["high", "medium", "low"].includes(str(raw?.confidence)) ? str(raw.confidence) : "low",
    note: str(raw?.note),
    checkedAt: new Date().toISOString(),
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

// The job read and the web lookup finish at different times and both save
// onto the same candidate file: run the saves one after another per candidate
// so neither overwrites the other.
const saveChains = new Map();
export function patchCandidate(candidateId, patch) {
  const prev = saveChains.get(candidateId) || Promise.resolve();
  const run = prev.then(async () => {
    const c = await readCandidate(candidateId).catch(() => null);
    if (c) await writeCandidate({ ...c, ...patch });   // drafted or dismissed meanwhile: dropped
  });
  saveChains.set(candidateId, run.catch(() => {}));
  return run;
}

// Build a candidate's job read in the background and save it on the candidate
// file. Never throws.
// Eager Read + Fit is QUEUED, not fired all at once. A burst of scrapes used to
// spawn one `claude -p` per candidate, trip the usage limit, and leave the
// briefs permanently "failed" (silent gaps in the list). Cap the concurrency
// and retry transient failures so the candidate list scores itself reliably.
const BRIEF_CONCURRENCY = Math.max(1, Number(process.env.BRIEF_CONCURRENCY || 2));
const BRIEF_RETRIES     = Math.max(1, Number(process.env.BRIEF_RETRIES || 3));
let briefActive = 0; const briefWaiting = [];
function briefSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = () => { briefActive++; Promise.resolve().then(fn).then(resolve, reject)
      .finally(() => { briefActive--; const next = briefWaiting.shift(); if (next) next(); }); };
    if (briefActive < BRIEF_CONCURRENCY) run(); else briefWaiting.push(run);
  });
}
async function buildBriefRetry(posting) {
  let err;
  for (let i = 0; i < BRIEF_RETRIES; i++) {
    try { return await buildBrief({ posting }); }
    catch (e) { err = e; if (i < BRIEF_RETRIES - 1) await new Promise(r => setTimeout(r, 8000 * (i + 1))); }
  }
  throw err;
}

// Fire-and-forget from the caller's view: sets "running" now (card shows
// "scoring…"), then builds through the bounded, retrying queue.
export async function attachBriefToCandidate(candidateId, posting) {
  const startedAt = Date.now();
  await patchCandidate(candidateId, { brief: { state: "running", startedAt } });
  briefSlot(() => buildBriefRetry(posting))
    .then(brief => patchCandidate(candidateId, { brief: { state: "done", brief, startedAt } }))
    .catch(err => patchCandidate(candidateId, { brief: { state: "failed", error: err?.message || String(err), startedAt } }))
    .catch(() => {});
}

// Boot self-heal: re-queue candidates whose eager Read + Fit never completed —
// "failed", or "running" orphaned by a crash/restart. Runs through the same
// bounded queue so it can't stampede. `CANDIDATE_SELFHEAL=off` disables it.
export async function rescoreStaleCandidates() {
  if (String(process.env.CANDIDATE_SELFHEAL || "").toLowerCase() === "off") return 0;
  const cands = await listCandidates().catch(() => []);
  const now = Date.now();
  const stuck = cands.filter(c => {
    const b = c?.brief; if (!b || !c.posting) return false;
    if (b.state === "failed") return true;
    if (b.state === "running" && now - (b.startedAt || 0) > 10 * 60 * 1000) return true;
    return false;
  });
  for (const c of stuck) attachBriefToCandidate(c.id, c.posting).catch(() => {});
  return stuck.length;
}
export async function attachLookupToCandidate(candidateId, posting) {
  const startedAt = Date.now();
  await patchCandidate(candidateId, { lookup: { state: "running", startedAt } });
  buildLookup({ posting })
    .then(data => patchCandidate(candidateId, { lookup: { state: "done", data, startedAt } }))
    .catch(err => patchCandidate(candidateId, { lookup: { state: "failed", error: err?.message || String(err), startedAt } }))
    .catch(() => {});
}

// ---- Prompt blocks -------------------------------------------------------

function pushAskLines(lines, brief, keep) {
  if (brief.company?.what) lines.push(`What the company does: ${brief.company.what}`);
  if (brief.ask?.summary) lines.push(`What the role asks for: ${brief.ask.summary}`);
  if (brief.ask?.newBet) lines.push(`What this role is meant to change: ${brief.ask.newBet}`);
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
}

export function pushKeywordLines(lines, brief) {
  const kw = brief?.keywords || [];
  if (!kw.length) return;
  const yes = kw.filter(k => k.claimable), no = kw.filter(k => !k.claimable);
  lines.push("ATS keywords (exact JD spelling):");
  if (yes.length) lines.push("Claimable (each must appear at least once):", ...yes.map(k => `- ${k.term} [${k.kind}]${k.evidence ? `: ${k.evidence}` : ""}`));
  if (no.length) lines.push("Not claimable (must not appear):", ...no.map(k => `- ${k.term} [${k.kind}]${k.evidence ? `: ${k.evidence}` : ""}`));
}

// Step 2's view of step 1: everything the writer needs to decide the pitch.
// Deliberately no positioning in it (the writer decides that) and nothing
// from the web lookup (the CV is argued from the posting alone).
export function pushJobReadBlock(lines, brief, { slugs } = {}) {
  lines.push("## Job read (what step 1 learned about this job, from the posting and the candidate's material)");
  if (!brief) {
    lines.push("(not available: read the posting yourself for the mandate, the must-haves, the signals and the keywords)", "");
    return;
  }
  const allowed = slugs?.length ? new Set(slugs) : null;
  const keep = (s) => !allowed || allowed.has(s.slug);
  pushAskLines(lines, brief, keep);
  if (brief.match?.length) {
    lines.push("Requirement match:");
    brief.match.forEach(m => lines.push(`- ${m.requirement}: ${m.slug && !keep(m) ? "gap" : m.status}${m.evidence ? ` | ${m.slug ? `[${m.slug}] ` : ""}${m.evidence}` : ""}`));
  }
  pushKeywordLines(lines, brief);
  lines.push("");
}

// The job read + the pitch decided for this application, as a prompt block
// for the screen review, the section regenerators and the cover letter.
// `slugs` (contextMask.experience) drops stories from employers excluded
// after the brief was built.
export function pushBriefBlock(lines, brief, { slugs, notes } = {}) {
  const n = (notes || "").trim().slice(0, 2000);
  if (!brief) {
    if (n) lines.push("## Positioning chosen by the user", `User's own instructions: ${n}`, "");
    return;
  }
  const allowed = slugs?.length ? new Set(slugs) : null;
  const keep = (s) => !allowed || allowed.has(s.slug);
  const opts = selectedOptions(brief);
  const chosen = brief.chosen?.pitch ? brief.chosen : null;

  lines.push("## Positioning brief (the positioning decided for this application: follow it)");
  pushAskLines(lines, brief, keep);
  if (chosen) {
    lines.push(`CHOSEN POSITIONING: ${chosen.pitch}`);
    if (chosen.identity) lines.push(`Identity used in the Summary: ${chosen.identity}`);
    if (chosen.lead?.story && keep(chosen.lead)) lines.push(`LEAD STORY: [${chosen.lead.slug}] ${chosen.lead.story}: ${chosen.lead.proof}`);
    const support = (chosen.support || []).filter(s => s?.story && keep(s));
    if (support.length) {
      lines.push("Supporting stories:");
      support.forEach(s => lines.push(`- [${s.slug}] ${s.story}: ${s.proof}`));
    }
    if (chosen.emphasise) lines.push(`Emphasise: ${chosen.emphasise}`);
    if (chosen.downplay) lines.push(`Downplay: ${chosen.downplay}`);
  } else if (opts.length > 1) {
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
    lines.push("CHOSEN POSITIONING: none recorded; follow the candidate's own instructions below and choose the lead story that fits them.");
  }
  if (n) lines.push(`User's own instructions (override everything above where they conflict): ${n}`);
  lines.push("");
}
