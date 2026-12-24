// CV + cover-letter tailorer. Runs the two LLM calls sequentially and
// returns a complete ADD_APP payload that the frontend reducer can dispatch.
import path from "node:path";
import { fileURLToPath } from "node:url";

import { claudeOneShot } from "./claude.mjs";
import { newAppId, newCvDocId, newClDocId } from "./ids.mjs";
import * as Jobs from "./jobs.mjs";
import {
  writeApp, readApp, writeDoc, readDoc, writePosting, appendLog,
  readExperienceManifest, listExperienceFiles, readExperienceFile, readPreInc42,
} from "./store.mjs";
import { newLogId } from "./ids.mjs";
import { stripMarkers } from "./render.mjs";
import { evaluateFit } from "./fit.mjs";
import { resolveRoleType, withRoleType, pushRoleTypeBlock, ROLE_TYPE_LABEL } from "./role-type.mjs";
import { withTrace } from "./trace.mjs";
import { buildBrief, selectedOption, pushBriefBlock, pushJobReadBlock, pushKeywordLines, usesBrief } from "./brief.mjs";
import { readPlaybook, pushPlaybookBlock, pushAnswersBlock } from "./playbook.mjs";
import { refineAbout } from "./gemini.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CV_PROMPT            = path.join(__dirname, "prompts", "generate-cv.md");
const CL_PROMPT            = path.join(__dirname, "prompts", "generate-cl.md");
const EMAIL_PROMPT         = path.join(__dirname, "prompts", "generate-email.md");
const LINKEDIN_PROMPT      = path.join(__dirname, "prompts", "generate-linkedin-message.md");
const REGEN_SECTION_PROMPT = path.join(__dirname, "prompts", "regenerate-cv-section.md");
const REFERRAL_QUESTION_PROMPT = path.join(__dirname, "prompts", "generate-referral-question.md");
const REVIEW_PROMPT        = path.join(__dirname, "prompts", "review-cv.md");

// Stage → progress, mirrored from jobs.mjs so the on-disk genStatus and the
// in-memory job report the same fraction.
const STAGE_PROGRESS = {
  "queued":         0.05,
  "positioning":    0.25,
  "drafting-cl":    0.55,
  "drafting-cv":    0.80,
  "assembling-cv":  0.82,
  "reviewing-cv":   0.88,
  "refining-about": 0.91,
  "evaluating-fit": 0.93,
  "complete":       1.00,
  "failed":         1.00,
};

// Advance the durable generation status on the application record so a browser
// refresh or server restart can still see the run. Re-reads the file each time
// (cheap, ~4 transitions/job) rather than threading a mutable object through.
async function updateGenStatus(appId, patch) {
  const app = await readApp(appId);
  if (!app) return;
  app.genStatus = { ...(app.genStatus || {}), ...patch };
  app.updatedAt = new Date().toISOString();
  await writeApp(app);
}
async function markGenFailed(appId, err) {
  const error = (err && err.message) || String(err);
  await updateGenStatus(appId, {
    state: "failed", stage: "failed", progress: 1,
    error,
  });
  const app = await readApp(appId).catch(() => null);
  await appendLog({
    id: newLogId(), at: new Date().toISOString(), kind: "error", appId,
    title: `Draft failed — ${app?.company || appId}`,
    detail: `${app?.role ? app.role + " · " : ""}${error.slice(0, 300)}`,
    restorable: false,
  }).catch(() => {});
}

/**
 * Public entry. Persists a placeholder application + empty docs to disk up
 * front (so the run is durable and visible in the progress tray before the
 * first LLM token), then kicks off the heavy pipeline fire-and-forget.
 *
 * Pass `appId` to re-run a previously-failed application in place (retry); it
 * reuses the same app/doc ids and overwrites the placeholder.
 *
 * NOTE: concurrency is intentionally UNBOUNDED — every call spawns its own
 * `claude -p` chain immediately (see claude.mjs). Each job owns its own appId
 * file, so parallel runs never race on disk. If machine thrash ever shows up,
 * a cap could be added right here.
 *
 * Returns `{ jobId, appId, app }` where `app` is the persisted placeholder.
 */
export async function startGenerateJob({ posting, profile, contextMask, fetchSource = "playwright", appId: existingAppId = null, appExtras = {} }) {
  const jobId = Jobs.createJob();
  const appId = existingAppId || newAppId();
  const cvId  = newCvDocId(appId);
  const clId  = newClDocId(appId);
  const now   = new Date().toISOString();

  // When targeting an existing app — retry-failed-generation, or a
  // user-initiated regenerate with changed positioning — read it first so
  // fields this pipeline never produces (recruiter contact, the email/
  // LinkedIn-message drafts, stage, submittedAt) survive this placeholder
  // write. Without this, a regenerate that fails before `runGenerate`
  // finishes would permanently lose that data — the placeholder below would
  // be the only thing left on disk.
  const existingApp = existingAppId ? await readApp(existingAppId) : null;
  // The app's role type (if the user set one) wins over the posting's; every
  // prompt downstream reads it off the posting.
  posting = withRoleType(posting, existingApp);
  const inputs = { posting, contextMask: contextMask || {}, fetchSource };

  const placeholderApp = {
    ...(existingApp || {}),
    ...(appExtras || {}),      // e.g. companyLookup carried over from the candidate
    id:       appId,
    role:     posting.title,
    company:  posting.company,
    location: posting.location,
    salary:   posting.salary,
    type:     posting.type,
    url:      posting.url,
    source:   posting.source,
    stage:    existingApp?.stage || "drafting",
    // Known before drafting: the brief's fit score, or (regenerate) the app's own.
    fit:      contextMask?.brief?.fit?.global ?? existingApp?.fit ?? null,
    fitBreakdown: contextMask?.brief?.fit ?? existingApp?.fitBreakdown ?? null,
    createdAt: existingApp?.createdAt || now,
    updatedAt: now,
    submittedAt: existingApp?.submittedAt ?? null,
    jobDescription: posting.description,
    requirements: posting.requirements,
    // Structured company + job-location metadata for the board filter rail.
    // Prefer any existing manual override, else fall back to the (re-)scraped posting.
    companyStage:     existingApp?.companyStage     || posting.companyStage     || "",
    companyHeadcount: (typeof existingApp?.companyHeadcount === "number") ? existingApp.companyHeadcount : ((typeof posting.companyHeadcount === "number") ? posting.companyHeadcount : null),
    companyHQ:        existingApp?.companyHQ        || posting.companyHQ        || "",
    companyFounded:   (typeof existingApp?.companyFounded === "number") ? existingApp.companyFounded : ((typeof posting.companyFounded === "number") ? posting.companyFounded : null),
    companyFunding:   existingApp?.companyFunding   || posting.companyFunding   || "",
    companyIndustry:  existingApp?.companyIndustry  || posting.companyIndustry  || "",
    companyWebsite:   existingApp?.companyWebsite   || posting.companyWebsite   || "",
    companyMeta:      existingApp?.companyMeta      || posting.companyMeta      || "",
    remoteOk:         (typeof existingApp?.remoteOk === "boolean") ? existingApp.remoteOk : !!posting.remoteOk,
    jobCountry:       existingApp?.jobCountry       || posting.jobCountry       || "",
    roleType:         resolveRoleType(posting, existingApp),
    cv:           { docId: cvId },
    coverLetter:  { docId: clId },
    approvals:    { cv: null, cl: null },
    contextMask:  contextMask || null,
    genStatus: {
      state: "queued", stage: "queued", progress: STAGE_PROGRESS["queued"],
      jobId, error: null, startedAt: now, inputs,
    },
  };
  // Empty docs so the app.cv.docId / coverLetter.docId references resolve from
  // the moment the placeholder exists; overwritten with real content on finish.
  const emptyCv = { id: cvId, type: "cv",           appId, title: `CV — ${posting.company}`,            sections: [], versions: [], approvedAt: null };
  const emptyCl = { id: clId, type: "cover-letter", appId, title: `Cover letter — ${posting.company}`, addressee: "", subject: "", body: "", versions: [], approvedAt: null };

  // A regenerate must not blank a cover letter the user already has: the
  // drafting run no longer writes one (see runGenerate).
  const priorCl = existingApp ? await readDoc(clId).catch(() => null) : null;
  const keepCl = !!(priorCl && (priorCl.body || "").trim());
  await Promise.all([
    writeApp(placeholderApp),
    writeDoc(emptyCv),
    keepCl ? Promise.resolve() : writeDoc(emptyCl),
    writePosting(appId, { ...posting, source_kind: fetchSource, savedAt: now }),
  ]);

  // isRegenerate is true for both retry-failed-generation and a user-
  // initiated regenerate — anything targeting an app that already existed on
  // disk before this call, as opposed to a brand-new application.
  withTrace({ scope: appId, run: jobId, runLabel: existingApp ? "Regenerate application" : "Draft application" },
    () => runGenerate(jobId, { appId, cvId, clId, posting, profile, contextMask, fetchSource, createdAt: now, isRegenerate: !!existingApp }))
    .catch(async (err) => {
      Jobs.fail(jobId, err);
      await markGenFailed(appId, err).catch(() => {});
    });

  return { jobId, appId, app: placeholderApp };
}

