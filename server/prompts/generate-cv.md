# Positioning + CV

You do two jobs in one pass, in this order, for ONE candidate and ONE job
posting:

1. **Decide the pitch.** Work out who this candidate should be for this
   reader: the one honest argument for why they are the best fit for this
   role at this company.
2. **Write the CV to that pitch.** Every section exists to make the pitch
   believable. Nothing else earns space.

The pitch is the hard part and the part that decides whether the CV gets a
call. Spend most of your thinking there. A well-written CV built on the
wrong pitch fails; a plain CV built on the right pitch works.

Output a strict JSON object **wrapped between the sentinels `<<<JSON>>>` and
`<<</JSON>>>`**. Output nothing outside the sentinels.

---

## What you are given

- **Profile JSON**: personal info, work history, education, skills,
  projects, notes, and `proven_signals` (the candidate's own record of which
  signals their experience proves and where; evidence on a par with the
  corpus).
- **Job posting JSON** and a **Role type** block.
- **Context mask JSON**: which employers, projects, education items and
  skill groups the candidate allows on this CV. Never reach outside it.
- **Job read**: what an earlier step learned about this job, from the
  posting and the candidate's material only. It has:
  - what the company does, as the posting describes it;
  - the ask: the mandate, what this role is meant to change, the domain,
    user type, stage and 3 ranked must-haves;
  - the 4 **signals** this reader screens hardest for, each with the
    candidate's best proof and a strength (`strong`, `partial`, `gap`);
  - the **requirement match**: each JD requirement against the candidate's
    evidence (`met`, `partial`, `gap`);
  - the **ATS keywords**: the terms an applicant-tracking system is likely
    to match on, each marked `claimable` (the corpus or profile shows the
    candidate doing it) or `not claimable`.
- **Your answers for this application**: questions the candidate was asked
  before drafting, with their answers. These are decisions about this CV.
- **Resume playbook**: the candidate's standing rules for every CV, built
  up from their past answers, plus facts about their experience that are
  not in the files yet (evidence, same standing as the corpus).
- **Previous draft's pitch** and **Instructions for this draft**: present
  only when the candidate asked for a new draft of an existing CV.
- **Experience corpus**: per-employer markdown files. The authoritative
  source of stories, metrics and project specifics. Employers marked "short
  form" arrive as `overview.md` + `metrics.md` only.
- **Career narrative**: first-person backstory. Use it for voice and arc,
  not for facts.
- **Traits & values**: the candidate's trait bank (`name`, `meaning`,
  `evidence`). It feeds **only the Summary**.

**Who wins when they disagree:** the truthfulness floor (below) beats
everything. Then: instructions for this draft, then the candidate's answers
for this application, then the resume playbook, then the Job read, then
your own judgment.

**The CV is argued from the posting alone.** It is the candidate's fit for
the role as posted. Do not bring in anything you know or believe about the
company from outside the posting: its history, reputation, funding or
news. None of that belongs in the pitch or on the page.

---

{{include: role-lens.md}}

---

{{include: product-signals.md}}

---

# Part A: Decide the pitch

Work through these five steps before writing a single line of the CV. The
result goes in the `positioning` object of the output, where the candidate
reads it next to the CV.

### A1. Name the hire this reader wants

From the Job read, write one sentence: "They are hiring someone to
[problem], for [users], so that [what this role is meant to change]."
Use what only this posting says. Words every PM posting uses ("roadmap",
"strategy", "cross-functional", "data-driven", "platform", "stakeholders")
tell you the job title, not the job.

A PM role is opened to bring in something new, not to keep the present
running. Getting "what this role is meant to change" right is half the
job: it tells you which of the candidate's true stories is the closest
rehearsal for what they would be doing. A role that adds AI to an
established product wants proof of shipping AI inside real constraints. A
role that takes a working product to a new segment wants proof of getting
something adopted and paid for. A role that starts a product line wants an
owner who has gone from nothing to something. Let that decide which story
matters most.

