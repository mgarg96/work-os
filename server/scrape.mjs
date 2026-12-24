import { normalizeRoleType, roleTypeFromTitle, ROLE_TYPE_LABEL } from "./role-type.mjs";
// Job-posting scrape: Playwright fetch + LLM extraction. Falls back to
// a manual JD-paste path when the page is auth-walled / anti-botted.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

import { chromium } from "playwright";

import { claudeOneShot } from "./claude.mjs";
import * as Jobs from "./jobs.mjs";
import { attachBriefToCandidate, attachLookupToCandidate } from "./brief.mjs";
import { writeCandidate, appendLog } from "./store.mjs";
import { withTrace, moveTrace, newRunId } from "./trace.mjs";
import { newCandidateId, newLogId } from "./ids.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const PROFILE_DIR = path.join(repoRoot, "data", ".browser-profile");
const EXTRACT_PROMPT = path.join(__dirname, "prompts", "extract-posting.md");

const VIEWPORT = { width: 1280, height: 2200 };
const NAV_TIMEOUT = 30_000;

// Selectors that auto-expand collapsed JD sections by ATS.
const EXPANDERS = [
  // LinkedIn
  'button.show-more-less-html__button',
  'button[aria-label="See more"]',
  'button[aria-label*="show more"i]',
  'button.jobs-description__footer-button',
  // Greenhouse / Ashby / generic
  'button:has-text("See more")',
  'button:has-text("Show more")',
  'button:has-text("Read more")',
];

const AUTHWALL_HINTS = [
  /sign in to view/i,
  /please log in/i,
  /to view this job, sign up/i,
  /you must be signed in/i,
  /access this page/i,
  /cloudflare/i,
  /captcha/i,
];

/**
 * Public entry — runs an async scrape job. Returns immediately with a job id.
 * Frontend polls /api/jobs/:id for status.
 */
export function startScrapeJob({ url }) {
  // Tagged so it surfaces in the scrape queue (GET /api/scrapes).
  const jobId = Jobs.createJob({ kind: "scrape", url });
  // fire-and-forget
  runScrape(jobId, { url }).catch(err => Jobs.fail(jobId, err));
  return jobId;
}

export function startManualScrapeJob({ url, rawText }) {
  const jobId = Jobs.createJob({ kind: "scrape", url });
  runManualScrape(jobId, { url, rawText }).catch(err => Jobs.fail(jobId, err));
  return jobId;
}

async function runScrape(jobId, { url }) {
  // Stage stays "queued" until fetchPosting actually acquires a concurrency
  // slot (onStart), so a queued scrape reads as queued, not scraping.
  const fetched = await fetchPosting(url, () => Jobs.setStage(jobId, "scraping"));
  Jobs.setStage(jobId, "extracting", { sufficient: fetched.sufficient });

  if (!fetched.sufficient) {
    // Surface this back as failed-with-needs-manual so the wizard can offer paste.
    const err = new Error("page didn't yield enough content for extraction");
    err.kind = "InsufficientContent";
    err.fetched = { rawTextHead: (fetched.text || "").slice(0, 800), title: fetched.title, finalUrl: fetched.finalUrl };
    throw err;
  }

  const posting = await withTrace({ scope: `job_${jobId}`, run: newRunId(), runLabel: "Scrape & extract" },
    () => extractPosting(url, fetched.text));
  posting.source = posting.source || guessSource(url);
  await toCandidate(jobId, { url, posting, fetchSource: "playwright" });
}

// A finished scrape becomes a saved candidate (data/candidates/) and leaves
// the in-memory queue.
async function toCandidate(jobId, { url, posting, fetchSource }) {
  const id = newCandidateId();
  const createdAt = new Date().toISOString();
  // The job read (fit score included) and the web lookup are built straight away, in the
  // background, so the candidate card shows a fit score to triage by and
  // everything is ready when the CV is drafted. BRIEF_ON_SCRAPE=off defers it
  // to the first time the candidate is opened (ensure-brief).
  const eager = String(process.env.BRIEF_ON_SCRAPE || "").toLowerCase() !== "off";
  await writeCandidate({ id, url, posting, fetchSource, brief: eager ? { state: "running", startedAt: Date.now() } : null, createdAt });
  await appendLog({
    id: newLogId(), at: createdAt, kind: "candidate", candidateId: id,
    title: `Added candidate — ${posting.company || "unknown company"}`,
    detail: `${posting.title || "Untitled role"} · ${ROLE_TYPE_LABEL[posting.roleType] || "Product"}${fetchSource === "manual-paste" ? " · pasted JD" : ""}`,
    restorable: false,
  }).catch(() => {});
  Jobs.complete(jobId, { posting, fetchSource, candidateId: id });
  Jobs.markConsumed(jobId);
  await moveTrace(`job_${jobId}`, id);
  if (eager) {
    withTrace({ scope: id, run: newRunId(), runLabel: "Read + Fit" }, () => attachBriefToCandidate(id, posting));
    withTrace({ scope: id, run: newRunId(), runLabel: "Company lookup (web)" }, () => attachLookupToCandidate(id, posting));
  }
}