async function runGenerate(jobId, { appId, cvId, clId, posting, profile, contextMask, fetchSource, createdAt, isRegenerate = false }) {
  const now = createdAt || new Date().toISOString();

  // Advance both the in-memory job (for /api/jobs/:id + smoke) and the durable
  // on-disk genStatus (for the tray, refresh, and restart reconciliation).
  const advance = async (stage) => {
    Jobs.setStage(jobId, stage);
    await updateGenStatus(appId, { state: "running", stage, progress: STAGE_PROGRESS[stage] ?? null });
  };

  // Filter the profile by contextMask before passing to the LLM (so the
  // model can't reach for items the user explicitly unchecked).
  const filtered = applyMask(profile, contextMask);

  // Load per-employer experience corpus + the career narrative.
  const corpus = await loadCorpus(contextMask);

  // ---- JOB READ (step 1) ----
  // Normally built right after the scrape and sent here on contextMask.brief.
  // It is only built now when missing (an older application being
  // regenerated). A failure isn't fatal: the CV prompt reads the JD itself.
  if (usesBrief(contextMask) && !contextMask?.brief) {
    await advance("positioning");
    try {
      const sel = contextMask?.experience || [];
      const brief = await buildBrief({ posting, slugs: sel.length ? sel : undefined });
      contextMask = { ...(contextMask || {}), positioning: "brief", brief: { ...brief, selected: null } };
    } catch { /* no brief */ }
  }
  // A keyword the job read marked "not claimable" becomes claimable when the
  // candidate has since stated it as a fact (a "fact" answer for this job, or
  // a playbook fact). Without this the keyword check kept calling such terms
  // unbacked after the candidate had confirmed them.
  if (contextMask?.brief?.keywords?.length) {
    const pb = await readPlaybook().catch(() => null);
    const facts = [
      ...(pb?.facts || []).map(f => f.text),
      ...(Array.isArray(contextMask.answers) ? contextMask.answers : []).filter(a => a?.scope === "fact").map(a => String(a?.answer || "")),
    ].join("\n");
    const keywords = contextMask.brief.keywords.map(k => (!k.claimable && termIn(k.term, facts))
      ? { ...k, claimable: true, evidence: "stated by you as a fact" } : k);
    contextMask = { ...contextMask, brief: { ...contextMask.brief, keywords } };
  }
  const orderedCorpus = reorderCorpus(corpus, contextMask);
  const careerNarrative = (await readPreInc42()) || "";
  // The CV draft and its screen review read the same tiered corpus.
  const cvCorpus = tierCorpus(orderedCorpus, contextMask);

  // ---- FIT SCORE ----
  // Normally already known: the positioning brief scores fit when the
  // candidate is created (brief.mjs, Part 5 of job-read.md) and it
  // rides here on contextMask.brief.fit. A regenerate with no fresh brief keeps
  // the score the app has. Only when neither exists (own instructions before a
  // brief was built, legacy apps, a brief without a fit) is it scored now with
  // evaluate-fit.md, alongside the CV so it adds no waiting time.
  const existingApp = (await readApp(appId)) || {};
  const knownFit = contextMask?.brief?.fit?.dimensions ? contextMask.brief.fit
    : (existingApp.fitBreakdown?.dimensions ? existingApp.fitBreakdown : null);
  const fitPromise = knownFit ? null
    : evaluateFit({ posting, profile: filtered, corpus: corpusForFit(orderedCorpus, contextMask), careerNarrative })
        .catch(() => ({ global: 0, dimensions: {}, summary: "fit eval failed", verdict: "Weak" }));

  // ---- COVER LETTER: not written here ----
  // Since 18 Dec 2026 the letter is written only when asked for (editor →
  // Cover letter → Write cover letter, POST /api/docs/:id/regenerate). A new
  // application gets an empty letter doc so that button has something to fill;
  // a regenerate leaves an existing letter exactly as it is.
  const priorCl = await readDoc(clId).catch(() => null);
  const clDoc = (priorCl && (priorCl.body || "").trim()) ? priorCl : {
    id: clId,
    type: "cover-letter",
    appId,
    title: `Cover letter — ${posting.company}`,
    addressee: `${posting.company} Hiring`,
    subject: `${posting.title} — ${profile.personal?.fullName || ""}`,
    body: "",
    versions: [],
    approvedAt: null,
  };

  // ---- CV ----
  let cvBody;
  if (contextMask?.skipCvTailoring) {
    await advance("assembling-cv");
    cvBody = buildVerbatimCv(filtered, contextMask);
  } else {
    await advance("drafting-cv");
    cvBody = await callTailor(CV_PROMPT, posting, filtered, contextMask, "cv", { corpus: cvCorpus, careerNarrative });
  }
  // ---- THE PITCH (step 2 decides it, in the same call as the CV) ----
  // Saved on the brief as `chosen`, so the screen review, later section
  // rewrites and the cover letter all follow the same pitch, and on the app
  // as `cvPositioning` for the editor's "How this CV pitches you" card.
  const positioning = normalizePositioning(cvBody.positioning, cvCorpus);
  if (positioning && contextMask?.brief && usesBrief(contextMask)) {
    contextMask = { ...contextMask, brief: { ...contextMask.brief, chosen: positioning } };
  }
  const cvDoc = {
    id: cvId,
    type: "cv",
    appId,
    title: stripMarkers(cvBody.title || `CV — ${posting.company}`),
    sections: stripSectionMarkers(cvBody.sections || []),
    versions: [],
    approvedAt: null,
  };

  // ---- CV SCREEN REVIEW ----
  // A second call reads the draft the way the hiring side will (prompts/
  // review-cv.md), fact-checks it against the corpus and returns a corrected
  // CV. The code then decides whether to take the correction (reviewCv).
  // Never fatal: on any failure the first draft stands.
  let cvReview = null;
  if (!contextMask?.skipCvTailoring) {
    await advance("reviewing-cv");
    cvReview = await reviewCv({
      posting, profile: filtered, contextMask, corpus: cvCorpus, careerNarrative,
      draftSections: cvDoc.sections, audit: cvBody.audit,
    });
    if (cvReview.applied) cvDoc.sections = cvReview.sections;
    delete cvReview.sections;
  }

  // ---- ABOUT, REFINED BY GEMINI (default; the About only) ----
  // The About is what a recruiter reads and what a screening system weighs
  // first, so its positioning and wording get one more pass from Gemini
  // (gemini.mjs#refineAbout, prompts/refine-gemini.md): always the "tight,
  // high-impact" version. No other part is touched. Never fatal: if Gemini
  // fails or a check rejects its version, the reviewed draft stands.
  let aboutRefine = null;
  if (!contextMask?.skipCvTailoring) {
    await advance("refining-about");
    const about = await refineAbout({ app: { cvPositioning: positioning, contextMask }, posting, sections: cvDoc.sections });
    cvDoc.sections = stripSectionMarkers(about.sections);
    aboutRefine = about.record;
  }

  // ---- FIT SCORE (collect, if it had to be scored here) ----
  let fitResult = knownFit;
  if (!fitResult) { await advance("evaluating-fit"); fitResult = await fitPromise; }

  // ---- APPLICATION ----
  // Preserve any manual overrides the user wrote into the placeholder while it
  // was running — only fill company fields here when they are still empty.
  const existing = (await readApp(appId)) || {};
  const pickStr  = (cur, next) => (cur && cur.trim()) ? cur : (next || "");
  const pickNum  = (cur, next) => (typeof cur === "number") ? cur : ((typeof next === "number") ? next : null);
  const pickBool = (cur, next) => (typeof cur === "boolean") ? cur : !!next;

  // Spread `existing` as the base so fields this pipeline never touches —
  // recruiter contact, the email/LinkedIn-message drafts, pinned, closeReason,
  // interviewAt, and (for a regenerate-in-place call) stage/submittedAt —
  // survive a regenerate untouched. Only the fields this run actually
  // produces are overridden below.
  const app = {
    ...existing,
    id:       appId,
    role:     posting.title,
    company:  posting.company,
    location: posting.location,
    salary:   posting.salary,
    type:     posting.type,
    url:      posting.url,
    source:   posting.source,
    stage:    existing.stage || "drafting",
    fit:      fitResult.global,
    fitBreakdown: fitResult,
    createdAt: existing.createdAt || now,
    updatedAt: new Date().toISOString(),
    submittedAt: existing.submittedAt ?? null,
    jobDescription: posting.description,
    requirements: posting.requirements,
    // Carry the company metadata onto the final record — placeholder may have
    // had the user's manual edits, so prefer those over the (re-)extracted ones.
    companyStage:     pickStr(existing.companyStage,    posting.companyStage),
    companyHeadcount: pickNum(existing.companyHeadcount, posting.companyHeadcount),
    companyHQ:        pickStr(existing.companyHQ,       posting.companyHQ),
    companyFounded:   pickNum(existing.companyFounded,  posting.companyFounded),
    companyFunding:   pickStr(existing.companyFunding,  posting.companyFunding),
    companyIndustry:  pickStr(existing.companyIndustry, posting.companyIndustry),
    companyWebsite:   pickStr(existing.companyWebsite,  posting.companyWebsite),
    companyMeta:      pickStr(existing.companyMeta,     posting.companyMeta),
    remoteOk:         pickBool(existing.remoteOk,       posting.remoteOk),
    jobCountry:       pickStr(existing.jobCountry,      posting.jobCountry),
    roleType:         resolveRoleType(posting, existing),
    cv:           { docId: cvId },
    coverLetter:  { docId: clId },
    // New content invalidates any prior approval — same rule as a direct doc
    // edit (routes/docs.mjs PATCH clears doc.approvedAt). Re-approve to
    // regenerate the PDF.
    approvals:    { cv: null, cl: null },
    contextMask:  contextMask || null,
    // The pitch the writer decided (null for a verbatim CV; a regenerate that
    // returned none keeps the previous one).
    cvPositioning: contextMask?.skipCvTailoring ? null : (positioning || existing.cvPositioning || null),
    // How the CV was checked (Run History shows it); null for a verbatim CV.
    cvReview,
    // Whether Gemini's version of the About was used, and why not if not.
    aboutRefine,
    // Cleared on success → app drops out of the tray and shows on the board as
    // a normal Drafting card. (Stays {state:"failed", inputs} on failure.)
    genStatus:    null,
  };

  // Persist
  await Promise.all([
    writePosting(appId, { ...posting, source_kind: fetchSource, savedAt: now }),
    writeDoc(cvDoc),
    writeDoc(clDoc),
    writeApp(app),
  ]);

  // Logs (mirror what the prototype reducer used to spam locally so the feed
  // looks the same after a hydrate). A regenerate (retry-failed, or a
  // user-initiated re-run with changed positioning) logs differently from a
  // brand-new application — it didn't just get "created" or "scraped" again.
  // How it was written: role type + the positioning the user chose.
  const chosen = positioning?.pitch
    || (usesBrief(contextMask) ? (selectedOption(contextMask?.brief)?.title || (contextMask?.positioningNotes ? "own instructions" : "")) : contextMask?.positioning);
  const how = [ROLE_TYPE_LABEL[app.roleType] || "Product", chosen ? `pitch: ${String(chosen).slice(0, 180)}` : ""].filter(Boolean).join(" · ");
  if (isRegenerate) {
    await appendLog({ id: newLogId(), at: now, kind: "generate", appId, title: `Regenerated application — ${app.company}`, detail: `${app.role} · ${how}`, restorable: false });
  } else {
    await appendLog({ id: newLogId(), at: now, kind: "create",   appId, title: `Created application — ${app.company}`, detail: `${app.role} · ${app.location} · ${how}`, restorable: false });
    await appendLog({ id: newLogId(), at: now, kind: "scrape",   appId, title: `Scraped posting`,                       detail: `Extracted ${app.requirements?.length || 0} requirements.`, restorable: false });
  }
  await appendLog({ id: newLogId(), at: now, kind: "generate", appId, docId: cvId, title: `Tailored CV`,              detail: `${cvDoc.sections.length} sections.`, restorable: false });
  if (cvReview) {
    const r = cvReview;
    const detail = r.ok
      ? `Screen read: ${r.screen?.verdict || "?"}${r.after?.verdict ? ` → ${r.after.verdict}` : ""} · ${r.issues.length} issue${r.issues.length === 1 ? "" : "s"} · ${r.applied ? `fixes applied (${r.words.before} → ${r.words.after} words)` : `fixes not applied: ${r.reason}`}${r.numberCheck.final.length ? ` · ${r.numberCheck.final.length} number(s) to verify` : ""}`
      : `Review failed (${r.reason}); first draft kept.`;
    await appendLog({ id: newLogId(), at: now, kind: "generate", appId, docId: cvId, title: `Screen-reviewed CV`, detail: detail.slice(0, 300), restorable: false });
  }
  if (typeof app.fit === "number" && !knownFit) {
    await appendLog({ id: newLogId(), at: now, kind: "fit", appId, title: `Scored fit — ${app.company}`, detail: `${app.fit}/100${fitResult?.summary ? ` · ${String(fitResult.summary).slice(0, 200)}` : ""}`, restorable: false });
  }

  Jobs.complete(jobId, {
    addAppPayload: { app, cv: cvDoc, cl: clDoc, cvId, clId },
  });
}

