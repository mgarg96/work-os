# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running

```sh
npm install
npx playwright install chromium
npm run dev          # Fastify on 127.0.0.1:8787, serves the SPA + /api/*
PORT=8788 npm run dev  # override port if 8787 is taken
npm run smoke        # end-to-end test: scrape → generate → approve (own server on PORT, default 8799)
node scripts/test-gen.mjs   # background-generation test (own server on PORT, default 8793)
```

There is no linter, type-checker, or unit-test runner; the two scripts above
are the whole test suite and both make real `claude -p` calls. Neither has a
separate data dir: both boot a server against the real `data/` and leave
artifacts there (see the reconcile caveat under `scrape.mjs` below).

Open http://127.0.0.1:8787/workos.html in a browser.

Env vars (see `.env.example`): `HOST`, `PORT`, `LOG_LEVEL`, `CLAUDE_BIN`,
`CLAUDE_TIMEOUT_MS` (default 180000), `CLAUDE_REVIEW_TIMEOUT_MS` (the CV
screen review's own budget, default 360000 — it reads the whole corpus and
rewrites the CV, so it is the heaviest call; a timeout there only skips the
review and keeps the draft), `SCRAPE_CONCURRENCY` (default 3). Nothing
loads `.env` automatically — export them or prefix the command.

The frontend stays Babel-in-browser — no build step. The backend is plain
Node (Fastify), so editing any `server/**/*.mjs` requires a restart.

**Prerequisites the runtime assumes** (not just dev-time):

- Node ≥ 20.
- Anthropic `claude` CLI on `PATH` — `server/claude.mjs` spawns
  `claude -p --dangerously-skip-permissions` for every LLM call (extract,
  generate, fit). Without it, scrape/generate/fit all fail at runtime, not
  at startup.
- Playwright Chromium installed via `npx playwright install chromium` —
  used for both scraping and PDF rendering.

**LinkedIn scraping** no longer needs a sign-in for most jobs:
`fetchPosting` detects LinkedIn URLs (`linkedInJobId`) and first loads the
auth-free **guest fragment** `…/jobs-guest/jobs/api/jobPosting/{id}`, which
returns the full JD as static HTML. It only falls back to the live (often
auth-walled) page if the guest fragment is empty.

The one-time headed sign-in remains as a rarely-needed deep fallback:

```sh
curl -X POST http://127.0.0.1:8787/api/scrape/open-browser
```

Opens a non-headless Chromium against `data/.browser-profile/`; log in
once, close the window, subsequent scrapes reuse the cookie. If a scrape
still returns insufficient text, the wizard falls back to a manual
JD-paste path that feeds the extractor directly.

## Architecture (the big picture)

This is a single-user local desktop app. **Two halves**: a static React
SPA loaded by `workos.html`, and a Node backend in `server/`.
Fastify serves both — same origin — so the SPA `fetch()`es `/api/*`.

```
workos.html
       └── src/*.jsx (loaded in order, all globals)
                  ↓ fetch()
http://127.0.0.1:8787 ──── Fastify ──── server/routes/*.mjs
                                        server/{store,scrape,tailor,pdf,...}.mjs
                                                ↓
                                        data/ (file-per-entity)
                                        + child `claude -p` for LLM work
                                        + Playwright for scraping + PDF
```

### Frontend (src/)

Files load in this order from the HTML — they share one global scope after
Babel inlines them, which is why each file uses renamed hook aliases
(`useStateA, useStateB, useStateD, useStateE, useStateG, useStateK, useStateM,
useStateP, useStateW`). New files pick an unused suffix.

Actual `<script>` order in `workos.html`: `icons` → `tweaks-panel` (repo
root) → `data` → `diff` → `board` → `gen-tray` → `wizard` → `candidates` →
`debug` → `prompt-map` → `editor` → `profile-logs-export` → `app`. A file can only use
another file's globals at call time, not at load time, unless that file is
loaded earlier.

- `icons.jsx` — Lucide-style SVG set
- `data.jsx` — `SEED()`, `loadState()` (async, fetches `/api/state`),
  `saveState()` (no-op; persistence is per-action), `apiFetch(path, opts)`,
  and `isActiveGen(app)` (true while a background generation is
  queued/running/failed — see "Background generation" below)
- `diff.jsx` — `parseDiff` for `[+ … +]` markers. Still imported by older
  code paths; the editor (Phase 14) no longer surfaces a diff UI.
- `board.jsx`, `wizard.jsx`, `candidates.jsx`, `debug.jsx`, `prompt-map.jsx`, `editor.jsx`,
  `gen-tray.jsx`, `profile-logs-export.jsx` — pages/widgets.
  **`editor.jsx` is post-Phase-14**: no diff UI and no version history.
  Fields are always editable and every keystroke autosaves via debounced
  `PATCH /api/docs/:id`; any edit clears `approvedAt`. LLM rewrites are
  **scoped**: a shared `RegenerateBar` (optional feedback text) calls the
  narrow `POST /api/docs/:id/regenerate-{summary,experience,project,skills}`
  endpoints for CV pieces, `/regenerate` for the whole cover letter, and
  `/regenerate-referral-answer`. The editor also has Email and LinkedIn
  tabs (recruiter contact form + `POST /api/apps/:id/generate-{email,linkedin-message}`)
  and referral-question docs (`/api/apps/:id/referral-questions`).
  `wizard.jsx` no longer polls the generate job — its "Draft" button is
  fire-and-forget (`POST /api/generate` → `START_GEN` → back to the board).
  `gen-tray.jsx` is the docked progress tray for background generations.
- `app.jsx` — root, reducer, hash router. **Per-action persistence lives
  here** in `dispatchAndPersist` — it intercepts mutating actions and
  fires the matching API call. Also hosts the **global generation poller**
  (`GET /api/generations` while any run is queued/running) and renders
  `<GenerationTray/>` in the shell so runs survive route changes.

`tweaks-panel.jsx` (at the **repo root**, not under `src/`; it loads second,
right after `icons.jsx`, so it shares the global scope too) is a separate
prototype-tuning shell with its own host-postMessage protocol — don't
break the `EDITMODE-BEGIN` sentinels or the listener-then-announce
ordering (see file comment).

### Backend (server/)

- `index.mjs` — Fastify entry, mounts routes, serves repo root + `/exports/`
- `store.mjs` — file persistence; `assembleState()` returns the full
  reducer-shaped state for `/api/state`. Also owns `appendVersion()` —
  versions are still appended on generation, even though the editor no
  longer reads them.
- `ids.mjs` — id minting (`newAppId`, `newCvDocId`, `newClDocId`,
  `newVersionId`, `newLogId`, `newJobId`). Match these helpers when
  creating server-side ids so the frontend reducer needs no special-case.