async function runManualScrape(jobId, { url, rawText }) {
  Jobs.setStage(jobId, "scraping", { sufficient: true });
  Jobs.setStage(jobId, "extracting", { sufficient: true });
  const posting = await withTrace({ scope: `job_${jobId}`, run: newRunId(), runLabel: "Extract pasted JD" },
    () => extractPosting(url, rawText));
  posting.source = posting.source || guessSource(url) || "manual paste";
  await toCandidate(jobId, { url, posting, fetchSource: "manual-paste" });
}

// ---- Playwright fetch ----

// Chromium locks the persistent-profile dir, so we can't launch one context per
// scrape concurrently. Instead keep ONE shared context and open a page per
// scrape (the normal Playwright pattern). Created lazily; auto-recreated if it
// crashes/closes.
let sharedCtx = null;
let sharedCtxPromise = null;
async function getContext() {
  if (sharedCtx) return sharedCtx;
  if (!sharedCtxPromise) {
    sharedCtxPromise = (async () => {
      await mkdir(PROFILE_DIR, { recursive: true });
      const ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
        headless: true,
        viewport: VIEWPORT,
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        timezoneId: "Asia/Kolkata",
        locale: "en-IN",
        args: ["--disable-blink-features=AutomationControlled"],
      });
      ctx.on("close", () => { sharedCtx = null; sharedCtxPromise = null; });
      sharedCtx = ctx;
      return ctx;
    })();
  }
  return sharedCtxPromise;
}

// Release the profile-dir lock (e.g. before the headed sign-in browser opens).
export async function closeSharedContext() {
  const c = sharedCtx;
  sharedCtx = null; sharedCtxPromise = null;
  if (c) await c.close().catch(() => {});
}

// Concurrency cap: at most N scrape pages run at once; the rest wait their turn.
const MAX_CONCURRENT = Number(process.env.SCRAPE_CONCURRENCY || 3);
let active = 0;
const waiters = [];
async function withSlot(fn) {
  if (active >= MAX_CONCURRENT) await new Promise(res => waiters.push(res));
  active++;
  try { return await fn(); }
  finally { active--; const next = waiters.shift(); if (next) next(); }
}

