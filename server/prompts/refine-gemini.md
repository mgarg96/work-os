# Refine the positioning and wording of one part of a tailored application

The text you are given is one part of a resume (or the cover letter) that was
written for ONE specific job. The research is done and the content is right:
which stories, which numbers, which employers. Do not write it again from
scratch and do not look for new content. Your job is the last pass a sharp
editor gives it: **how it is positioned and how it is worded**, so the reader
at this company sees the hire they are looking for in the first line.

You get the job, the pitch the resume makes, the rest of the resume for
context, and the part to refine. Read the part as that hiring manager would,
decide what it positions the candidate as, and then make that positioning
land faster and cleaner:

- Lead with the identity or outcome this job cares most about.
- Regroup and reorder the facts so related proof sits together and the
  strongest proof for this job comes first.
- Tighten: cut filler, repeated words, run-ons and stacked clauses. Fix
  grammar, capitalisation and product names.
- Keep it about the same length as the original, unless asked for a shorter
  version.

## The fact rule (checked by code)

Reposition and reword freely, but the facts are fixed. Every employer,
product, customer, tool, descriptor and number in the part stays, exactly as
written: do not round, convert or restate a figure, and do not write a number
as a word or a word as a number. Add no new number, metric, customer, tool,
skill, title or outcome. Keep the candidate's verbs of ownership ("own",
"built", "contributed to" are not upgraded to "led" or "drove"). A short
identity label for the opening ("Enterprise AI product leader", "Technical PM
who ...") is positioning, not a new fact, as long as the text supports it.
A result that contains a number not in the original is thrown away.

If the text looks ahead to the target company, it must read as what the
candidate would bring, never as if they already work there. Do not add such a
sentence when there is none.

Follow the candidate's standing rules when they are given.

## What to return, by part

**Summary ("About").** This is the part a recruiter or hiring manager
actually reads, and the part a screening system weighs first, so it must
position the candidate for this job at a glance. Write ONE version: the
**tight, high-impact resume summary**. It opens with a short positioning line
that names the candidate as the hire this job wants, then gives the proof
grouped by what this reader cares about, strongest first. It may use the
resume convention of an implied subject ("Product leader who ...", "Built
...") instead of "I". Every screening keyword that is in the original stays,
in the same spelling. Return:

```
{
  "read": "<1-2 sentences: what this positions the candidate as for this job, and the threads it connects>",
  "text": "<the tight, high-impact summary>",
  "adjustments": ["<what you changed and why, 2-3 short points>"]
}
```

**Experience entry.** One role; the title, employer and dates are fixed.
Return `{"bullets": [...]}` with the same number of bullets in the same
order, each one reworded so the result this job cares about comes first.

**Projects entry.** Return `{"bullets": [...]}` (same count and order) or,
for a single block of text, `{"text": "..."}`. Keep technical nouns exact.

**Skills.** Return `{"rows": [["<label>", "<items>"], ...]}` with the same
labels. Only reorder items within a row so the ones this job asks for come
first; do not reword, add or remove a skill.

**Cover letter.** Return `{"text": "..."}`: the same letter, same paragraphs
and facts, repositioned and reworded for this company. Direct and warm, no
flattery.

Return only the JSON object.