async function callTailor(promptFile, posting, profile, contextMask, kind, extras = {}) {
  const { corpus = [], careerNarrative = "" } = extras;
  const lines = [
    "Profile JSON:",
    "```json",
    JSON.stringify(withoutTraits(profile), null, 2),
    "```",
    "",
    "Job posting JSON:",
    "```json",
    JSON.stringify(posting, null, 2),
    "```",
    "",
    "Context mask JSON (which slices of the profile to lean on):",
    "```json",
    JSON.stringify(maskForPrompt(contextMask), null, 2),
    "```",
    "",
  ];

  pushRoleTypeBlock(lines, posting);
  if (kind === "cv") {
    // Step 2 decides the pitch itself: it gets the job read (no positioning,
    // nothing from the web lookup), the candidate's answers and the playbook.
    pushJobReadBlock(lines, usesBrief(contextMask) ? contextMask?.brief : null, { slugs: contextMask?.experience });
    pushAnswersBlock(lines, contextMask?.answers);
    pushPlaybookBlock(lines, await readPlaybook().catch(() => null));
    const prev = contextMask?.brief?.chosen;
    const notes = (contextMask?.positioningNotes || "").trim().slice(0, 2000);
    if (prev?.pitch) {
      lines.push("## Previous draft's pitch (the candidate asked for a new draft: do not simply repeat it unless the instructions below say to keep it)");
      lines.push(prev.pitch, ...(prev.considered || []).map(c => `Rejected then: "${c.title}": ${c.pitch}`), "");
    }
    if (notes) lines.push("## Instructions for this draft (from the candidate: these override everything except the truthfulness floor)", notes, "");
  } else {
    pushPositioningBlocks(lines, contextMask);
  }

  pushCorpusBlock(lines, corpus, "Experience corpus (per-employer markdown files; selected via contextMask.experience):");

  if (careerNarrative) {
    lines.push("Career narrative (pre_inc42.md — first-person backstory):");
    lines.push("```markdown");
    lines.push(truncate(careerNarrative, 8_000));
    lines.push("```");
    lines.push("");
  }

  pushTraitsBlock(lines, profile?.traits, { forCvSummary: kind === "cv" });

  lines.push(kind === "cv"
    ? "Decide the pitch, then write the CV to it, per the schema. Wrap the JSON between the sentinels."
    : "Produce the cover letter per the schema. Wrap the JSON between the sentinels.");

  return claudeOneShot({
    systemPromptFile: promptFile,
    userMessage: lines.join("\n"),
    expectJson: true,
    // The CV call now decides the pitch before it writes, so it runs longer
    // than a plain one-shot: its own budget (CLAUDE_CV_TIMEOUT_MS, default 6 min).
    ...(kind === "cv" ? { timeoutMs: Number(process.env.CLAUDE_CV_TIMEOUT_MS || 360_000) } : {}),
  });
}