- `claude.mjs` — `claudeOneShot({systemPromptFile, userMessage, expectJson})`
  spawns `claude -p` in lean mode with the prompt as the system prompt
  (see "Lean LLM calls" below). JSON output is wrapped in
  `<<<JSON>>>…<<</JSON>>>` sentinels for robust parsing. A prompt line that
  is exactly `{{include: other.md}}` is expanded by `resolvePromptFile`
  (expanded copy cached in the OS temp dir).
- `scrape.mjs` — Playwright over **one shared** `launchPersistentContext`
  (`getContext`, lazy) with a **page per scrape** so multiple scrapes run
  concurrently without contending on the profile-dir lock; a `withSlot`
  semaphore caps it (`SCRAPE_CONCURRENCY`, default 3). `fetchPosting(url,
  onStart)` tries the LinkedIn **guest job-posting fragment** first
  (`linkedInJobId` → `jobs-guest/...`, no auth) via the shared `loadAndRead`,
  then the live page, then surfaces `InsufficientContent` → manual JD-paste.
  `openBrowserForSignIn` calls `closeSharedContext()` first (the headed
  browser needs the profile lock). Scrape jobs are tagged `kind:"scrape"` so
  they surface in the queue (see "Scrape queue" below).
  **Caveat:** booting a second server against the same `data/` while the
  primary is mid-generation will mark its runs `failed` via the boot-time
  `reconcileOrphanedGenerations` — avoid running `npm run smoke`/extra
  servers during live use.
- `tailor.mjs` — `startGenerateJob()` writes a **placeholder application +
  empty docs** to disk up front (carrying `genStatus` + the inputs needed to
  retry), returns `{jobId, appId, app}`, then runs CV → screen review in
  the background (see "Current drafting flow"), advancing `genStatus` on disk per stage and clearing it on
  success (or `state:"failed"` on error). Pass `appId` to re-run in place
  (retry). Also defines the server-side marker-strip. See "Background
  generation" below.
- `brief.mjs` — the **positioning brief**: JD ask, company summary and 4
  positioning options the user picks from (see "Positioning" below).
- `fit.mjs` — fit-score evaluator. Runs `claude -p` against
  `prompts/evaluate-fit.md` with posting + profile + (optional) experience
  corpus. Wired into the generate flow (post-drafting) and exposed via
  `POST /api/apps/:id/recompute-fit`.
