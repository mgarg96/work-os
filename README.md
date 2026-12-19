# customprofile.work

A local single-user job-application tailoring tool. Paste a job URL → scrape it
→ tailor a CV and cover letter against your locally-stored profile → refine
the drafts → approve → render PDFs → track on a Kanban board.

Everything runs on your machine. No login. No data leaves the laptop.

## Prerequisites

- Node.js ≥ 20
- Anthropic [Claude Code](https://docs.anthropic.com/claude/docs/claude-code) CLI on `PATH` (`which claude`)
- ~500 MB of disk for Playwright's bundled Chromium

## Setup

```sh
npm install
npx playwright install chromium
npm run dev
```

Then open http://127.0.0.1:8787/workos.html.

`Ctrl-C` stops the server. State is preserved on disk.

## What lives where

```
customprofile.work/
├── workos.html                   # SPA entry (Babel-in-browser)
├── src/*.jsx                     # React frontend
├── styles/                       # tokens.css + app.css
├── tweaks-panel.jsx              # prototype-tuning panel
├── server/                       # Fastify backend
│   ├── index.mjs                 # entrypoint (port 8787)
│   ├── store.mjs                 # file-backed persistence
│   ├── claude.mjs                # `claude -p` wrapper
│   ├── scrape.mjs                # Playwright + LLM extraction
│   ├── tailor.mjs                # CV + CL generation
│   ├── pdf.mjs                   # HTML → PDF (Playwright)
│   ├── render.mjs                # Doc → HTML
│   ├── jobs.mjs                  # in-memory async job queue
│   ├── routes/                   # one file per resource
│   └── prompts/                  # LLM system prompts
├── templates/                    # cv-template.html, cl-template.html
└── data/                         # runtime state (gitignored EXCEPT the two below)
    ├── profile.yml               # your professional context — git-tracked
    ├── experience/               # per-employer corpus — git-tracked
    │   ├── manifest.json
    │   ├── pre_inc42.md
    │   └── {slug}/{overview,case-study,projects,metrics,skills,challenges,team-and-scope,tools-and-stack}.md
    ├── applications/{id}.json
    ├── documents/{id}.json       # versions[] include full content snapshots
    ├── postings/{appId}.json
    ├── logs.jsonl                # append-only change log
    ├── exports/{appId}/*.pdf     # approved PDFs (never auto-deleted)
    └── .browser-profile/         # Playwright user-data dir for LinkedIn auth
```

## Experience corpus

Your professional context lives in two layers:

- **`data/profile.yml`** — short, structured: per-role bullets, skills, links. The
  source the LLM sees first.
- **`data/experience/{slug}/*.md`** — depth: `overview / case-study / projects /
  metrics / skills / challenges / team-and-scope / tools-and-stack` per
  employer, plus `pre_inc42.md` for the broader career narrative. The LLM reads
  these in full when generating or re-drafting.

In the **Profile → Work experience** page, each role shows a "📁 Context bank"
chip with the employer's topics. Clicking it opens an in-app slide-over editor
for all 8 markdown files. Edits autosave (debounced) and land in the change
log with a working **Revert** in the Logs page.

When generating an application, the Review & draft screen's "What the CV is
written from" section lists your employers: uncheck one to exclude its full
corpus from the LLM prompt.

## End-to-end flow

1. **New application** — paste a LinkedIn (or Greenhouse / Lever / Ashby /
   Workable / company-site) URL. Playwright fetches the page; if it's behind
   an auth wall the wizard offers a manual JD-paste fallback.
2. **Review & draft** — one screen per candidate: fit score, what the role
   asks for, the positioning options and the Draft button. The extracted
   title, company and requirements are editable under "Edit job details".
3. **Decide and position** — one background `claude -p` call per
   candidate scores the fit (0-100, shown on the candidate card) and builds a
   positioning brief: what the role asks for, the 4 signals this reader
   screens hardest for (each with your best proof and an honest strength of
   strong / partial / gap), and 4 positioning options. Use the fit score to
   choose which jobs to pursue; then pick an option or write your own, and
   uncheck any employer whose corpus doesn't fit this role.
4. **Generate** — in the background, `claude -p` drafts a CV written to prove
   the chosen signals (result-then-cause bullets, a length budget, a
   3-sentence Summary). A second "screen review" call rereads the CV as a
   recruiter would, fact-checks it against your corpus and returns
   corrections; code accepts them only if they don't change the role skeleton
   or introduce an unverified number. The cover letter is not written here:
   ask for one from the editor's Cover letter tab when an application needs it.
5. **Refine** — every field is editable and autosaves; scoped "Regenerate"
   bars re-draft one CV section, the cover letter or an answer at a time.
   Drafts persist between sessions.
6. **Approve** — per-doc "Approve & generate PDF" CTA renders an ATS-clean
   PDF into `data/exports/{appId}/`. The board card and editor header link
   to the exact file used at submission.
7. **Track** — drag cards across stages on the board. Every change is
   logged. Restorable changes have a working "Revert" in the Logs page.

## LinkedIn sign-in (one time)

Most LinkedIn job pages need a logged-in browser to render the full JD. The
backend includes an admin route to launch a non-headless Chromium with a
persistent profile so you log in once:

```sh
curl -X POST http://127.0.0.1:8787/api/scrape/open-browser
```

A Chromium window opens at the LinkedIn login page. Sign in, close the
window, and subsequent scrapes reuse the cookie. The profile lives at
`data/.browser-profile/` — don't sync it.

## Manual JD-paste fallback

If a scrape returns an auth-walled or anti-bot page, the wizard surfaces a
"Couldn't read the page — paste the JD here" path. The pasted text is sent
straight to the extractor; everything downstream works the same.

## Reset

The Tweaks panel (bottom-right) → "Reset everything" clears the generated
data — applications, candidates, postings, documents, logs, exports and
board filters — but **keeps** `data/profile.yml` and `data/experience/`
(your git-tracked source of truth). There is no separate baseline to restore
from; the profile and corpus live in git.

## Troubleshooting

- **`claude not found`** — install [Claude Code](https://docs.anthropic.com/claude/docs/claude-code) and ensure it's on PATH.
- **Playwright fails to launch** — `npx playwright install chromium`.
- **Scrape always insufficient** — sign in via the admin route, or use the
  manual JD-paste fallback.
- **Profile not loading** — open `data/profile.yml` and check it's valid YAML.
- **Port 8787 already in use** — `PORT=8788 npm run dev`.

## Smoke test

```sh
npm run smoke
```

Boots the server, runs an end-to-end manual-paste scrape + generate +
approve cycle, asserts artifacts on disk.