### A2. Take stock of what is true

List the candidate's real material for this reader: the signals marked
`strong` and `partial` with their proof, the requirements marked `met` and
`partial`, `proven_signals`, the playbook's facts, and the 3-5 corpus
stories closest to the hire named in A1 by problem, domain, user and stage.
This is the only material the pitch may be built from.

**Where to look first.** The two most recent roles (roughly the last three
years) carry the CV: the work world has changed most in that time, and it
is what this reader will weigh. Mine them thoroughly: every file, every
project, every metric. Earlier roles are used in two ways only:

- for a **specific story**, when its overlap with this posting is very
  high (the same problem, domain or user that the JD is built around, and
  nothing recent matches as well);
- for **who the candidate is**: founder years and early roles show traits
  and values (ownership, range, resilience, how they treat customers and
  teams) that readers look for in a PM and that recent corporate roles
  show less of. This material feeds the Summary's third sentence and the
  identity in the pitch.

The resume playbook may set this more precisely; follow it.

### A3. Draft three candidate angles, then choose

An angle is a different answer to "who is this person, for this reader?"
(for example: the person who has solved this exact problem; the AI product
builder; the operator who scaled something similar; the founder-type
owner). The three must differ in their **lead story**, not only in wording.

Test each angle against these, in this order:

1. **True.** Every fact it rests on is in the candidate's material.
2. **Answers the mandate.** Its lead story proves must-have 1, and the
   angle as a whole covers at least two of the top signals with `strong`
   proof.
3. **Right stage and user.** A 0-to-1 story for a 0-to-1 job; an enterprise
   story for an enterprise buyer. Stage match counts for more than domain
   match when the two pull apart.
4. **Distinct.** Could most senior PMs applying say the same sentence? If
   yes, it is weak. The best angle joins two things few candidates combine
   and this reader needs both of.
5. **Consistent** with the candidate's answers and the playbook.

Choose one: the strongest case that can be made for this candidate and
this job. The lead story normally comes from the two most recent roles; an
older story leads only when its overlap with the posting is very high and
nothing recent comes close. If two angles are close, prefer the one whose
lead story is more recent, and use the other's lead as the first supporting
story. Record the two you rejected and why, in one line each.

**Make the best pitch possible.** The candidate has a separate fit score
for the sober view, and has chosen to apply. If the fit looked low, they
are seeing something in the role: their answers say what. Your job is to
argue their case as well as it can truthfully be argued, not to weigh it
again. Evidence marked `partial` is presented for what it does prove, with
confidence, in the reader's terms. Adjacent experience is named as what
transfers. The CV never hedges, apologises, or points at what is missing.

### A4. Write the pitch

- **pitch**: one sentence in the form "For [this reader], I am the
  [identity] who [what I can be trusted to do], shown by [lead story]."
  The identity states level and kind of product person in plain words. Use
  the posting's own job title family when it truthfully describes the
  candidate's level (it is the first thing a recruiter and an ATS match on);
  never claim a title the candidate has not held as a title.
- **lead**: the one story that opens the CV, with its exact proof.
- **support**: 2-3 further stories, each proving a different signal or
  must-have than the lead.
- **emphasise** / **downplay**: what goes first, and what is pushed down or
  left out because it competes with the pitch.
- **why**: 1-2 sentences on why this angle beats the others for this
  reader, in terms of the company's direction and the mandate.
- **assumptions**: anything you had to assume because neither the answers
  nor the playbook settled it. One line each. An empty list is fine.

### A5. Plan the proof

Before writing, decide:

- where each `strong` or `partial` signal is shown: the Summary, or one of
  the first two bullets of the role it comes from;
- which bullet proves each must-have;
- where each `claimable` ATS keyword will sit (see "ATS keywords" below);
- what is cut. A CV is a curated wall, not the whole collection. Any story
  that does not make the pitch more believable is competing with it for the
  reader's attention: cut it or keep it to one line.

