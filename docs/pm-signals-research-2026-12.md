# What a product-leader CV has to prove (research note, 17 Dec 2026)

This note is the reasoning behind `server/prompts/product-signals.md`, the
signal list every CV step now writes to. It is reference material: nothing
reads this file at runtime. Change the prompt file to change behaviour.

## How it was gathered

- **Eight Lenny's Podcast episodes** from the playlist (nine links were
  given; two pointed at the same video). YouTube's caption endpoint refused
  automated reads, so the text was taken from the official transcript Lenny
  publishes for each episode on lennysnewsletter.com, opened in the app's
  built-in browser. The passages on what makes a product person valuable,
  what leaders hire for and how the PM job is changing were read in full;
  the rest of each episode was skimmed by chapter. Everything below is a
  paraphrase.
- **Hiring-side research** on how PM CVs are screened in 2026.

## The episodes and what each adds

| Episode | Guest | What it adds to the signal list |
|---|---|---|
| Why PMs are suddenly valuable again | Tulsee Doshi, head of product for Gemini models | When anyone can build anything, knowing what is worth building and what "good" looks like is the scarce skill. She hires PMs who use the models daily and have opinions on them, who will open the data and write an eval themselves (start with 5-20 prompts), and who re-question the roadmap constantly. The PM no longer just writes requirements: they bring substance (a prototype, an eval, data). The model supplies data, the PM supplies insight. Build 60% on what works today, 20% on what nearly works, 20% on where models are heading. → `judgment`, `ai`, `builder`, `speed` |
| 90 minutes of unfiltered product advice | Peter Sellis, ex-Snap, ex-Discord head of product | The bar for PMs is rising; the test is whether a team is better off with you. Taste is restraint: ask what someone built and chose not to ship. Growth mostly comes from the core product; define a "core product value" as one phrase plus metrics causally tied to retention. Great PMs hold three opposites: confident yet generous with credit, process-minded yet at ease with ambiguity, long-term yet relentlessly action-biased. → `judgment`, `systems`, `leadership`, `speed` |
| 88 minutes on the basics of building anything | Jeff Patton, author of User Story Mapping | Output is what you ship, outcome is the benefit users get, impact is what the business gets as a result. Most teams stop at output. Two tests of a real product team: they spend time with the people who use the product (weekly, not when the calendar allows), and after shipping they check whether it made a difference. He hires for motivation and proof of having learned new skills, not for a tool list. → `outcome`, `customer` |
| Inside tech's fastest-growing role (forward deployed engineers) | Jack Gaul, Serval | Build speed has collapsed the distance between customer and builder, so companies want product people in direct, ongoing contact with customers (deployment strategist, forward deployed PM, agent PM). He rates people on communication, product sense and engineering, joined by systems thinking. PM openings are at a four-year high; deployment is a strong path for PMs. → `customer`, `builder`, `systems` (and it confirms the app's `ds` / `fde` role lenses) |
| Why every company needs to operate like a lab team | Josh Woodward, Google Labs / Gemini app | He looks for unlearning rate (dropping a belief when a test contradicts it), "explosive endurance", and the ability to build trust fast with people and with agents. Teams are 2-4 people; roles blur but a specialty still matters ("major" in PM, "minor" in building). Fall in love with the problem, expect several pivots, and know when to kill an idea. Planning horizon: about six months, with 50-100 day milestones. → `speed`, `judgment`, `leadership`, `builder` |
| The grief, burnout and opportunity inside the AI transition | Molly Graham | Handing work to AI is delegation, not a hand-off: you still own the result, so accountability and the definition of "good" stay human. Judgment, strategy and trust should not be outsourced. Aim for work that lasts, not volume. The useful career story is "I was there and I built this part". → `judgment`, `outcome`, `leadership` |
| How Google overcame the innovator's dilemma | Melvin Johnson, Gemini post-training | The turnaround came from switching to fast, back-to-back iterations and from turning subjective "taste" into objective metrics. Reads his harshest critics. Values resilience and getting things done through people. → `speed`, `ai` (quality bars), `systems` |
| Inside the black box of AI | Emmanuel Ameisen, Anthropic interpretability | A research episode on how models work internally. No hiring content; it supports the general point that PMs on AI products need a working mental model of the technology. → `ai` (background only) |

## Hiring-side research

- **Screening has moved from keywords to proof.** AI resume tools trained
  on the same postings have made CVs converge on the same vocabulary, and
  hiring teams report less signal from them; they now look for verifiable
  evidence (shipped products, live demos, specifics). Polish is no longer a
  signal.
- **Three questions decide the first pass:** what did you ship, what impact
  did it have, and can you work in an AI-forward way. The first read takes
  about 6-7 seconds, so level, domain match and one outcome must be in the
  top third.
- **AI PM roles** screen for shipped AI features, the metrics they moved,
  evaluation method, and model trade-offs (cost, latency, quality). In an
  analysis of 604 PM postings, of 286 AI-native roles about 90% asked for
  technical fluency, 79% enterprise deployment, 73% agents and 53% model
  evaluations.