// `onStart` fires once a concurrency slot is acquired (so the job flips
// queued → scraping only when it actually begins).
export async function fetchPosting(url, onStart) {
  return withSlot(async () => {
    if (typeof onStart === "function") onStart();
    const ctx = await getContext();
    const page = await ctx.newPage();
    page.setDefaultTimeout(NAV_TIMEOUT);
    try {
      // LinkedIn's live job page is auth-walled / JS-gated for logged-out
      // headless visitors, so it almost always yields insufficient text. Its
      // public "guest" fragment returns the full JD as static HTML with no
      // login — try that first, fall back to the live SPA only if it's empty.
      const liId = linkedInJobId(url);
      if (liId) {
        const guestUrl = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${liId}`;
        const guest = await loadAndRead(page, guestUrl).catch(() => null);
        if (guest && guest.sufficient) return guest;
      }
      return await loadAndRead(page, url);
    } finally {
      await page.close().catch(() => {});
    }
  });
}

// Navigate to one URL and pull the readable JD text plus a sufficiency verdict.
async function loadAndRead(page, targetUrl) {
  await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
  // let async JD content hydrate
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  // best-effort: wait for a real JD container before reading so we don't grab
  // a half-rendered shell (covers LinkedIn guest + live, Greenhouse, generic).
  await page.waitForSelector(
    '.show-more-less-html__markup, .description__text, [data-test="job-posting"], article, main',
    { timeout: 4_000 }
  ).catch(() => {});
  await expandCollapsibles(page);
  await page.waitForTimeout(800);

  const title = await page.title();
  const finalUrl = page.url();
  const text = await readableText(page);

  const wordCount = (text.match(/\S+/g) || []).length;
  const isAuthWall = AUTHWALL_HINTS.some(rx => rx.test(text)) ||
                     /\/login(\?|$)/i.test(finalUrl) ||
                     /\/checkpoint/i.test(finalUrl) ||
                     /\/authwall/i.test(finalUrl);
  const sufficient = !isAuthWall && wordCount >= 120 && text.length >= 800;

  return { title, finalUrl, text, sufficient, wordCount, isAuthWall };
}

async function expandCollapsibles(page) {
  for (const sel of EXPANDERS) {
    try {
      const els = page.locator(sel);
      const count = await els.count();
      for (let i = 0; i < Math.min(count, 4); i++) {
        await els.nth(i).click({ timeout: 800 }).catch(() => {});
      }
    } catch {}
  }
}

async function readableText(page) {
  // Take innerText off <main>/<article> first (cleaner), fall back to body.
  return page.evaluate(() => {
    const candidates = [
      document.querySelector('[data-test="job-posting"]'),
      document.querySelector('article.jobs-description__container'),
      document.querySelector('div.jobs-description__container'),
      document.querySelector('main'),
      document.querySelector('article'),
      document.body,
    ].filter(Boolean);
    const node = candidates[0] || document.body;
    return (node.innerText || "").replace(/ /g, " ");
  });
}

// ---- LLM extraction ----

export async function extractPosting(url, rawText) {
  const userMessage = [
    `URL: ${url}`,
    "",
    "Raw page text:",
    "---",
    truncate(rawText, 30_000),
    "---",
    "",
    "Extract the posting per the schema. Wrap the JSON between the sentinels.",
  ].join("\n");
  const obj = await claudeOneShot({
    systemPromptFile: EXTRACT_PROMPT,
    userMessage,
    expectJson: true,
  });
  obj.roleType = normalizeRoleType(obj.roleType) || roleTypeFromTitle(obj.title) || "product";
  // Defensive defaults so the wizard never sees an undefined key.
  return {
    title: "", company: "", companyMeta: "", location: "", salary: "",
    type: "", posted: "", source: "", url, description: "",
    requirements: [], tags: [],
    // Structured company metadata (added to power the board's filter rail).
    // Empty/null defaults keep older code paths happy when the LLM omits them.
    companyStage: "", companyHeadcount: null, companyHQ: "",
    companyFunding: "", companyIndustry: "", companyWebsite: "",
    remoteOk: false, jobCountry: "", roleType: "product",
    ...obj,
    url, // always echo back the canonical URL
  };
}

function truncate(s, n) {
  if (!s) return "";
  if (s.length <= n) return s;
  return s.slice(0, n) + `\n\n[…truncated, ${s.length - n} chars omitted]`;
}

// Extract the numeric job id from a LinkedIn URL (any of its common shapes),
// else null. Used to hit the auth-free guest job-posting endpoint. Exported
// for unit testing.
export function linkedInJobId(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return null;
    // /jobs/view/3835847271  or  /jobs/view/title-slug-3835847271
    let m = u.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d{6,})/);
    if (m) return m[1];
    // search / collections pages carry the id in a query param
    const cur = u.searchParams.get("currentJobId");
    if (cur && /^\d{6,}$/.test(cur)) return cur;
    // last resort: a long standalone number anywhere in the path
    m = u.pathname.match(/(\d{8,})/);
    if (m) return m[1];
    return null;
  } catch { return null; }
}

function guessSource(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (h.includes("linkedin"))   return "LinkedIn";
    if (h.includes("greenhouse")) return "Greenhouse";
    if (h.includes("ashby"))      return "Ashby";
    if (h.includes("lever"))      return "Lever";
    if (h.includes("workable"))   return "Workable";
    return h;
  } catch { return ""; }
}

// ---- Browser sign-in (one-shot) ----

export async function openBrowserForSignIn() {
  // The headed browser needs the profile-dir lock the shared scrape context
  // holds — release it first (scrapes lazily re-create their context after).
  await closeSharedContext();
  await mkdir(PROFILE_DIR, { recursive: true });
  const ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    viewport: VIEWPORT,
  });
  // We don't await close — return immediately. The user closes it manually.
  ctx.on("close", () => {});
  // Open LinkedIn login by default; user can navigate from there.
  const page = await ctx.newPage();
  await page.goto("https://www.linkedin.com/login").catch(() => {});
  return { profileDir: PROFILE_DIR };
}

export function browserProfileExists() {
  return existsSync(PROFILE_DIR);
}