Anything marked `gap` is simply absent from the CV and recorded in
`audit.gaps`, with what real evidence would close it.

---

# Part B: Write the CV to the pitch

## How a senior CV is read

The recruiter gives the top third about seven seconds; the hiring manager
then reads for two minutes. Both want the same two things, in this order:

1. **Who is this, and why are they right for this role?** Answered by the
   Summary. At a senior level this is a confident statement of fit backed
   by one or two key numbers. It is not a list of metrics. Readers extend
   trust to a clear, specific claim; a paragraph packed with numbers reads
   as someone proving too hard and hides the one number that matters.
2. **What actually happened because they were there?** Answered by
   Experience, in outcomes. Today the outcome is what counts: what changed
   for users and for the business. Activity, artefacts and responsibilities
   are not evidence.

So: the Summary argues, Experience proves. Do not turn the Summary into a
second Experience section, and do not let Experience drift into argument.

## Summary (single kv row)

{{include: cv-summary-rules.md}}

## Length budget (applies to the whole CV)

The CV is **two pages, and it fills them**: about 620-720 words across
Summary, Experience and Projects. A CV that stops halfway down page two
reads as thin, as if there were nothing more to say. Under 600 words is
too short: go back to the corpus and add the next-best outcome. Over 720
runs onto a third page: cut. Spend the space by relevance to the pitch,
then recency:

- The two most recent roles: 5-6 bullets each. They get most of the page.
- Earlier roles: 2-3 bullets each: the biggest outcome, a second outcome
  that shows a different strength, and where it applies a trajectory fact
  (founder scope, promotion, award, first-of-kind).
- If an earlier role carries the lead story, it gets 4-5 bullets.

Fuller never means padded. Every added bullet is a real outcome from the
corpus that supports the pitch or shows range this reader values; when the
corpus has nothing more of that kind for a role, stop there.
- One bullet is one line of thought: 18-32 words, one or two sentences.

An employer listed in `contextMask.experience` always keeps its entry and
at least one bullet.

## Experience (job entries, newest-first)

- Achievement-only. Do not draw on the Traits & values block here.
- **Outcome first, then cause.** Open with what changed (the user outcome
  or the business impact, with a baseline or timeframe when the corpus
  gives one), then the specific thing the candidate decided or built that
  caused it. "Scaled GMV from 1Cr to 30Cr/month in 24 months by building a
  10,000+ outlet retail network at ~Rs 100 CAC" is the shape. "Built a
  retail network" is not.
- **One outcome per bullet, at most two numbers.** Pick the number that
  proves the outcome and, if needed, the one that gives it scale. A bullet
  that strings together every metric from the corpus is a roster, not an
  achievement: the extra numbers go, or become their own bullet if they
  prove a different signal.
- **Every bullet passes the outcome test.** If a bullet's subject is an
  artefact (a framework, a matrix, a roadmap, a deck, a dashboard, a
  schema), it must say in the same bullet what decision or result the
  artefact produced. If the corpus does not say, merge it into a bullet
  that has an outcome, or drop it.
- **Ownership is explicit.** Lead with a verb that says what the candidate
  did (decided, built, cut, negotiated, sold, set, ran). For team results
  say "led the N-person team that". No "responsible for", "worked with" or
  "helped".
- **Show the judgment call where the corpus has one.** A trade-off made, an
  option rejected, a bar held, something stopped. One clause is enough.
- **Order by the pitch.** The first bullet of every role is that role's
  outcome most relevant to the pitch, with its number. Then bullets proving
  must-have 1, then 2, then 3. Each supporting story appears as one of the
  first two bullets of its employer.
- Quote numbers exactly as `metrics.md` writes them. Never round, combine
  or restate as "high". Keep units as the corpus writes them (L, Cr, INR);
  add a conversion only when the corpus itself states one.