- `render.mjs` + `pdf.mjs` — doc → HTML (with `[+ … +]` stripped via
  `render.mjs`'s `stripMarkers`) → Playwright PDF with ATS-safe character
  normalization. `stripMarkers` is also called from `routes/docs.mjs` on
  every PATCH so saved content never contains markers. **`render.mjs` has a
  browser-side twin at `templates/render.js`** (consumed by
  `templates/preview-{cv,cl}.html`) — both produce the same HTML from the
  same `cv-template.html` / `cl-template.html`. If you change output HTML,
  placeholder substitution, or marker-stripping in one, mirror it in the
  other or previews and PDFs diverge.
- `jdfile.mjs` — extracts text from locally-uploaded JD files (`.txt`,
  `.md`, `.pdf` via `pdf-parse`, `.docx` via `mammoth`) and feeds the same
  `extractPosting` pipeline as scrape + manual paste. Used by
  `POST /api/scrape/file`.
- `jobs.mjs` — in-memory `Map<jobId, …>` for async work; **not persisted**.
  Still the live progress cache for scrape + generate (and what
  `/api/jobs/:id` + `npm run smoke` read), but for generation the durable
  truth is the app record's `genStatus`, not this map.
- `routes/{state,profile,experience,apps,docs,logs,scrape,generate,generations,filters,candidates,traces}.mjs`
  — one file per resource; thin handlers calling into the modules above.
  `routes/scrape.mjs` exposes three JD-ingest paths — `POST /api/scrape`
  (URL), `/api/scrape/manual` (pasted text), `/api/scrape/file` (upload) —
  plus `/api/scrape/open-browser` for the one-time LinkedIn sign-in.
  `routes/generations.mjs` is the progress-tray API: `GET /api/generations`
  (active+failed runs), `POST /api/generations/:appId/{retry,dismiss}`.
- `dedupe.mjs` — one posting = one application. `jobKey(url)` collapses
  LinkedIn URLs to their job id, else host+path (query ignored).
  `POST /api/scrape` returns **409** if the key matches any application (any
  stage, incl. in-flight/failed generations) or a live scrape-queue row;
  `/api/scrape/manual` and `/api/generate` check applications only (the
  posting being drafted is still its own queue row). The wizard renders the
  409 as a "Duplicate — not added" notice. Retry/regenerate run in place and
  are unaffected.
- `routes/filters.mjs` — board filters persisted as one blob in
  `data/filters.json` (last PUT wins).
  The filter UI lives only on the applications list page, in its toolbar
  (`BoardFilterBar` in `app.jsx`): search, Stage, Role type and a
  "More filters" popover (company stage, headcount, fit, location,
  salary, source), each option with a faceted count. The sidebar is
  navigation only.
- `server/prompts/*.md` — the LLM system prompts, resolved relative to
  `server/` via `__dirname`. Besides extract/generate-cv/generate-cl/
  evaluate-fit there are `review-cv` + `product-signals` (see "Signal-led
  CV pipeline"), `regenerate-cv-section`, `generate-email`,
  `generate-linkedin-message`, `generate-referral-question` (all called
  from `tailor.mjs`), `positioning-brief` (`brief.mjs`), `cv-summary-rules`
  (the About/Summary rules, included by both `generate-cv` and
  `regenerate-cv-section`: edit them there only, so first generation and
  "Regenerate summary" stay identical) and `enrich-company` (used only by
  `scripts/enrich-companies.mjs`).

### Data on disk (`data/`, gitignored)

- `profile.yml` — short, structured single source of truth for the user's
  professional context. Hand-editable YAML; the LLM sees this first.
  `traits: [{id, name, meaning, evidence: [{where, story}]}]` is the
  trait bank (Profile → "Traits & values"). Every prompt gets the profile
  through `withoutTraits()` and the traits as a separate block
  (`pushTraitsBlock` in `tailor.mjs`). The CL argues fit from traits matched
  to the JD. The CV uses them **only in the Summary/About** (full generation
  and `regenerateCvSummary`, via `forCvSummary`), blending them with
  quantified achievements; Experience/Projects/Skills stay achievement-only.
- `experience/` — the deep professional corpus. Git-tracked (one of the two
  `data/` paths that are, the other being `profile.yml`); created empty on a
  truly fresh setup, otherwise it comes with the repo. Two layers:
    - `experience/manifest.json` — `{experiences: {slug: {company, role, duration, topics, fileIndex}}, slugs[]}`
    - `experience/{slug}/{overview,case-study,projects,metrics,skills,challenges,team-and-scope,tools-and-stack}.md`
      — 8 markdown files per employer
    - `experience/pre_inc42.md` — broader career narrative
  Edited in-app via the slide-over in Profile → Work experience; debounced
  autosave through `/api/experience`. The Review & draft screen's "What the CV is
  written from" section includes/excludes whole employers from the LLM prompt.
- `applications/{id}.json` — one file per app; includes
  `approvals: {cv, cl}` pointing at the most recent approved PDF and a
  cached `fit` score from `server/fit.mjs`. While a background generation is
  in flight the record also carries `genStatus: {state, stage, progress,
  jobId, error, startedAt, inputs}` — `null`/absent once it completes (see
  "Background generation").
- `documents/{id}.json` — one per doc. Ids are deterministic per app
  (`doc_cv_`, `doc_cl_`, `doc_email_`, `doc_li_` + appId) except
  referral-question docs (`doc_rq_{appId}_{rand}`, many per app); see `ids.mjs`. Top-level `body` / `sections`
  hold the live, always-editable content. `versions[]` is still appended
  on generation (snapshots include full content), but Phase 14 removed the
  editor's restore / accept-reject UI. `approvedAt` is cleared on any
  PATCH and reset on approve.
- `postings/{appId}.json` — scraped JD cache
- `logs.jsonl` — append-only newest-last on disk; reversed on read.
  Restorable entries carry `inverse: {kind, payload}` so
  `POST /api/logs/:id/revert` can roll the change back.
  All writes go through `store.mjs`'s log lock. Bursty edits use
  `appendOrMergeLog` with a `mergeKey` (`doc:{docId}`, `meta:{appId}:{fields}`,
  `recruiter:{appId}`): a repeat within 10 minutes replaces the newest line
  instead of adding one, keeping the oldest `inverse` so Revert undoes the
  whole session. Only lines carrying a `mergeKey` can ever be rewritten.
  Kinds: edit, snapshot, generate, create, scrape, submit, export, profile,
  plus `candidate` (added / dismissed / drafted; entries carry `candidateId`),
  `fit` (scored on draft, recomputed) and `error` (draft failed or
  interrupted by a restart). Stage moves are logged by the server only.
- `exports/{appId}/cv.pdf` — approved CV PDF (fixed path, overwritten
  on each approve); never auto-deleted by app code. Only the CV is approved
  to PDF: `POST /api/docs/:id/approve` returns 400 for any other doc, and the
  editor's cover-letter tab offers "Copy cover letter" instead. Older
  `cl.pdf` files and `approvals.cl` records are left as they are.
- `.browser-profile/` — Playwright's persistent user-data dir for LinkedIn
  sign-in (one-shot via `POST /api/scrape/open-browser`)

### Background generation (concurrent, durable)

Generation runs in the background so the user can fire off several at once and
keep working. The **application record on disk is the source of truth** for a
run (its `genStatus`); the in-memory `jobs.mjs` map is just a live progress
cache.

- `POST /api/generate` persists a placeholder app + empty docs synchronously
  and returns `{jobId, appId, app}` immediately; the LLM pipeline runs after.
- **Concurrency is intentionally unbounded** — each run spawns its own
  `claude -p` chain (no queue/cap). Each job owns its own `appId` file, so
  parallel runs never race on disk. A cap, if ever needed, goes in
  `startGenerateJob`.
- The frontend treats `state.applications` as one list, two views keyed off
  `isActiveGen`: the **board hides** queued/running/failed apps; the
  **progress tray** (`gen-tray.jsx`) shows them. The App-root poller advances
  them and, on completion, swaps the placeholder for the real app + docs
  (`GEN_DONE`). Lives at the root so it survives navigation; re-arms on
  refresh after `HYDRATE`.
- **Durability:** survives refresh (disk + `/api/state`) and server restart —
  `index.mjs` calls `reconcileOrphanedGenerations()` on boot to flip any
  still-`running`/`queued` app to `failed` (with saved `inputs`), surfaced in
  the tray as **Retry** (`/retry`, re-runs in place) / **Dismiss**
  (`/dismiss`, deletes). Cancelling a *running* run is not supported (no child
  PID tracking).
- `scripts/test-gen.mjs` covers this surface end-to-end (placeholder →
  listing → completion → restart reconcile → retry/dismiss) with a tiny
  context mask so the LLM calls finish fast.

### Three-step pipeline (19 Dec 2026) — read this first

This replaces the flow described in "Positioning (the user chooses…)",
"Signal-led CV pipeline" and "Current drafting flow" below wherever they
disagree. After the fetch there are three steps; the user no longer picks an
angle, the CV writer decides the pitch.

1. **Read + Fit** (automatic after a scrape; `brief.mjs`). Three calls shown
   as one step:
   - `extract-posting.md` (unchanged) so the candidate appears at once.
   - `job-read.md` (`buildBrief`; replaced `positioning-brief.md`, which is in
     the backup folder): company, `ask` (now with `newBet`: what the role is
     meant to change), 4 signals, `match` (requirement → met/partial/gap with
     evidence), `keywords` (12-18 ATS terms, each `claimable` or not), `fit`,
     and `questions` (3, each `{id, question, why, options, scopeHint}`; see
     "Questions as the way the context grows"). No positioning `options`. Reads the resume playbook so it never re-asks. `normalizeBrief`
     guarantees at least 2 questions (fallbacks in code). `briefIsCurrent` =
     signals + fit + questions; older briefs are rebuilt on open (ensure-brief).
   - `company-lookup.md` (`buildLookup`): the only call launched with a tool
     (`claudeOneShot({tools: "WebSearch"})` → `--tools WebSearch`). It gets the
     company, title and JD and nothing about the candidate. Saved as
     `candidate.lookup = {state, data}` and copied to `app.companyLookup` at
     draft. **Display only: never sent to the CV writer** (the user's rule: the
     CV is argued from the posting alone). `POST /api/candidates/:id/lookup`
     reruns it. Candidate saves go through `patchCandidate` (serialised per
     candidate) because the read and the lookup finish independently.
2. **You decide and answer.** Review & draft (`ReviewDraftScreen`) shows, in
   order: fit + ask, "Where you stand" (`MatchAndKeywords`), "Before you
   apply" (`CompanyLookup`), then the questions (`DraftQuestions`). **Drafting
   is disabled until every question is answered** (also enforced in
   `POST /api/generate`, 400 `field: "questions"`; skipped for
   `skipCvTailoring`). The user asked for this to be mandatory until they say
   otherwise. Each answer has a scope: `job`, `always` or `fact`. Sent as
   `contextMask.answers`; `always`/`fact` answers are appended to the
   **resume playbook** (`playbook.mjs`, `data/playbook.json`, git-tracked,
   `GET/PUT /api/playbook`, Profile → "Resume playbook"). The playbook is
   seeded with the user's standing rules (recent two roles carry the CV,
   older roles for very high overlap or traits; qualitative Summary with 1-2
   numbers; outcome-first; ATS coverage; best pitch possible).
3. **Positioning + CV** (`generate-cv.md`, one call). Part A decides the
   pitch (name the hire, take stock, three angles, choose, plan); Part B
   writes to it. The message gets `## Job read` (`pushJobReadBlock`: no
   positioning, nothing from the lookup), `## Your answers…`,
   `## Resume playbook`, and on a regenerate the previous pitch + the user's
   instructions. Output adds `positioning` (hire, pitch, identity, lead,
   support, why, 2 `considered`, assumptions) → `normalizePositioning` →
   saved as `contextMask.brief.chosen` and `app.cvPositioning`.
   `pushBriefBlock` prints `chosen` as CHOSEN POSITIONING / LEAD STORY, so the
   review, section rewrites and the cover letter follow it. Summary rules
   changed (`cv-summary-rules.md`): 55-80 words, opens with who I am and why I
   fit, **at most two numbers**. Bullets: one outcome, at most two numbers.
   Every claimable keyword appears once in the JD's spelling (Skills first,
   rows up to 10). The legacy manual modes and the `[+ … +]` marker rules are
   gone from this prompt. Corpus tiers (`fullDetailSlugs`): full for the two
   most recent roles + any employer that is a signal's proof or in the pitch.