// ---- CV screen review (prompts/review-cv.md) ----
// The LLM proposes; this function disposes. The corrected CV is used only if
// it keeps the CV's skeleton (same sections, same Experience entries with the
// same role / org / dates, Education untouched) and brings in no number that
// the corpus, profile and posting don't contain. Otherwise the first draft
// stands and the reason is recorded. Returns the record saved as
// `app.cvReview` (+ `sections` when applied, which the caller moves onto the
// CV doc).
async function reviewCv({ posting, profile, contextMask, corpus, careerNarrative, draftSections, audit }) {
  // Facts the candidate added (playbook) or gave in their answers count as
  // sources too, so a number from them is not flagged as unverified.
  const playbook = await readPlaybook().catch(() => null);
  const sourceText = [
    JSON.stringify(profile || {}), JSON.stringify(posting || {}), careerNarrative || "",
    ...(corpus || []).flatMap(c => c.files.map(f => f.content)),
    ...(playbook?.facts || []).map(f => f.text),
    ...(Array.isArray(contextMask?.answers) ? contextMask.answers : []).map(a => String(a?.answer || "")),
  ].join("\n");
  const draftNumbers = unverifiedNumbers(draftSections, sourceText);
  // ATS coverage is counted in code (exact match on the JD's spelling), on the
  // draft and again on the corrected CV.
  const keywordList = contextMask?.brief?.keywords || [];
  const draftCoverage = keywordCoverage(draftSections, keywordList);
  const base = {
    at: new Date().toISOString(), ok: false, applied: false, reason: "",
    screen: null, after: null, signals: [], issues: [], gaps: [],
    audit: audit && typeof audit === "object" ? audit : null,
    numberCheck: { draft: draftNumbers, final: draftNumbers },
    keywords: keywordList.length ? { draft: draftCoverage, final: draftCoverage } : null,
    words: { before: wordCountSections(draftSections), after: wordCountSections(draftSections) },
  };
  try {
    const lines = [
      "Job posting JSON:", "```json",
      JSON.stringify({ title: posting.title, company: posting.company, location: posting.location, description: posting.description, requirements: posting.requirements, roleType: posting.roleType }, null, 2),
      "```", "",
    ];
    pushRoleTypeBlock(lines, posting);
    pushPositioningBlocks(lines, contextMask);
    lines.push("Draft CV JSON (review and correct this):", "```json", JSON.stringify({ sections: draftSections }, null, 2), "```", "");
    lines.push("Automatic number check (numbers in the draft that a script could not find in the corpus, profile or posting):");
    lines.push(draftNumbers.length ? draftNumbers.map(n => `- ${n.number} in ${n.where}: "${n.text}"`).join("\n") : "(none: every number in the draft appears in the sources; still check each is attached to the right thing)", "");
    if (keywordList.length) {
      pushKeywordLines(lines, contextMask.brief);
      lines.push(`Automatic keyword check on the draft: ${draftCoverage.present.length} of ${draftCoverage.total} claimable keywords present.`);
      lines.push(`Missing: ${draftCoverage.missing.join(", ") || "none"}`);
      if (draftCoverage.unbacked.length) lines.push(`Not claimable but present (remove): ${draftCoverage.unbacked.join(", ")}`);
      lines.push("");
    }
    pushAnswersBlock(lines, contextMask?.answers);
    pushPlaybookBlock(lines, playbook);
    pushCorpusBlock(lines, corpus, "Experience corpus (the only source of truth for facts and numbers):");
    lines.push("Review the draft per the steps and return the corrected CV. Wrap the JSON between the sentinels.");

    // Reads the whole corpus and writes a whole CV back, so it is the heaviest
    // call in the pipeline: give it its own, larger budget (CLAUDE_REVIEW_TIMEOUT_MS,
    // default 360s), independent of the general CLAUDE_TIMEOUT_MS. A timeout here
    // only costs the review — the first-draft CV is kept — so a long wait is safe.
    const raw = await claudeOneShot({ systemPromptFile: REVIEW_PROMPT, userMessage: lines.join("\n"), expectJson: true, timeoutMs: Number(process.env.CLAUDE_REVIEW_TIMEOUT_MS || 360_000) });
    const str = (v) => (typeof v === "string" ? v.trim() : "");
    const arr = (v) => (Array.isArray(v) ? v : []);
    const verdict = (v) => (["advance", "borderline", "pass"].includes(str(v)) ? str(v) : "");
    const rec = {
      ...base, ok: true,
      screen: { takeaway: str(raw?.screen?.takeaway), verdict: verdict(raw?.screen?.verdict), why: str(raw?.screen?.why) },
      after:  { verdict: verdict(raw?.after?.verdict), why: str(raw?.after?.why) },
      signals: arr(raw?.signals).map(g => ({ id: str(g?.id), score: [0, 1, 2].includes(Number(g?.score)) ? Number(g.score) : null, where: str(g?.where), note: str(g?.note) })).filter(g => g.id).slice(0, 8),
      issues:  arr(raw?.issues).map(i => ({ where: str(i?.where), problem: str(i?.problem), fix: str(i?.fix) })).filter(i => i.problem).slice(0, 40),
      gaps:    arr(raw?.gaps).map(str).filter(Boolean).slice(0, 10),
    };

    const revised = stripSectionMarkers(arr(raw?.sections));
    const problem = revisionProblem(draftSections, revised);
    if (problem) return { ...rec, reason: problem };
    const merged = lockSkeleton(draftSections, revised);
    const finalNumbers = unverifiedNumbers(merged, sourceText);
    const known = new Set(draftNumbers.map(n => n.number));
    const fresh = finalNumbers.filter(n => !known.has(n.number));
    if (fresh.length) {
      return { ...rec, reason: `the correction introduced number(s) not found in your experience files: ${fresh.map(n => n.number).join(", ")}` };
    }
    return {
      ...rec, applied: true, reason: "", sections: merged,
      numberCheck: { draft: draftNumbers, final: finalNumbers },
      keywords: keywordList.length ? { draft: draftCoverage, final: keywordCoverage(merged, keywordList) } : null,
      words: { before: base.words.before, after: wordCountSections(merged) },
    };
  } catch (err) {
    return { ...base, reason: (err && err.message) || String(err) };
  }
}

// Which of the job read's ATS keywords the CV text contains. Whole-term match,
// case-insensitive, so "AI" does not match inside "maintain".
function termIn(term, text) {
  const esc = String(term).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return !!esc && new RegExp(`(^|[^A-Za-z0-9])${esc}([^A-Za-z0-9]|$)`, "i").test(String(text || ""));
}
export function keywordCoverage(sections, keywords) {
  const text = (sections || []).flatMap(sec => (sec.entries || []).flatMap(e => [
    ...(e.kvs || []).flat(), e.role || "", ...(e.bullets || []),
  ])).join("\n");
  const has = (term) => termIn(term, text);
  const claimable = (keywords || []).filter(k => k.claimable).map(k => k.term);
  const other = (keywords || []).filter(k => !k.claimable).map(k => k.term);
  return {
    total: claimable.length,
    present: claimable.filter(has),
    missing: claimable.filter(t => !has(t)),
    unbacked: other.filter(has),
  };
}