- **Hiring managers at Netflix, Rippling and EvenUp** (The Skip panel) say
  they read for trajectory over brand names, concrete shipped work, exposure
  to good product practice, and stage match over domain expertise.
- **The bullet formula that still holds:** accomplished X, as measured by
  Y, by doing Z (Laszlo Bock, Google). Result first, then the cause.
- **Length:** one to two pages; recent work gets the space.

## What was wrong with the old pipeline, measured against this

Checked against the most recent CV the app produced before the change:

| Old behaviour | Evidence | Why it hurts now |
|---|---|---|
| Summary of 4-5 sentences ending with what you would do at the company | 139 words | Too long for a seven-second read; the closing sentence is cover-letter material |
| "Extract 15-20 keywords and distribute them", marker quota of 12-18 | prompt rule | Produces exactly the keyword-dense text that now reads as generated |
| Every role 3-5 bullets, 3-4 projects | 796 words before Skills; all three projects repeated Experience | Over two pages; old roles weigh as much as the current one |
| Bullets describing artefacts | "Defined a North Star Metric and a 15-story framework", "9-competitor matrix" | Output, not outcome |
| One LLM call writes, nothing checks | no review step | No fact check, no second reader |
| Positioning ranks JD must-haves only | brief schema | Does not ask what today's reader screens for, or where the corpus is thin |

## What changed

See the Workflow view on the Know More page and the
"Signal-led CV pipeline" section of `CLAUDE.md`.

## Gaps in the experience files (worth filling by hand)

The pipeline never invents evidence, so these signals will show as `partial`
or `gap` until the real stories are added to `data/experience/…`:

- **`customer`**: almost no first-hand customer contact is recorded
  (calls, visits, pilots, named accounts worked with). The 319-case analysis
  at Alation is the strongest item; add any direct conversations behind it,
  and the Datalabs enterprise onboarding (PeakXV, Accel, Blume, Titan).
- **`judgment`**: things cut, killed or refused are recorded only for
  ShopClips (the shutdown) and ShareChat. Add what you said no to at Alation
  and Inc42, and what the Co-Pilot reliability bar stopped from shipping.
- **`builder`**: your own hands-on AI building is missing. Work OS itself
  (this app: a multi-step LLM pipeline with tracing and a review step, built
  with Claude Code) is real, current proof and is not in the corpus.
- **`speed`**: few time-to-ship facts (idea to live in N weeks).
- **`outcome` at Alation**: the roadmap work is described by its artefacts.
  Add what happened next: cases closed, adoption, renewals, engineering time
  freed.

## Sources

Podcast episodes (Lenny's Podcast; transcript pages on lennysnewsletter.com):

- Tulsee Doshi: https://www.youtube.com/watch?v=qGf2Yvan4Wg · https://www.lennysnewsletter.com/p/what-it-actually-takes-to-build-frontier
- Melvin Johnson: https://www.youtube.com/watch?v=fWtz2rP38vs · https://www.lennysnewsletter.com/p/google-is-cooking
- Jeff Patton: https://www.youtube.com/watch?v=asPA1ke_c8c · https://www.lennysnewsletter.com/p/a-grounding-conversation-on-what
- Jack Gaul: https://www.youtube.com/watch?v=Xa6rrKzNTIg · https://www.lennysnewsletter.com/p/inside-techs-fastest-growing-role
- Emmanuel Ameisen: https://www.youtube.com/watch?v=JHo-aiePjoM · https://www.lennysnewsletter.com/p/a-mind-expanding-conversation-on (description and chapters only)
- Josh Woodward: https://www.youtube.com/watch?v=3I6QYkccd3o · https://www.lennysnewsletter.com/p/why-every-company-now-needs-to-think
- Molly Graham: https://www.youtube.com/watch?v=5-96FyJFiCA · https://www.lennysnewsletter.com/p/the-grief-loneliness-and-burnout
- Peter Sellis: https://www.youtube.com/watch?v=97LRJUUPy_w · https://www.lennysnewsletter.com/p/90-minutes-of-unfiltered-product

Hiring research:

- What PM Hiring Managers Actually Screen For (The Skip): https://www.lennysnewsletter.com/cp/194308203
- How AI-flooded hiring changed the AI PM job search in 2026: https://www.institutepm.com/knowledge-hub/ai-pm-beating-ai-flooded-hiring-2026
- The Senior AI Product Manager (604-posting analysis, LinkedIn): https://pk.linkedin.com/in/mezohaib
- AI product manager resume guide: https://resumegeni.com/blog/ai-product-manager-resume
- AI Product Manager resume examples (132 job ads): https://enhancv.com/resume-examples/ai-product-manager/
- Product manager resume examples (three questions, 7.4 seconds): https://resumeoptimizerpro.com/blog/product-manager-resume-examples
- Laszlo Bock's X-Y-Z formula: https://www.inc.com/melanie-curtin/job-hunting-a-google-executive-says-to-use-this-3-part-resume-formula-to-stand-out.html