4. **Screen review** (`review-cv.md`): also checks the page delivers the
   pitch, the new Summary rules, the playbook and answers, and keywords.
   `keywordCoverage` (code, whole-term match) is passed in and saved as
   `cvReview.keywords = {draft, final}`. Gates unchanged.

**Questions as the way the context grows (24 Dec 2026).** The user answers
three questions per application on purpose: each answer adds experience the
files did not have, and the next job's questions start from it. So questions
are never marked "already answered" or skipped, and there are always three.
- `prompts/question-rules.md` is the one definition (included by
  `job-read.md` Part 6 and `refresh-questions.md`): exactly 3, at least two
  about experience (`fact`), never what the playbook or files already cover,
  no "what does the fit score miss" question (dropped at the user's request),
  and `options` are 3-4 **detailed first-person suggested answers** (1-2
  sentences, bracketed blanks instead of invented numbers, one honest "No, the
  closest is …"). The screen shows them one per row; picking one fills the
  answer box for editing.
- Questions saved with an earlier read go stale as the playbook grows.
  `brief.mjs#questionsStale` compares `brief.questionsAt || generatedAt` with
  the newest non-seed playbook entry. `ensure-brief` returns
  `questionsStale`; the Review & draft screen then calls
  `POST /api/candidates/:id/refresh-questions` (`refreshQuestions`,
  `refresh-questions.md`), also behind its "New questions" button. That call
  gets the saved job read, the profile's roles and the playbook, **not** the
  corpus, and replaces only `questions` (+ `questionsAt`): fit, match,
  keywords and lookup are untouched. Measured: ~14k tokens in, ~30 s, against
  ~63k and 2+ min for a full read.
- `scripts/refresh-questions.mjs --min-fit 80 [--dry-run]` does the same in
  bulk for stale candidates above a fit score. A bulk run goes stale again
  after the next answers, which is why the default is refresh-on-open.
- Pre-change copies: `.workos-backup/2026-12-24-pre-question-refresh/`.

**Fuller CV (20 Dec 2026, after the first real drafts read as thin):** the
length target is now 620-720 words (two full pages; under 600 is too short,
and the reviewer must add outcomes rather than leave it there: it trims
numbers, not bullets), 5-6 bullets for the two most recent roles and 2-3 for
earlier ones, a 4-sentence 85-110 word Summary (still at most two numbers),
and Skills of 4-5 rows with 8-12 items each (true skills stay even when the
pitch plays them down). These numbers live in `generate-cv.md`,
`cv-summary-rules.md`, `review-cv.md` and `regenerate-cv-section.md`: change
them together. Total experience ("8+ years", whole years since the earliest
`profile.experience[].from`) is printed beside the Experience heading:
`render.mjs#totalExperienceLabel` → `tplProfile.totalExperience` →
`.sec-h-meta` (mirrored in `templates/render.js`; the editor shows it as a
chip via `cvTotalExperience`). A keyword the job read marked not claimable
becomes claimable at draft time when a "fact" answer or playbook fact states
it (`runGenerate`, `termIn`). Pre-change copies:
`.workos-backup/2026-12-20-pre-fuller-cv/`.

Editor: `PitchCard` (above the CV) shows the pitch, why, assumptions, ATS
count and the turned-down angles; `RegenerateModal` takes feedback and/or one
of those angles (sent as `positioningNotes`), with "Remember this for every
CV" → playbook rule. Know More: `FLOW` has `num` 1-3, `STEP_PARTS` holds the
two smaller step-1 prompts. Gen tray stage labels carry the step numbers.

Not verifiable from the session that built it: the real `claude -p` calls
(especially `--tools WebSearch`). Pre-change copies:
`.workos-backup/2026-12-19-pre-three-step/` (incl. `retired/positioning-brief.md`).

### Positioning (the user chooses, per application)

There is no auto-positioning in the UI. For every application a separate LLM
call (`prompts/positioning-brief.md`, `server/brief.mjs`) produces a **brief**:
what the company does (`company.what`, flagged `jd+general` when it uses
general knowledge), what the role asks for (`ask`: summary, mandate quote,
domain, user type, stage, 3 ranked must-haves, and `signals` — the 4 signals
this reader screens hardest for, each with the candidate's best proof and an
honest `strength` of strong/partial/gap; see "Signal-led CV pipeline") and
**4 positioning `options`** (title, pitch, lead story, support,
emphasise/downplay, covers, tradeoff). Stories come from any employer's
`overview/projects/metrics/case-study.md`.

- Built in the background right after a scrape, together with the fit score
  (see "Current drafting flow" below), or on demand: `POST /api/brief`,
  `POST /api/candidates/:id/brief`
  (wizard "Re-read JD") and `POST /api/apps/:id/brief` (editor Regenerate
  dialog, from the cached posting).
- `PositioningPicker` (defined in `wizard.jsx`, on `window`, also used by the
  editor's `RegenerateModal`) shows it. The user picks an option, adds their
  own instructions (`positioningNotes`), or picks "none" and writes their
  own; drafting is disabled until one of those is done. Sent as
  `contextMask = {positioning: "brief", brief: {...brief, selected}, positioningNotes}`
  (`selected` = option index, or `null` for own-instructions-only).
- Saved on the app's `contextMask`, so retry/regenerate/section-regenerate
  follow the same choice. `runGenerate` builds a brief (stage `positioning`)
  only when one is missing (legacy `auto` apps; own-instructions drafted
  before the brief finished) and then uses option 0 unless notes exist.
- Prompts get it as a `## Positioning brief` block (`pushPositioningBlocks`
  → `pushBriefBlock`): CHOSEN POSITIONING, LEAD STORY, supporting stories,
  Emphasise/Downplay, and the user's instructions, which override the rest.
  It is stripped from the raw context-mask JSON (`maskForPrompt`).
- Legacy manual modes (`enterprise`/`technical`/`operational`/`mixed`,
  `EMPHASIS_SLUG`) still work for old apps but are no longer offered in the UI.
- `evaluate-fit.md` still scores with its own archetype list; it does not
  read the brief.

### Signal-led CV pipeline (17 Dec 2026)

The CV is written to prove a fixed list of eight **signals** (outcome,
judgment, customer, ai, builder, systems, speed, leadership), not to hit a
keyword count. Reasoning and sources: `docs/pm-signals-research-2026-12.md`.

- `prompts/product-signals.md` is the one definition (signal, what counts as
  evidence, what does not, anti-signals). It is included by
  `positioning-brief`, `generate-cv`, `regenerate-cv-section` and
  `review-cv`. Edit it there only. Signal ids are also listed in
  `brief.mjs#SIGNAL_LABEL`, `debug.jsx#SIGNAL_NAMES` and
  `wizard.jsx#SIGNAL_TITLES`: adding or renaming a signal touches all four.
- **Brief:** `ask.signals` = the 4 signals this JD screens hardest for, each
  `{id, why, proof: {slug, story, proof} | null, strength: strong|partial|gap}`
  (`normalizeBrief`; absent on briefs built earlier, and everything tolerates
  that). `pushBriefBlock` prints them as "Signals this reader screens for".
  `PositioningPicker` shows them with their strength. The brief now also
  reads `case-study.md`.
- **`proven_signals` ledger (18 Dec 2026):** the brief scores signals only
  from the four corpus files (`overview/projects/metrics/case-study`) and is
  told to treat the profile as fit-score-only, so it was understating
  cross-employer evidence (e.g. leadership marked `partial`, customer contact
  shown only at one employer). `data/profile.yml` now carries a top-level
  `proven_signals:` list — the user's own first-person record of which signals
  their experience proves and at which employers. It is passed to the brief in
  the profile JSON (`buildBrief` sends the profile minus traits);
  `positioning-brief.md` treats it as evidence on a par with the corpus (its
  inputs list, the `proof`/`strength` rules and the Truthfulness rule all
  reference it) so a signal listed there is never `gap` and not capped at
  `partial` just because the corpus is thin. **This is the productised way to
  correct evaluations:** when a brief's "what you can prove" panel understates
  or misattributes the user's experience, append the real, user-stated facts
  to `proven_signals` (never invent numbers) and re-read the JD; no restart
  needed (profile and prompt are read fresh per brief). Signal ids match
  `product-signals.md`. Pre-change copies:
  `.workos-backup/2026-12-18-pre-proven-signals/`.
- **Signal breadth chips (18 Dec 2026):** the panel shows one proof per
  signal, which hid the cross-employer span. `buildBrief` now derives
  `provenAt` per signal from the ledger (`provenSignalsBySlug` parses the slug
  at the start of each `proven_signals[].where` entry; passed into
  `normalizeBrief`, which attaches `provenAt: [{slug, company}]`). `BriefAsk`
  (`src/wizard.jsx`) renders them as "Across …" chips under each signal (an
  unchecked employer is struck through). Derived from the ledger, not the
  model, so deterministic; older saved briefs just lack it. Changing
  `brief.mjs` needs a server restart. Pre-change copies:
  `.workos-backup/2026-12-18-pre-breadth/`.
- **CV draft** (`generate-cv.md`): plans where each signal is proven, writes
  result-then-cause bullets that must pass the outcome test, follows a length
  budget (about 520-620 words, recency-weighted bullets), a 3-sentence
  60-85 word Summary with no closing sentence about the company
  (`cv-summary-rules.md`), JD terms only where true, Projects only when they
  add proof. It also returns an `audit` object (never rendered).
- **Screen review** (`review-cv.md`, `tailor.mjs#reviewCv`, stage
  `reviewing-cv`): a second call reads the draft as recruiter + hiring
  manager, scores the signals, lists issues and returns corrected sections.
  **Code decides whether to use them**: `revisionProblem` rejects any change
  to the section list, the Experience entries or their role / org / when;
  `unverifiedNumbers` rejects a correction that introduces a number missing
  from profile + posting + corpus; `lockSkeleton` keeps Education and entry
  headers as drafted. On rejection or failure the first draft stands. The
  record (verdicts, scores, issues, gaps, number check, word counts, audit,
  `applied`, `reason`) is saved as `app.cvReview`, returned by
  `GET /api/traces/:scope` as `review`, and shown as the "CV screen review"
  card on Run History. Skipped for `skipCvTailoring`. Section-level
  regenerates are not reviewed.
- Not changed: the cover letter prompt, the fit score (still its own
  archetypes) and the CV template.
- Pre-change copies of every touched file: `.workos-backup/2026-12-17-pre-signals/`.

### Corpus trimming (18 Dec 2026)

The experience corpus was ~90% of every drafting call, so drafting no longer
sends every file to every step. Nothing on disk changes; it is all in
`tailor.mjs` (`fullDetailSlugs`, `tierCorpus`, `corpusForCl`, `corpusForFit`)
and applies only in brief mode (legacy manual modes still get everything).

- **Employer tiers:** with a chosen positioning option, employers are sent in
  full when the option's lead / supporting stories or a signal's proof come
  from them, plus the two most recent roles. Every other employer is sent as
  `overview.md` + `metrics.md` and labelled "short form" in the prompt. With
  own-instructions-only (no option picked) every employer stays full.
- **File types per step:** the cover letter (draft and regenerate) gets
  overview, case-study, challenges, metrics; the fit score (drafting and
  `recompute-fit`) gets overview, metrics, skills, projects. The CV and its
  screen review share the same tiered corpus with all 8 file types, so the
  review fact-checks against what the writer saw.
- `CORPUS_TRIM=off` restores send-everything. Measured on one application:
  message text 1.06M → 0.53M characters, same review verdicts, fit unchanged
  within run-to-run noise. Know More's step info panels describe it per step.
- Pre-change copies: `.workos-backup/2026-12-18-pre-corpus-trim/`.

### Lean LLM calls (18 Dec 2026)

- **Lean launch** (`claude.mjs#launchArgs`): every call is spawned with
  `--system-prompt-file` (our prompt replaces Claude Code's own system prompt
  instead of being appended), `--tools ""`, `--strict-mcp-config`,
  `--disable-slash-commands`, `--setting-sources user` and
  `--no-session-persistence`. Launched the default way, each call also
  carried Claude Code's tools, the user's MCP servers and skills and this
  file: ~51,000 tokens per call against ~750 lean (measured on a one-word
  call). Consequence: pipeline calls no longer see CLAUDE.md or user memory,
  so anything a prompt needs must be in the prompt or the message.
  `CLAUDE_LEAN=off` restores the old launch.
- **Measured tokens:** calls run with `--output-format json`; `readEnvelope`
  unwraps the answer and the trace stores `usage: {input, cacheRead, output}`.
  Run History shows measured tokens for these calls and a character-based
  estimate for older ones. Characters / 4 undercounts this content: the real
  ratio is nearer 2.7 characters per token.
- Pre-change copies: `.workos-backup/2026-12-18-pre-lean/`.

### Current drafting flow (18 Dec 2026, later the same day)

This replaces the older call order wherever another section still shows it.

1. **Scrape → extract** (`extract-posting.md`).
2. **Fit score + positioning in one call**, in the background right after the
   scrape (`toCandidate` → `attachBriefToCandidate` → `buildBrief`).
   `positioning-brief.md` has a "Part 4: fit score" and includes
   `fit-rubric.md`; the message also carries the profile without traits. The
   brief object gains `fit` (same shape as `fit.mjs` returns, via
   `normalizeFit`; `null` if the model omitted it). `GET /api/candidates`
   exposes `fit`, `fitVerdict`, `fitSummary`; candidate cards show them and
   can sort by "Best fit". `BRIEF_ON_SCRAPE=off` defers the call to first
   open. `POST /api/candidates/:id/ensure-brief` (called when a candidate is
   opened) builds it when missing, stale (left "running" over 6 minutes), or
   lacking signals or a fit score, which is how candidates from before this
   change get scored.
   - Eager Read + Fit runs through a **bounded, retrying queue** (`briefSlot` +
     `buildBriefRetry` in `brief.mjs`; `BRIEF_CONCURRENCY` default 2,
     `BRIEF_RETRIES` default 3). The old path fired one `claude -p` per
     candidate with no cap or retry, so a burst of scrapes tripped the usage
     limit and left briefs permanently `failed` (silent gaps in the list).
   - On boot, `rescoreStaleCandidates()` (from `index.mjs`, after `listen`)
     re-queues any candidate whose brief is `failed` or an orphaned `running`
     (>10 min), so the list self-heals after a restart or a past failure.
     `CANDIDATE_SELFHEAL=off` disables it. It does not touch `done` briefs.
3. **You pick the angle** (unchanged).
4. **Drafting = CV + screen review only** (`runGenerate`): stages
   `drafting-cv` → `reviewing-cv`. The application's `fit` / `fitBreakdown`
   come from `contextMask.brief.fit`; a regenerate with no fresh brief keeps
   the app's score; `evaluate-fit.md` runs during drafting (stage
   `evaluating-fit`) only when there is no score at all.
5. **Cover letter is on request only.** Drafting writes an empty letter doc
   for a new application and never touches an existing one (the placeholder
   step and `runGenerate` both keep a letter that has a body). The editor's
   cover-letter tab shows "Write cover letter" for an empty doc, which calls
   the existing `POST /api/docs/:id/regenerate`.
- `fit-rubric.md` is the one definition of the fit dimensions, included by
  `positioning-brief.md` and `evaluate-fit.md` (Recompute fit). The 0-100
  number and verdict are still computed in `fit.mjs`. Compensation is not a
  dimension (removed 18 Dec 2026: most postings don't state it): weights are
  cv_match 0.45, north_star 0.35, cultural 0.20, minus red_flags. The rubric
  and `fit.mjs#normalize` must carry the same weights. Scores stored before
  this keep their old value until recomputed.
- Measured on real runs: fit + positioning ≈ 58-60k tokens per candidate
  (was 53k + a separate 47k fit call), drafting ≈ 139k (CV 76k + review 63k),
  cover letter ≈ 50k only when asked for.
- `scripts/smoke.mjs` covers this flow, including writing a letter on
  request. Pre-change copies: `.workos-backup/2026-12-18-pre-merge-fit/`.

### Role type (Product / Deployment Strategist / Forward Deployed Engineer)

Every application has `roleType`: `"product"` (default), `"ds"` (Deployment
Strategist: client-embedded, business/product-minded, owns a client's AI
go-live) or `"fde"` (Forward Deployed Engineer: client-embedded, writes the
code, with a product lens). `server/role-type.mjs` owns the values and
helpers.

- **Detected** by the extractor (`extract-posting.md` → `posting.roleType`,
  with a title-only fallback `roleTypeFromTitle`). The user confirms or
  changes it under "Edit job details" on the Review & draft screen (which rebuilds the positioning
  options) or in the editor header (`RoleTypePicker`, in `board.jsx`).
- **Precedence:** `app.roleType` beats the cached posting's
  (`resolveRoleType` / `withRoleType`). Routes that reload a cached posting
  (`docs.mjs` loadRegenContext, recompute-fit, `/apps/:id/brief`) and
  `startGenerateJob` stamp it on, so every prompt reads it off the posting.
- **Lens:** `prompts/role-lens.md` (included by generate-cv, generate-cl,
  regenerate-cv-section, positioning-brief and evaluate-fit) says what each
  reader screens for and how to translate the corpus truthfully. Prompts also
  get a `## Role type` block (`pushRoleTypeBlock`). `product` changes nothing.
- A brief records the `roleType` it was built for; the editor's Regenerate
  dialog rebuilds a brief whose type no longer matches the app.
- **Applications list:** a Role type column (solid colour per type:
  `--role-*` tokens) and the Role type filter menu (`filters.roleTypes`).
  Apps with no `roleType` count as `product`.
- Emails and LinkedIn messages don't use the lens.

### Scrape queue and Candidates

The wizard's step 1 (`src/wizard.jsx`) is a **paste-and-queue**: each pasted
URL fires `POST /api/scrape` (fire-and-forget) and joins a list; up to 3
scrape at once. Automations add postings the same way.

- **In flight and failed rows** live in the in-memory jobs map
  (`GET /api/scrapes`, polled ~700 ms; lost on restart by design). Failed
  rows offer Retry / Paste-JD / Dismiss.
- **A finished scrape becomes a Candidate**: `scrape.mjs#toCandidate` writes
  `data/candidates/{cand_…}.json` = `{id, url, posting, fetchSource, brief,
  createdAt}`, marks the job consumed and builds the fit score + positioning
  brief in the background onto the file (`attachBriefToCandidate`).
  Candidates survive restarts.
- **Candidate page** (`src/candidates.jsx`, `#/candidates`): list with
  search and role-type tabs; the sidebar Pipeline rail shows a "Candidate"
  row (counted in "All stages"). `state.candidates` holds summaries, polled
  every 5 s by the App root (`GET /api/candidates`).
- **Review & draft** opens `#/candidates/:id`: `WizardPage` with
  `candidateId` shows the single Review & draft screen (see below), then
  `POST /api/generate` with `candidateId`, which deletes the candidate (it
  is an application now) and returns to the list. "Re-read JD" uses
  `POST /api/candidates/:id/brief`. Dismiss = `DELETE /api/candidates/:id`.
- Dedupe: `POST /api/scrape` also returns 409 for a URL already in
  Candidates.
- **Review & draft is one screen** (`ReviewDraftScreen` in `wizard.jsx`,
  18 Dec 2026; it replaced the Confirm job → Pick context → Generate steps
  and the stepper). Top, full width: the fit score (with a per-dimension
  breakdown) and the ask — company, role, must-haves, signals — reading
  across balanced columns (`FitSummary`, `BriefAsk` in `.rd-detail`). Below
  it, "Choose your angle": the 4 options as **concise** cards — title, a
  one-line pitch and which must-haves each covers, nothing more
  (`PositioningOptions`); the full option (lead story, emphasis, tradeoff)
  still rides to the drafter via the selected index, so those specifics are
  applied at draft time, not chosen here. **Angles are multi-select**
  (18 Dec 2026): the cards are checkboxes (keys 1-4 toggle), the user can
  combine several, and `contextMask.brief.selected` goes over the wire as
  `null` (none/own), a number (one angle, unchanged for old apps) or a sorted
  array (several). `brief.mjs` has `selectedOptions` (array; `selectedOption`
  returns the first for single-use sites) and `pushBriefBlock` emits a
  combined "COMBINE into one CV" block when more than one is chosen, telling
  the drafter to lead with the strongest and weave the rest. The editor's
  Regenerate modal shares this (seeds from the saved number/array). Then the instructions box and a
  collapsed "What the CV is written from" section (`ContextSection`:
  employers, projects, notes, skip tailoring). The posting's fields are behind "Edit job details"
  (`JobDetailsForm`; opens by itself when title or company is missing). A
  bar pinned to the bottom holds "Draft CV"; keys 1-4 pick an option and
  Cmd/Ctrl+Enter drafts. Delete is available here too. `PositioningPicker`
  (the editor's Regenerate dialog) stacks the same parts in one column, so a
  change to an option card or the ask shows in both places. Styles: `rd-*`
  in `app.css`. Pre-change copies: `.workos-backup/2026-12-18-pre-review-screen/`.

### Application page (23 Dec 2026)

`EditorPage` in `src/editor.jsx` is laid out by what the user needs first:

1. **The CV, as the finished page** (right, wide; the side panel is on the left via CSS `order`). `CvPreview` shows the same
   HTML the PDF is printed from: `POST /api/docs/:id/preview` renders the
   editor's in-memory `sections` with `render.mjs#renderCv` + `atsNormalize`
   (so it cannot drift from the PDF; the browser twin `templates/render.js` is
   not used here). It sits in an iframe scaled to the pane. An Edit / View
   toggle (Edit, the existing `CVEditor`, is the default) switches between them; Approve / Open PDF and
   Regenerate are in the same bar. `PitchCard compact` is a one-line strip
   (screen verdict, ATS keywords, pitch) that expands on "Why this pitch".
   `CVEditor` is compact (24 Dec 2026, `cvx-*` styles): fields have no box
   until hovered or focused, text areas grow with their text (CSS
   `field-sizing: content`), role / organisation / dates share one line, row
   tools (move, remove) appear in the page's right margin on hover or focus,
   and each `RegenerateBar compact` is a text button that opens its feedback
   box in place. The same handlers and endpoints as before.
   **Refine with Gemini (24 Dec 2026).** Beside every Regenerate button
   (`RegenerateBar onRefine`; also on the cover letter) a second button sends
   ONE part to Google's Gemini for better writing: `POST /api/docs/:id/refine`
   `{part: summary|experience|project|skills|letter, entryIndex?, rowIndex?,
   feedback?}` → `gemini.mjs#refineWithGemini` with `prompts/refine-gemini.md`
   (brief by design, modelled on how the user used the Gemini app: it refines
   **positioning and wording only**, the content is Claude's; editable on
   Know More). **Default for the About only (user's rule, 24 Dec 2026):**
   every draft ends with stage `refining-about` (`tailor.mjs#runGenerate`,
   after the screen review) and "Regenerate summary" does the same:
   `gemini.mjs#refineAbout` replaces the About with Gemini's **"tight,
   high-impact" version, always that one** (no picker). Never fatal: on a
   Gemini error, a new number or a dropped screening keyword the drafted
   About stands; the outcome is saved as `app.aboutRefine = {applied, reason,
   read, adjustments, before}` and shown in the `PitchCard` strip.
   `GEMINI_ABOUT=off` disables it. **Do not make Gemini the default for any
   other part**: roles, projects, skills and the letter are button-only.
   Gemini gets the posting, the pitch (`app.cvPositioning`), claimable
   keywords, playbook rules and the whole CV, and **never the corpus, profile
   or contact details**. Code enforces truthfulness: a number not already in
   the part rejects the result (`newNumbers`), a role keeps its header and
   bullet count, Skills keep their labels and any item not already present is
   dropped. Saved through `writeRegeneratedDoc` (Change log → Revert), traced
   like any call (step "Refine with Gemini"). Key: `GEMINI_API_KEY` or the
   gitignored `data/.gemini-key`; models: `GEMINI_MODEL` list tried in order
   (default `gemini-pro-latest`, then `gemini-flash-latest`).
2. **Job posting** is the default tab of the sticky side panel (`ap-side`),
   so the JD reads beside the CV. Next to it is **Company** (`CompanyPane`,
   24 Dec 2026): industry, stage, size band, HQ, founded, funding, website,
   then the saved web lookup (`app.companyLookup`). Role type and
   `CompanyEditPanel` are behind its "Edit details and role type".
   **Company facts are extracted from the posting text** (`extract-posting.md`)
   plus the web lookup. There is NO automated LinkedIn company-page fetch:
   the 19 Dec 2026 backfill was a one-time manual run through the user's
   Chrome session, and the app's own browser profile is not signed in
   (LinkedIn answers 999 / authwall). `companyFounded` is carried onto the
   application at draft time since 24 Dec 2026.
3. **Written while applying**: Cover letter, Email, LinkedIn, Answers (the
   referral-question docs) are the other side tabs; a green dot marks the ones
   that have content. Their panes are the same components as before.
- **How it was sent (`app.submissions`, 23 Dec 2026).** "Mark Submitted" no
  longer moves the stage directly: it opens `SubmissionModal`, which records
  each route used (`portal`, `linkedin`, `email`, `referral`, `other`; one
  entry per method and person, with contact, date, note and an `outcome` of
  sent / replied / referred / no-reply / failed). Saving calls
  `POST /api/apps/:id/submissions` with `markSubmitted`, which moves the stage
  and writes the `submit` log entry server-side; the reducer only gets
  `REPLACE_APP`. The Submissions side tab (`SubmissionsPane`) lists entries,
  edits the outcome (`PATCH …/submissions/:sid`), removes one (`DELETE`) and
  logs more without changing the stage. Applications submitted before this
  were backfilled with one `portal` entry dated `submittedAt` and
  `backfilled: true` (shown as "assumed").
- While a draft is in flight the page says so and the CV appears by itself on
  `GEN_DONE`. The App root also shows a "CV ready · Open CV" notice
  (`readyCvs`, `.ready-stack`) when a draft finishes elsewhere, and a progress
  tray row opens its application. Styles: `ap-*`. Pre-change copies:
  `.workos-backup/2026-12-23-pre-app-page/`.

### Know More and Run History (LLM call tracing)

Every `claude -p` call is recorded so the user can review prompts and
outputs step by step. Two sidebar pages, both in `src/debug.jsx`:
**Run History** (`#/runs[/:scope]`, the recorded calls) and **Know More**
(`#/know`, see below). Until 18 Dec 2026 they were one page, "Pipeline debug";
old `#/debug…` links are redirected by `parseRoute` in `app.jsx`.

- `claude.mjs#claudeOneShot` calls `trace.mjs#recordCall` after every call
  (success or failure): prompt name, expanded system prompt (stored once per
  content hash in `data/traces/prompts/{sha}.md`), the exact user message, raw
  output, stderr/error, timing. Recording never throws into the pipeline.
- Calls are filed per **scope** in `data/traces/{scope}.jsonl` using
  AsyncLocalStorage, so call sites pass nothing:
    - API requests: the `onRequest` hook in `index.mjs` takes the `app_`/`cand_`
      id from the URL and names the run after the route (`routeRunLabel`).
    - Scrape extraction runs under `job_{jobId}`; `toCandidate` moves it onto
      the candidate, whose positioning options are traced there too.
    - Each drafting run (`startGenerateJob`) is one run, keyed by its jobId.
    - Drafting a candidate (`POST /api/generate` with `candidateId`) moves the
      candidate's trace onto the new application (`copyTrace`), so an app reads
      extract → positioning → cover letter → CV → CV screen review → fit, then
      later rewrites.
- Clearing: `DELETE /api/traces` (everything, plus prompt snapshots) and
  `DELETE /api/traces/:scope` (one record), behind "Clear history" and "Clear
  this record" on Run History. Not revertable; the Change log notes it.
- API: `GET /api/traces` (scopes), `GET /api/traces/:scope`,
  `GET /api/trace-prompts/:sha`, `GET /api/prompts` (live prompt library with
  includes expanded). Know More's step info panels (`PIPELINE` in
  `debug.jsx`) describes what each step reads: keep it in step with
  scrape/brief/tailor/fit when those change.
- **Know More is one page with two views** (`src/prompt-map.jsx`,
  `KnowMorePage`). *Workflow* (default, `#/know`): the steps as cards joined
  by arrows (`FLOW` / `ON_REQUEST`, plain-language wording, an info button per
  step fed from `PIPELINE` in `debug.jsx`). Picking an LLM step opens
  *Thought Process* (`#/know?tab=thought&step=id`): the steps shrink to a
  strip of pills in the header, and below it the step's prompt file is a tree
  (`parsePromptTree`: `##`/`###`/`####` headings, bold-led paragraphs and
  numbered items as "rule" leaves, `{{include}}` lines as links to the shared
  file) with an editor for the selected node. Saving rewrites only that
  node's line span through `PUT /api/prompts/:name`. The text pane defaults
  to `FriendlyEditor` (formatted blocks; click a block to edit just that
  block, so untouched blocks keep their exact source; a Markdown toggle shows
  the raw text). A new step or prompt
  needs an entry in `FLOW`/`ON_REQUEST` as well as `PIPELINE`. The separate
  "Step details" and "Prompt files" views were removed on 18 Dec 2026
  (`GET /api/prompts` still serves the tree); old `?tab=prompts&prompt=name`
  links open the step that uses that prompt.
- **Prompts are editable** in Know More's Thought Process view: `PUT /api/prompts/:name`
  overwrites `server/prompts/{name}.md` (no restart: every call re-reads the
  file). Saves within 10 minutes merge into one Change log entry with inverse
  kind `prompt-replace` (Revert restores the pre-edit text). Includes are
  edited as their own files.
- Only calls made since tracing shipped (17 Dec 2026) are recorded. A call is
  ~100 KB (the corpus is in every message), so `data/traces/` grows; it is
  safe to delete.

### Key conventions

- Reducer is pure; side effects live in `dispatchAndPersist` and individual
  page handlers (e.g. `handleApprove` in `editor.jsx`).
- `versions[]` is append-only and carries full content snapshots; no version
  is ever rewritten. Post-Phase-14 there is no UI to restore from them,
  but generation still appends.
- `[+ tailored phrase +]` markers remain the generation convention — the
  LLM emits them so a future diff UI could light up tailored phrases — but
  the editor never shows them: `routes/docs.mjs` calls
  `render.mjs#stripMarkers` on every PATCH, and `pdf.mjs` strips again at
  render time.
- `data/` is runtime state and gitignored, EXCEPT `data/profile.yml` and
  `data/experience/`, which git tracks as the durable source of truth (there
  is no `seed/` anymore — retired 19 Dec 2026). There is no in-app reset: the
  "Reset everything" button, the frontend `resetState`/`RESET` action and the
  `DELETE /api/state` endpoint (+ `store.mjs#wipeAll`) were all removed
  (19 Dec 2026). A wipe, if ever needed, is done by hand.
- Inverse log kinds currently handled by `POST /api/logs/:id/revert`:
    - `stage-move` — board column move (`routes/apps.mjs`)
    - `profile-replace` — full profile PUT (`routes/profile.mjs`)
    - `doc-content-replace` — direct editor PATCH (`routes/docs.mjs`)
    - `experience-replace` — corpus-file edit (`routes/experience.mjs`)
    - `company-meta-edit` — company metadata / recruiter PATCH (`routes/apps.mjs`)
    - `candidate-restore` — dismissed candidate (`routes/candidates.mjs`)
    - `prompt-replace` — prompt file edited on Know More (`routes/traces.mjs`)
    - `doc-restore` — legacy, pre-Phase-14 log entries only
  When adding a new restorable mutation, mint a matching inverse kind and
  handle it in `routes/logs.mjs`.

## Utility scripts

- `scripts/smoke.mjs` (`npm run smoke`) — boots the server, drives an
  end-to-end manual-paste scrape → generate → approve cycle, asserts
  artifacts on disk.
- `scripts/reapprove-all.mjs` — one-shot: re-approves every already-approved
  CV across `data/applications/*.json` against the live server so they
  pick up template changes. Requires the server already running on 8787.
- `scripts/test-gen.mjs` — boots its own server and tests background
  generation (see that section).
- `scripts/enrich-companies.mjs [--force]` — backfills company metadata
  (`companyStage`, `companyHeadcount`, …) from cached postings, PATCHing via
  the live server so each change is logged and revertable. Both this and
  `reapprove-all` honor `BASE` (default `http://127.0.0.1:8787`).

## Style

- `styles/tokens.css` is the source of truth for colors, type, spacing.
  `app.css` consumes tokens only — no hardcoded hex/px in component CSS.
- Density toggle is `body[data-density=...]` driven by
  `state.settings.density`.