// The `positioning` object the CV writer returns, cleaned up. Null when the
// model returned no pitch.
function normalizePositioning(p, corpus) {
  if (!p || typeof p !== "object") return null;
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const arr = (v) => (Array.isArray(v) ? v : []);
  const company = Object.fromEntries((corpus || []).map(c => [c.slug, c.company]));
  const story = (x) => ({ slug: str(x?.slug), company: company[str(x?.slug)] || "", story: str(x?.story), proof: str(x?.proof) });
  const pitch = str(p.pitch);
  if (!pitch) return null;
  return {
    hire: str(p.hire), pitch, identity: str(p.identity),
    lead: story(p.lead),
    support: arr(p.support).map(story).filter(x => x.story).slice(0, 3),
    emphasise: str(p.emphasise), downplay: str(p.downplay), why: str(p.why),
    considered: arr(p.considered).map(c => ({ title: str(c?.title), pitch: str(c?.pitch), whyNot: str(c?.whyNot) })).filter(c => c.title || c.pitch).slice(0, 3),
    assumptions: arr(p.assumptions).map(str).filter(Boolean).slice(0, 6),
    at: new Date().toISOString(),
  };
}

// Every number written in the CV that appears nowhere in the sources. Compares
// digit runs with thousands separators removed ("10,000+" ↔ "10000"), so units
// and symbols around a number don't matter. Dates in an entry's `when` are
// skipped (they are copied from the profile, never authored).
function digitRuns(text) {
  return (String(text || "").match(/\d[\d,]*(?:\.\d+)?/g) || []).map(t => t.replace(/,/g, "").replace(/\.$/, ""));
}
export function unverifiedNumbers(sections, sourceText) {
  const known = new Set(digitRuns(sourceText));
  const out = [];
  const check = (text, where) => {
    for (const n of new Set(digitRuns(text))) {
      if (!known.has(n)) out.push({ number: n, where, text: String(text).slice(0, 160) });
    }
  };
  for (const sec of sections || []) {
    for (const e of sec.entries || []) {
      if (e.kvs) e.kvs.forEach(([k, v]) => check(v, sec.id === "summary" ? "summary" : `${sec.id}: ${k}`));
      (e.bullets || []).forEach((b, i) => check(b, `${e.org || e.role || sec.id}, bullet ${i + 1}`));
    }
  }
  return out;
}

// Why a corrected CV can't be used, or "" if it can.
export function revisionProblem(draft, revised) {
  if (!revised.length) return "no corrected sections came back";
  const norm = (v) => stripMarkers(String(v || "")).trim();
  const ids = (ss, skip) => ss.map(s => s.id).filter(id => id !== skip).join(",");
  // Projects may be dropped (it often duplicates Experience); nothing else may.
  if (ids(revised, "projects") !== ids(draft, "projects")) return "the correction changed the CV's sections";
  if (revised.some(s => s.id === "projects") && !draft.some(s => s.id === "projects")) return "the correction added a Projects section";
  for (const sec of revised) {
    if (!Array.isArray(sec.entries) || !sec.entries.length) return `the correction emptied "${sec.id}"`;
    for (const e of sec.entries) {
      const kvOk = Array.isArray(e.kvs) && e.kvs.length && e.kvs.every(r => Array.isArray(r) && r.length === 2 && r.every(x => typeof x === "string"));
      const jobOk = Array.isArray(e.bullets) && e.bullets.length && e.bullets.every(b => typeof b === "string" && b.trim());
      if (!kvOk && !jobOk) return `the correction returned a malformed entry in "${sec.id}"`;
    }
  }
  const dx = draft.find(s => s.id === "experience")?.entries || [];
  const rx = revised.find(s => s.id === "experience")?.entries || [];
  if (dx.length !== rx.length) return "the correction added or removed an Experience entry";
  if (rx.some(e => !Array.isArray(e.bullets) || !e.bullets.length)) return "the correction left an Experience entry without bullets";
  for (let i = 0; i < dx.length; i++) {
    if (norm(dx[i].role) !== norm(rx[i].role) || norm(dx[i].org) !== norm(rx[i].org) || norm(dx[i].when) !== norm(rx[i].when)) {
      return `the correction changed the role, employer or dates of "${dx[i].org || dx[i].role}"`;
    }
  }
  const sum = revised.find(s => s.id === "summary")?.entries?.[0]?.kvs?.[0]?.[1];
  if (draft.some(s => s.id === "summary") && !norm(sum)) return "the correction returned an empty Summary";
  return "";
}

// Take the corrected wording but keep the draft's own skeleton: section names,
// Education as drafted, and each Experience entry's role / org / dates.
export function lockSkeleton(draft, revised) {
  const byId = Object.fromEntries(draft.map(s => [s.id, s]));
  return revised.map(sec => {
    const d = byId[sec.id];
    if (sec.id === "education") return d;
    const out = { id: sec.id, name: d?.name || sec.name || sec.id, entries: sec.entries };
    if (sec.id === "experience") {
      out.entries = sec.entries.map((e, i) => ({ ...d.entries[i], bullets: e.bullets }));
    }
    return out;
  });
}

// ---- Positioning: the user's chosen brief option / own instructions, or a
// legacy manual-mode directive ----
// The brief travels on contextMask but gets its own readable block, so keep it
// out of the raw mask JSON.
function maskForPrompt(contextMask) {
  const { brief, ...rest } = contextMask || {};
  return rest;
}

function pushPositioningBlocks(lines, contextMask) {
  const notes = (contextMask?.positioningNotes || "").trim().slice(0, 1000);
  if (!usesBrief(contextMask)) {
    lines.push("## User positioning directive");
    lines.push(`Mode: ${contextMask.positioning}`);
    lines.push(`Notes: ${notes || "none"}`);
    lines.push("");
    lines.push("This directive OVERRIDES the default lead-story choice for corpus emphasis.");
    lines.push("");
  } else {
    pushBriefBlock(lines, contextMask?.brief, { slugs: contextMask?.experience, notes: contextMask?.positioningNotes });
  }
}

// ---- Traits & values ("Your context" trait bank, profile.traits) ----
// Never left inside the profile JSON (`withoutTraits`); always sent as a
// dedicated block instead. The cover letter builds its whole argument on
// them. The CV uses them ONLY in the Summary/About, which pairs who the
// candidate is with what they achieved; Experience/Projects/Skills stay
// achievement-only (`forCvSummary` adds that scope line to the block).
function withoutTraits(profile) {
  if (!profile || !("traits" in profile)) return profile;
  const { traits, ...rest } = profile;
  return rest;
}

function pushTraitsBlock(lines, traits, { forCvSummary = false } = {}) {
  const cards = (traits || []).filter(t => t && (t.name || "").trim());
  lines.push("## Traits & values (the candidate's trait bank — same for every application)");
  if (forCvSummary) lines.push("Use this block ONLY for the Summary. Never in Experience, Projects or Skills.");
  if (!cards.length) {
    lines.push(forCvSummary
      ? "(empty — leave the Summary's \"who I am\" sentence out rather than invent a trait)"
      : "(empty — infer traits only from what the corpus's challenges and key learnings actually show)", "");
    return;
  }
  lines.push("```json", JSON.stringify(cards.map(t => ({
    name: t.name,
    meaning: t.meaning || "",
    evidence: (t.evidence || []).filter(e => (e?.story || "").trim()).map(e => ({ where: e.where || "", story: e.story })),
  })), null, 2), "```", "");
}

// Appends the "Experience corpus" block to a user-message `lines` array.
// Shared by callTailor (full CV/CL generation, all files per employer) and
// the section-level regenerators below (narrower file sets per employer).
function pushCorpusBlock(lines, corpus, label) {
  if (!corpus?.length) return;
  lines.push(label);
  for (const block of corpus) {
    lines.push(`\n### ${block.slug} — ${block.company} · ${block.role}`);
    if (block.topics?.length) lines.push(`topics: ${block.topics.join(", ")}`);
    if (block.short) lines.push("(short form: overview and metrics only. Use only what is here for this employer; do not infer more.)");
    lines.push("");
    for (const f of block.files) {
      lines.push(`#### ${block.slug}/${f.name}`);
      lines.push("```markdown");
      lines.push(truncate(f.content, 12_000));
      lines.push("```");
      lines.push("");
    }
  }
}