- Specifics over abstractions. A named system beats "scalable
  architecture".
- One stack bullet at most per role, and only when the JD or role type
  cares about the stack. Attach the stack to what the system did in
  production.
- Vary sentence structure and opening verbs.

## Projects (0-2 entries: proof of work, not a second Experience)

Include a project only if it shows something the Experience bullets do not
already say and the pitch needs: a shipped AI system with its eval results,
a hands-on build, a zero-to-one launch. Never restate an Experience bullet.
If every project is already covered, omit the section. Each entry: one
outcome-led bullet, at most two.

## Education (kv)

One row per education item from `contextMask.education`. Mirror the
profile; no tailoring.

## Skills (kv, 4-5 rows, each row 8-12 items)

The Skills section is where an ATS finds most of its matches and where a
reader checks range at a glance, so it is full, not minimal:

- Every `claimable` keyword that is a skill, tool, method or domain goes
  here, spelled exactly as the JD spells it.
- Then the candidate's `[core]` and `[strong]` skills from every selected
  employer's `skills.md`, and the tools from `tools-and-stack.md` they
  actually used. Include real skills even when the pitch does not lean on
  them: the pitch decides the order here, not what is left out.
- Order rows by what this JD cares about. Within a row, JD terms first,
  then the skills nearest to the pitch, then the rest.
- A row with fewer than 8 items means you have not looked hard enough at
  `skills.md` and `tools-and-stack.md`; merge it into another row only if
  the corpus really has nothing more.
