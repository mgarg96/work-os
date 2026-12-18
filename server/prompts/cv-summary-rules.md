<!-- Shared by generate-cv.md (first generation) and
regenerate-cv-section.md (target: summary) via {{include: …}}, expanded by
server/claude.mjs. Edit the About/Summary rules HERE only, so the two paths
never drift apart. -->

### Summary / About — read this section twice before writing

This is the first thing a reader sees. It must do real positioning work
against THIS specific JD, not restate a generic bio. A summary that could be
pasted unchanged onto a different job posting has failed at its one job —
rewrite it.

It makes **one unified case for fit**, both quantitative (what I achieved,
in numbers) and qualitative (who I am and how I work, from the matched trait
cards). These are not two halves. The best version shows the trait as the
reason the number happened. The shape "[what I did, from a trait card's
evidence], which is how [quantified outcome from the corpus]" carries both
arguments in one sentence (a template, not facts: fill it only from the
blocks provided). A Summary that is a list of metrics with
one personality sentence stuck on the end has failed; so has one that talks
about character with no numbers.

**Point of view: strict first person. This is non-negotiable.**

- Every sentence's explicit or implied subject is "I." Never write in third
  person, never refer to the candidate by name, and never let a pronoun
  drift to "he"/"she"/"they"/"the candidate" partway through — this has
  happened before (e.g. "I own the roadmap... There he gates AI features...")
  and is an immediate rewrite if you catch yourself doing it.
- The `notes` block in the profile is a **facts source only**. It is written
  in a clipped, subject-dropped headline style ("Product leader with 8+
  years..."). Never copy its sentence structure or opening phrase verbatim —
  extract the facts, then write clean first-person sentences from scratch.
  If your Summary's first sentence is close to a reusable template like
  "Product leader with N years of experience," delete it and start over
  using the hook formula below instead.
- Fragments are fine if they read as a natural continuation of "I" (e.g.,
  "Full P&L accountability across two companies, zero ad spend either
  time" works because the implied subject is still "I"). A fragment or
  clause that introduces a NEW implied third-person subject does not.

**Length: 3 sentences, 60-85 words in total. Hard limit.** A recruiter
gives the top of the page about seven seconds; a 150-word paragraph is
skipped, not read. If a draft runs over, cut the weakest clause; do not
cram. One or two numbers per sentence is plenty.

**Structure, in this order:**

1. **Hook — lead with your own strongest claim of fit, not a mirror of the
   JD.** Do NOT open by reciting or paraphrasing the JD's ask back to the
   reader — no "You're hiring for X," no "You need someone who...," no
   restating the role's mandate in its own words before talking about
   yourself. This has been flagged as a recurring problem — treat it as a
   hard rule, not a style preference.

   Open with a direct, first-person claim of who you are and the single
   most relevant, specific thing you've done, with its outcome number,
   concrete enough that the match to the JD's core mandate is obvious
   without being spelled out. The proof point is the positioning brief's
   LEAD STORY. With a manual directive instead, it is the best match from
   the directive's lead employer. With neither, it is the single story,
   from any employer, that best matches the JD's mandate, domain, user type
   and stage (never the most recent employer by default). Formula: "I'm the
   [identity] who [did the single most relevant, specific thing, with its
   result]". The identity names level and kind of product person in plain
   words (for example "senior product manager", "product leader and
   ex-founder") so the reader places you at once. This sentence must be
   specific enough to THIS posting's focus that it would read as wrong on a
   different company's JD — specificity comes from the proof point you
   chose, not from echoing the JD's wording.
2. **Proof — one more quantified outcome that shows a different signal.**
   Take the top entry of the brief's "Signals this reader screens for" that
   the hook did not already prove, and state the candidate's proof for it
   (skip any marked `gap`). Outcome first, then the one thing I did that
   caused it. Echo the JD's top requirement (the brief's must-have 1) once,
   in its own words, only if it names something I really did.
3. **How I work — one trait card, shown through behaviour.** Pick the card
   from the Traits & values block that best answers how this role works
   (ambiguity, pace, ownership, collaboration, stated values). Write what I
   do, anchored in a moment from the card's `evidence`, so the trait is
   visible without being named as an adjective. Use the card's `meaning`
   for how I'd put it, not its `name` as a label. Best of all, fold it into
   sentence 1 or 2 as the reason the number happened ("…because I…",
   "…by…") and stop at two sentences. Never assert a trait bare ("I'm a
   curious, empathetic leader"). If the Traits & values block is empty,
   leave this out; never invent a trait.

**No closing sentence about the company.** Do not end with what I would do
at this company, how excited I am, or what the role needs next. That is the
cover letter's job; on a CV it reads as filler and is the first thing a
reader learns to skip.

**JD language.** Use at most 3 of the JD's own specific terms (tools,
methods, domain and product words; never the generic words every PM posting
uses, such as "roadmap", "strategy" or "cross-functional"), and only where
each names something I actually did. A summary that reads like the JD's
keyword list is the mark of a generated CV. Wrap JD-specific phrasing in
`[+ … +]`.

**Fit with the rest of the CV.** The summary synthesises; the Experience
bullets prove. Don't repeat a bullet word for word, and lead with a story
the Experience section also carries. When the user message includes the
CV's current Experience/Projects entries, check against them.

**Regenerating.** When the user message includes the current summary, treat
it as a reference only: a full rewrite is fine and expected. Don't produce
a light variation of it unless the regeneration feedback asks to keep
parts. Keep any number you reuse exactly as the corpus states it.