// Shared context block for every section-level CV regenerator below: the
// masked profile, the posting, and the stored positioning (read-only here —
// section regenerates don't change positioning, only the top-level
// "Regenerate application" flow does that).
function pushPositioningContext(lines, contextMask) {
  if (usesBrief(contextMask)) {
    if (!contextMask?.brief && !contextMask?.positioningNotes) return;
    pushBriefBlock(lines, contextMask.brief, { slugs: contextMask.experience, notes: contextMask.positioningNotes });
    lines.push("Stay consistent with this positioning; it was already decided for the whole CV.", "");
    pushAnswersBlock(lines, contextMask?.answers);
    return;
  }
  lines.push("## Stored positioning for this application (context only, not yours to change)");
  lines.push(`Mode: ${contextMask.positioning}`);
  if (contextMask.positioningNotes) lines.push(`Notes: ${contextMask.positioningNotes}`);
  lines.push("Stay consistent with this framing; it was already decided for the whole CV.");
  lines.push("");
}

function regenBaseLines({ posting, profile }) {
  const lines = [
    "Profile JSON:",
    "```json",
    JSON.stringify(withoutTraits(profile), null, 2),
    "```",
    "",
    "Job posting JSON:",
    "```json",
    JSON.stringify(posting, null, 2),
    "```",
    "",
  ];
  pushRoleTypeBlock(lines, posting);
  return lines;
}

// ---- Section-level CV regenerators ----
// Each is a single short claudeOneShot call producing ONLY the one piece
// asked for — deliberately narrower inputs than a full CV generation (see
// loadCorpusFiles above) so a one-entry regenerate costs a fraction of the
// tokens a full-CV call does. `feedback` is a one-time instruction string —
// never written to disk by these functions or their callers.

// Same inputs as the Summary gets in a full CV generation (see callTailor),
// minus the files that only feed bullets/skills, plus the CV's current
// Experience/Projects so the About fits them. The rules come from the same
// shared prompt file (prompts/cv-summary-rules.md).
export async function regenerateCvSummary({ posting, profile, contextMask, corpus, careerNarrative = "", currentSummary = "", cvSections = [], feedback = "" }) {
  const lines = regenBaseLines({ posting, profile, contextMask });
  lines.push("target: summary", "");
  pushPositioningContext(lines, contextMask);
  pushPlaybookBlock(lines, await readPlaybook().catch(() => null));
  lines.push("Current summary (reference only: a full rewrite is fine and expected):", currentSummary || "(none yet)", "");
  const body = cvSections
    .filter(s => s.id === "experience" || s.id === "projects")
    .map(s => ({ section: s.name || s.id, entries: (s.entries || []).map(e => e.kvs ? { kvs: e.kvs } : { role: e.role, org: e.org, bullets: e.bullets }) }));
  if (body.length) {
    lines.push("Current Experience/Projects in this CV (context only: don't repeat a bullet word for word):", "```json", JSON.stringify(body, null, 2), "```", "");
  }
  pushCorpusBlock(lines, reorderCorpus(corpus, contextMask), "Experience corpus (overview + case-study + projects + metrics per selected employer, lead employer first):");
  if (careerNarrative) {
    lines.push("Career narrative (pre_inc42.md — first-person backstory):", "```markdown", truncate(careerNarrative, 8_000), "```", "");
  }
  pushTraitsBlock(lines, profile?.traits, { forCvSummary: true });
  pushFeedbackBlock(lines, feedback);
  lines.push("Produce the regenerated `summary` per the schema. Wrap the JSON between the sentinels.");
  return claudeOneShot({ systemPromptFile: REGEN_SECTION_PROMPT, userMessage: lines.join("\n"), expectJson: true });
}

export async function regenerateCvExperienceEntry({ posting, profile, contextMask, corpus, entry, feedback = "" }) {
  const lines = regenBaseLines({ posting, profile, contextMask });
  lines.push("target: experience", "");
  pushPositioningContext(lines, contextMask);
  pushPlaybookBlock(lines, await readPlaybook().catch(() => null));
  lines.push("Current entry (role/org/when are fixed; you only rewrite bullets):");
  lines.push("```json", JSON.stringify({ role: entry.role, org: entry.org, when: entry.when, bullets: entry.bullets }, null, 2), "```", "");
  pushCorpusBlock(lines, corpus, "Experience corpus (overview + metrics + projects, for this one employer only):");
  pushFeedbackBlock(lines, feedback);
  lines.push("Produce the regenerated `bullets` for this entry per the schema. Wrap the JSON between the sentinels.");
  return claudeOneShot({ systemPromptFile: REGEN_SECTION_PROMPT, userMessage: lines.join("\n"), expectJson: true });
}

export async function regenerateCvProjectEntry({ posting, profile, contextMask, entry, entryKind, feedback = "" }) {
  const lines = regenBaseLines({ posting, profile, contextMask });
  lines.push("target: project", `entryKind: ${entryKind}`, "");
  pushPositioningContext(lines, contextMask);
  lines.push("Current entry (improve or redo its content; keep the same shape):");
  lines.push("```json", JSON.stringify(entry, null, 2), "```", "");
  pushFeedbackBlock(lines, feedback);
  lines.push(entryKind === "kv"
    ? "Produce the regenerated `value` for this project per the schema. Wrap the JSON between the sentinels."
    : "Produce the regenerated `bullets` for this project per the schema. Wrap the JSON between the sentinels.");
  return claudeOneShot({ systemPromptFile: REGEN_SECTION_PROMPT, userMessage: lines.join("\n"), expectJson: true });
}

export async function regenerateCvSkills({ posting, profile, contextMask, corpus, currentSkills = [], feedback = "" }) {
  const lines = regenBaseLines({ posting, profile, contextMask });
  lines.push("target: skills", "");
  lines.push("Current skills rows (group name, comma-joined list):");
  lines.push("```json", JSON.stringify(currentSkills, null, 2), "```", "");
  pushCorpusBlock(lines, corpus, "Experience corpus (skills.md only, per selected employer):");
  pushFeedbackBlock(lines, feedback);
  lines.push("Produce the regenerated `skills` rows per the schema. Wrap the JSON between the sentinels.");
  return claudeOneShot({ systemPromptFile: REGEN_SECTION_PROMPT, userMessage: lines.join("\n"), expectJson: true });
}

// Whole-document cover-letter regenerate with one-time feedback — distinct
// from the top-level "Regenerate application" flow (which also lets the
// user change positioning and redoes the CV too). This keeps the existing
// positioning/contextMask as-is and just redrafts the letter.
export async function regenerateCoverLetterDoc({ posting, profile, contextMask, corpus, careerNarrative = "", currentDoc, feedback = "" }) {
  const lines = [
    "Profile JSON:",
    "```json",
    JSON.stringify(withoutTraits(profile), null, 2),
    "```",
    "",
    "Job posting JSON:",
    "```json",
    JSON.stringify(posting, null, 2),
    "```",
    "",
    "Context mask JSON (which slices of the profile to lean on):",
    "```json",
    JSON.stringify(maskForPrompt(contextMask), null, 2),
    "```",
    "",
  ];
  pushRoleTypeBlock(lines, posting);
  pushPositioningBlocks(lines, contextMask);
  pushCorpusBlock(lines, corpusForCl(corpus, contextMask), "Experience corpus (per-employer markdown files; selected via contextMask.experience):");
  if (careerNarrative) {
    lines.push("Career narrative (pre_inc42.md — first-person backstory):", "```markdown", truncate(careerNarrative, 8_000), "```", "");
  }
  pushTraitsBlock(lines, profile?.traits);
  lines.push("Previously drafted cover letter (reference for facts and proof points only; follow the system prompt's structure, not this draft's, and do not copy it verbatim):");
  lines.push("```json", JSON.stringify({ addressee: currentDoc?.addressee, subject: currentDoc?.subject, body: currentDoc?.body }, null, 2), "```", "");
  pushFeedbackBlock(lines, feedback);
  lines.push("Produce the regenerated cover letter per the schema. Wrap the JSON between the sentinels.");
  return claudeOneShot({ systemPromptFile: CL_PROMPT, userMessage: lines.join("\n"), expectJson: true });
}