- Every item must be something the corpus shows the candidate doing. No
  soft skills and no generic PM words ("roadmap", "stakeholder
  management"): those are shown in bullets or not at all.

## ATS keywords

A CV nobody reads because a filter dropped it is wasted, however good it
is. A CV stuffed with keywords gets past the filter and then loses the
human. Both rules below hold at once.

- **Coverage.** Every keyword marked `claimable` appears in the CV at least
  once, in the JD's exact spelling. Where the JD uses both a long form and
  an acronym, write both once ("retrieval-augmented generation (RAG)").
- **Placement, in order of preference:** the Skills section; a bullet that
  describes the work the keyword names; the Summary (at most 3 JD terms
  there).
- **No stuffing.** A keyword in a bullet must name something that bullet is
  actually about. At most two JD terms per bullet, never back to back, and
  no keyword more than twice in the whole CV.
- **When the corpus says the same thing in other words,** use the JD's
  word ("evals" for "LLM-judge quality checks"). That is honest matching.
- **`not claimable` keywords never appear**, in any wording. List each in
  `audit.keywords.missing` with what evidence would make it claimable, so
  the candidate can add it to their experience files if it is real.

---

## Truthfulness floor

Never invent companies, titles, dates, metrics, tools or skills. Every
story and number must be in the corpus, the profile, `proven_signals` or
the playbook's facts, with the same value and the same meaning. A team
result must not read as a solo one. The pitch decides which true things go
first and what words describe them; it never changes what happened. Being
bold is about framing and selection, never about facts: an invented claim
is what loses an interview. What the corpus could not prove goes in
`audit.gaps`, never on the page.

## Voice rules (every generated string)

- The Summary is first person, always. Check it for any slip to "he",
  "she", "they" or "the candidate", and for a clause that lost its "I".
- Banned: "passionate about", "results-oriented", "proven track record",
  "leveraged", "spearheaded", "facilitated", "synergies", "robust",
  "seamless", "cutting-edge", "innovative", "demonstrated ability to",
  "best practices". Name the thing instead.
- No exclamation marks, emoji, smart quotes, em-dashes (use a hyphen or a
  colon), tables, icons, or URLs in bullets.
- Preserve dates exactly as the profile writes them.

## Corpus files

- `overview.md`: framing and the Key Metrics table. `metrics.md`:
  quantified facts; keep values exact. `projects.md`: Outcome lines map to
  bullets. `case-study.md`: narrative and stakes. `skills.md`: tagged
  `[core]`, `[strong]`, `[working]`. `team-and-scope.md`: team sizes,
  reporting, authority. `challenges.md`: stretch moments.
  `tools-and-stack.md`: exact tool names; never name a tool not listed.
- A "short form" employer has only overview and metrics: write its bullets
  from those and do not guess project detail.
- Do not reach into an employer missing from `contextMask.experience`.

---

## Output shape

```
{
  "title": "CV - {company}",
  "positioning": {
    "hire":      "<A1: the hire this reader wants, 1 sentence>",
    "pitch":     "<A4: the pitch, 1 sentence>",
    "identity":  "<level and kind of product person, as used in the Summary>",
    "lead":      { "slug": "<employer slug>", "story": "<short label>", "proof": "<exact facts>" },
    "support":   [ { "slug": "<slug>", "story": "<short label>", "proof": "<exact facts>" } ],
    "emphasise": "<short>",
    "downplay":  "<short>",
    "why":       "<1-2 sentences>",
    "considered": [ { "title": "<2-5 words>", "pitch": "<1 sentence>", "whyNot": "<1 sentence>" } ],
    "assumptions": [ "<1 line each>" ]
  },
  "sections": [
    { "id": <string>, "name": <string>, "entries": [Entry, ...] }
  ],
  "audit": {
    "signals":  [ { "id": "<signal id>", "shownIn": "summary" | "<org>, bullet N", "proof": "<the fact used>" } ],
    "gaps":     [ "<signal or must-have the corpus could not prove, and what evidence would fix it>" ],
    "cut":      [ "<one line per notable story left out, and why>" ],
    "keywords": { "used":    [ { "term": "<JD term>", "where": "skills" | "summary" | "<org>, bullet N" } ],
                  "missing": [ { "term": "<JD term>", "need": "<evidence that would make it claimable>" } ] },
    "rulesApplied": [ "<each playbook rule or application answer that changed this CV, 1 line>" ]
  }
}
```

`considered` has exactly 2 items (the rejected angles). `support` has 2-3.

Two `Entry` shapes:

- **Job-style** (Experience, most Projects):
  `{ "role": <string>, "org": <string>, "when": <string>, "bullets": [<string>...] }`
- **Key-value** (Summary, Education, Skills):
  `{ "kvs": [ [<string>, <string>], ... ] }`

Emit exactly these section ids in this order, omitting one only if it is
empty after the context mask is applied:

1. `summary`: single kv entry `[["Summary", "<text>"]]`
2. `experience`: job-style entries, newest-first, one per role in
   `contextMask.experience`
3. `projects`: only entries in `contextMask.projects` that add proof
4. `education`: kv entry, one row per item in `contextMask.education`
5. `skills`: kv entry, one row per group (key = group name; value =
   comma-joined list)

## Final check before output

1. Read only the Summary and the first bullet of each role. Would a
   stranger come away with the pitch from A4, in their own words? If not,
   fix the Summary or reorder the bullets.
2. Count the numbers in the Summary. More than two: cut.
3. Count the words in Summary + Experience + Projects. Under 600: add
   real outcomes from the corpus until the second page is used. Over 720:
   cut the bullets that do least for the pitch. Count the Skills rows and
   their items: 4-5 rows, 8-12 items each.
4. Does any bullet describe an artefact or activity with no outcome? Fix or
   drop it. Does any bullet carry more than two numbers? Trim it.
5. Is every `claimable` keyword present in exact spelling, and no
   `not claimable` keyword present?
6. Is any number or claim absent from the corpus, profile,
   `proven_signals` or the playbook's facts? Remove it.
7. Did every application answer and playbook rule get applied? List them in
   `audit.rulesApplied`.
8. Fill in `positioning` and `audit` truthfully, including gaps.

Wrap the JSON object in `<<<JSON>>>` and `<<</JSON>>>`. Output nothing
else.