// Shared input-builder for both referral-request generators below (email +
// LinkedIn message) — same narrow input shape, same reasoning about why it's
// narrow. Only the trailing instruction line and the prompt file differ.
function buildReferralLines({ posting, profile, recruiter, currentRole }) {
  const lines = [
    "Profile JSON (name/links only matter here):",
    "```json",
    JSON.stringify({ personal: profile?.personal }, null, 2),
    "```",
    "",
    "Job posting JSON (posting.url is the link to reference):",
    "```json",
    JSON.stringify(posting, null, 2),
    "```",
    "",
    "Recruiter JSON (at least one of name/linkedinUrl/email is always present; contactType may be \"Recruiter\" or \"Hiring Manager\"):",
    "```json",
    JSON.stringify(recruiter || {}, null, 2),
    "```",
    "",
  ];

  if (currentRole) {
    lines.push("Current role (use ONLY for the single current-role sentence — do not pull metrics or accomplishments from it):");
    lines.push("```json");
    lines.push(JSON.stringify(currentRole, null, 2));
    lines.push("```");
    lines.push("");
  }

  return lines;
}

// Recruiter/hiring-manager referral-request email. Synchronous single-call
// generator (mirrors evaluateFit's shape in fit.mjs) — short enough that it
// doesn't need the background-job/genStatus machinery the CV/CL pipeline
// uses. Deliberately narrow inputs: this email asks for a referral and
// states ONE line of current-role context — no proof points, no corpus, no
// cover letter — so there's nothing here for the model to pad the email
// with beyond what the prompt explicitly allows.
export async function generateEmail({ posting, profile, recruiter, currentRole = null, feedback = "" }) {
  const lines = buildReferralLines({ posting, profile, recruiter, currentRole });
  pushFeedbackBlock(lines, feedback);
  lines.push("Produce the referral-request email per the schema. Wrap the JSON between the sentinels.");

  const result = await claudeOneShot({
    systemPromptFile: EMAIL_PROMPT,
    userMessage: lines.join("\n"),
    expectJson: true,
  });
  if (result && typeof result.body === "string") {
    result.body = withLinkedinLine(result.body, profile);
  }
  return result;
}

// Every email carries "Know more about me here : {LinkedIn}" on the line right
// after the phone number, so a reader who won't open the CV can still check
// the profile. The prompt asks for it (rule 6); this guarantees it. Uses the
// profile's LinkedIn link; does nothing if there isn't one.
function withLinkedinLine(body, profile) {
  const url = (profile?.personal?.links || []).find(l => /linkedin/i.test(`${l?.label} ${l?.url}`))?.url;
  if (!url) return body;
  const line = `Know more about me here : ${url}`;
  const rows = body.split("\n").filter(r => !/^\s*know more about me here\b/i.test(r));
  const digits = String(profile?.personal?.phone || "").replace(/\D/g, "").slice(-10);
  let at = digits ? rows.findIndex(r => r.replace(/\D/g, "").includes(digits)) : -1;
  if (at < 0) {
    // No phone line: put it before the closing thank-you paragraph.
    const close = rows.findIndex(r => /^\s*(thank|thanks|best|regards|warm)/i.test(r));
    at = close > 0 ? close - 1 : rows.length - 1;
    while (at > 0 && rows[at].trim() === "") at--;
  }
  rows.splice(at + 1, 0, line);
  return rows.join("\n");
}

// Same referral ask, reshaped for a LinkedIn DM — shorter, no subject, no
// CV-attachment language, no phone number (see generate-linkedin-message.md
// for the full list of differences from the email version).
export async function generateLinkedinMessage({ posting, profile, recruiter, currentRole = null, feedback = "" }) {
  const lines = buildReferralLines({ posting, profile, recruiter, currentRole });
  pushFeedbackBlock(lines, feedback);
  lines.push("Produce the LinkedIn referral-request message per the schema. Wrap the JSON between the sentinels.");

  return claudeOneShot({
    systemPromptFile: LINKEDIN_PROMPT,
    userMessage: lines.join("\n"),
    expectJson: true,
  });
}

// General-purpose answerer for one-off referral/application-workflow
// questions — opt-in, triggered standalone from the Referral tab's growing
// question list, never part of the CV+CL generation pipeline (most
// applications never need any of these). The SAME function handles both
// "what's your recommendation for this person" (referrer voice, character-
// focused) and "why do you want to work here" (candidate voice, genuine-
// interest focused) — the prompt itself classifies which one it's looking
// at from the literal question text. Deliberately narrower than a full CV/CL
// call: overview.md + challenges.md per employer (not metrics/projects/
// skills), so there's no achievement-heavy content to default back into
// regardless of which voice applies — see generate-referral-question.md.
export async function generateReferralQuestionAnswer({ posting, profile, corpus, careerNarrative = "", question, currentCoverLetterBody = "", feedback = "" }) {
  const lines = [
    "question (verbatim, answer exactly this):",
    JSON.stringify(question || ""),
    "",
    "Candidate name/headline JSON:",
    "```json",
    JSON.stringify({ fullName: profile?.personal?.fullName, headline: profile?.personal?.headline }, null, 2),
    "```",
    "",
    "Job posting JSON (title/company/description — full description included in case the question is candidate-directed and needs it):",
    "```json",
    JSON.stringify(posting, null, 2),
    "```",
    "",
  ];
  pushCorpusBlock(lines, corpus, "Experience corpus (overview.md + challenges.md only, per employer):");
  if (careerNarrative) {
    lines.push("Career narrative (pre_inc42.md — first-person backstory, source of character/voice):", "```markdown", truncate(careerNarrative, 6_000), "```", "");
  }
  if (currentCoverLetterBody) {
    lines.push("currentCoverLetter (avoid repeating this if the question is candidate-directed):", "```", truncate(currentCoverLetterBody, 4_000), "```", "");
  }
  pushFeedbackBlock(lines, feedback);
  lines.push("Produce the answer per the schema. Wrap the JSON between the sentinels.");

  return claudeOneShot({
    systemPromptFile: REFERRAL_QUESTION_PROMPT,
    userMessage: lines.join("\n"),
    expectJson: true,
  });
}

// Appends a "## Regeneration feedback" block to a user-message `lines` array
// when non-empty. Shared by every regenerate-with-feedback call site (email,
// LinkedIn message, cover letter, CV sections) — this is deliberately NEVER
// written to disk anywhere; it only ever lives in this one request's prompt.
function pushFeedbackBlock(lines, feedback) {
  const trimmed = (feedback || "").trim();
  if (!trimmed) return;
  lines.push("## Regeneration feedback");
  lines.push(trimmed);
  lines.push("");
}

function buildVerbatimCv(profile, contextMask) {
  const expIds   = new Set(contextMask?.experience || []);
  const eduIds   = new Set(contextMask?.education  || []);
  const projIds  = new Set(contextMask?.projects   || []);
  const skillGrp = new Set(contextMask?.skills     || []);

  const sections = [];

  const summaryText = (profile.notes || "").split(/\n{2,}/)[0]?.trim()
    || profile.personal?.headline
    || "";
  if (summaryText) {
    sections.push({
      id: "summary",
      name: "Summary",
      entries: [{ kvs: [["Summary", summaryText]] }],
    });
  }

  const expEntries = (profile.experience || [])
    .filter(e => expIds.size === 0 || expIds.has(e.id))
    .map(e => ({
      role: e.role || "",
      org:  e.org  || "",
      when: [[e.from, e.to].filter(Boolean).join(" — "), e.location].filter(Boolean).join(" · "),
      bullets: Array.isArray(e.bullets) ? e.bullets.slice() : [],
    }));
  if (expEntries.length) sections.push({ id: "experience", name: "Experience", entries: expEntries });

  const projKvs = (profile.projects || [])
    .filter(p => projIds.size === 0 || projIds.has(p.id))
    .map(p => [p.name || "", p.summary || ""]);
  if (projKvs.length) sections.push({ id: "projects", name: "Projects", entries: [{ kvs: projKvs }] });

  const eduKvs = (profile.education || [])
    .filter(e => eduIds.size === 0 || eduIds.has(e.id))
    .map(e => [
      [e.school, e.degree].filter(Boolean).join(" · "),
      [[e.from, e.to].filter(Boolean).join(" — "), e.notes].filter(Boolean).join(" · "),
    ]);
  if (eduKvs.length) sections.push({ id: "education", name: "Education", entries: [{ kvs: eduKvs }] });

  const skillRows = Object.entries(profile.skills || {})
    .filter(([group]) => skillGrp.size === 0 || skillGrp.has(group))
    .map(([group, items]) => [group, Array.isArray(items) ? items.join(", ") : String(items || "")]);
  if (skillRows.length) sections.push({ id: "skills", name: "Skills", entries: [{ kvs: skillRows }] });

  return { title: "CV — verbatim", sections };
}

const EMPHASIS_SLUG = { enterprise: "alation", technical: "inc42", operational: "sharechat" };

// Lead employer first: the chosen option's lead-story employer, or a legacy
// manual mode's employer.
function reorderCorpus(corpus, contextMask) {
  const slug = usesBrief(contextMask)
    ? (contextMask?.brief?.chosen?.lead?.slug || selectedOption(contextMask?.brief)?.lead?.slug)
    : EMPHASIS_SLUG[contextMask.positioning];
  if (!slug) return corpus;
  const lead = corpus.find(c => c.slug === slug);
  if (!lead) return corpus;
  return [lead, ...corpus.filter(c => c.slug !== slug)];
}

// ---- Corpus trimming (18 Dec 2026) ----
// The experience corpus is ~90% of every drafting call. Two cuts, neither of
// which edits the files on disk, and both only in brief mode (legacy manual
// modes get everything, as before):
//   1. Employer tiers (tierCorpus): with a chosen positioning option, the
//      employers that matter for this application are sent in full: the
//      option's lead + supporting stories, every signal's proof employer, and
//      the two most recent roles. Every other employer is sent in short form
//      (SHORT_FILES), which is all a 1-2 bullet older role needs.
//   2. File types per step (corpusForCl / corpusForFit): the cover letter
//      and the fit score read only the file types their prompts use.
// The CV and its screen review share the same tiered corpus, so the review
// fact-checks against exactly what the writer saw.
// CORPUS_TRIM=off sends everything to every step (the pre-change behaviour).
const SHORT_FILES = ["overview.md", "metrics.md"];
const CL_FILES    = ["overview.md", "case-study.md", "challenges.md", "metrics.md"];
const FIT_FILES   = ["overview.md", "metrics.md", "skills.md", "projects.md"];
const trimOn = () => String(process.env.CORPUS_TRIM || "").toLowerCase() !== "off";

function durationEnd(duration) {
  const end = String(duration || "").split(/\s[-–—]\s/).pop() || "";
  if (/present|current|now/i.test(end)) return Infinity;
  const t = Date.parse(`1 ${end}`);
  return Number.isNaN(t) ? -Infinity : t;
}
const pickFiles = (corpus, names) => (corpus || []).map(b => ({ ...b, files: b.files.filter(f => names.includes(f.name)) }));

// Slugs sent in full for this application, or null = no tiering (all full).
export function fullDetailSlugs(corpus, contextMask) {
  if (!trimOn() || !usesBrief(contextMask)) return null;
  const brief = contextMask?.brief;
  if (!brief?.ask) return null; // no job read: we can't know which roles matter
  // Sent in full: the two most recent roles (they carry the CV), plus any
  // older employer the job read named as the best proof of a signal (very
  // high overlap) or that the pitch already leans on. Every other employer is
  // sent in short form: enough for its 1-2 bullets.
  const full = new Set();
  for (const src of [selectedOption(brief), brief.chosen]) {
    if (src?.lead?.slug) full.add(src.lead.slug);
    for (const s of src?.support || []) if (s?.slug) full.add(s.slug);
  }
  for (const g of brief.ask?.signals || []) if (g?.proof?.slug) full.add(g.proof.slug);
  [...(corpus || [])].sort((a, b) => durationEnd(b.duration) - durationEnd(a.duration)).slice(0, 2).forEach(b => full.add(b.slug));
  return full;
}
export function tierCorpus(corpus, contextMask) {
  const full = fullDetailSlugs(corpus, contextMask);
  if (!full) return corpus;
  return corpus.map(b => full.has(b.slug) ? b : { ...b, short: true, files: b.files.filter(f => SHORT_FILES.includes(f.name)) });
}
export function corpusForCl(corpus, contextMask) {
  if (!trimOn() || !usesBrief(contextMask)) return corpus;
  return pickFiles(tierCorpus(corpus, contextMask), CL_FILES);
}
export function corpusForFit(corpus, contextMask) {
  if (!trimOn() || !usesBrief(contextMask)) return corpus;
  return pickFiles(tierCorpus(corpus, contextMask), FIT_FILES);
}

export async function loadCorpus(contextMask) {
  const slugs = (contextMask?.experience || []).filter(Boolean);
  if (slugs.length === 0) return [];
  const manifest = await readExperienceManifest();
  const out = [];
  for (const slug of slugs) {
    const meta = manifest?.experiences?.[slug];
    if (!meta) continue; // an experience entry without a corpus slug — skip
    const fileIndex = await listExperienceFiles(slug);
    const files = [];
    for (const f of fileIndex) {
      const r = await readExperienceFile(slug, f.name);
      if (r?.content) files.push({ name: f.name, content: r.content });
    }
    out.push({ slug, company: meta.company, role: meta.role, duration: meta.duration, topics: meta.topics, files });
  }
  return out;
}

// Narrower variant of loadCorpus — reads only the named files (not every
// file for the employer) across a slug list. Used by the section-level CV
// regenerators so a single-entry regenerate doesn't pay the full corpus's
// token cost; a full CV generation still uses loadCorpus above.
export async function loadCorpusFiles(slugs, fileNames) {
  const out = [];
  if (!slugs?.length || !fileNames?.length) return out;
  const manifest = await readExperienceManifest();
  for (const slug of slugs) {
    const meta = manifest?.experiences?.[slug];
    if (!meta) continue;
    const files = [];
    for (const name of fileNames) {
      const r = await readExperienceFile(slug, name).catch(() => null);
      if (r?.content) files.push({ name, content: r.content });
    }
    if (files.length) out.push({ slug, company: meta.company, role: meta.role, files });
  }
  return out;
}

function truncate(s, n) {
  if (!s) return "";
  if (s.length <= n) return s;
  return s.slice(0, n) + `\n\n[…truncated, ${s.length - n} chars omitted]`;
}

export function applyMask(profile, mask) {
  if (!mask) return profile;
  const m = {
    experience: new Set(mask.experience || []),
    education:  new Set(mask.education  || []),
    projects:   new Set(mask.projects   || []),
    skills:     new Set(mask.skills     || []),
    notes:      mask.notes !== false,
  };
  const out = { ...profile };
  if (mask.experience) out.experience = (profile.experience || []).filter(e => m.experience.has(e.id));
  if (mask.education)  out.education  = (profile.education  || []).filter(e => m.education.has(e.id));
  if (mask.projects)   out.projects   = (profile.projects   || []).filter(p => m.projects.has(p.id));
  if (mask.skills && Object.keys(profile.skills || {}).length) {
    const s = {};
    for (const g of Object.keys(profile.skills)) {
      if (m.skills.has(g)) s[g] = profile.skills[g];
    }
    out.skills = s;
  }
  if (!m.notes) out.notes = "";
  return out;
}

// Strip [+ ... +] diff markers from every editable string in a CV section tree.
// The LLM is instructed (by the prompts) to insert these markers; they're a
// generation crutch but the simplified editor (Phase 14) shows plain text.
function stripSectionMarkers(sections) {
  return (sections || []).map(sec => ({
    ...sec,
    entries: (sec.entries || []).map(e => {
      const ne = { ...e };
      if (e.bullets) ne.bullets = e.bullets.map(stripMarkers);
      if (e.kvs) ne.kvs = e.kvs.map(([k, v]) => [k, stripMarkers(v)]);
      if (typeof e.role === "string") ne.role = stripMarkers(e.role);
      return ne;
    }),
  }));
}

function wordCount(s) { return (s || "").split(/\s+/).filter(Boolean).length; }
// Words in the text the length budget covers (generate-cv.md: Summary +
// Experience + Projects, about 520-620): bullets and Summary / project text.
// Skills, Education and entry headers are outside the budget, so not counted.
const BUDGET_SECTIONS = new Set(["summary", "experience", "projects"]);
function wordCountSections(sections) {
  let n = 0;
  for (const sec of sections || []) {
    if (!BUDGET_SECTIONS.has(String(sec.id || "").toLowerCase())) continue;
    for (const e of sec.entries || []) {
      if (e.bullets) n += e.bullets.reduce((a, b) => a + wordCount(b), 0);
      if (e.kvs) n += e.kvs.reduce((a, [k, v]) => a + wordCount(v), 0);
    }
  }
  return n;
}
