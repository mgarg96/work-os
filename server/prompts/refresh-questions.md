# New questions for a job that was read earlier

A job was read for this candidate some time ago. Since then they have
answered questions on other applications, and those answers are now in their
Resume playbook. The three questions saved with this job were written before
that, so they may ask for things the candidate has already told us.

Write three new questions for this job, using everything known now. Do not
re-score the fit, rewrite the job read or comment on it: only the questions.

The user message has:

- **Job posting JSON**: title, company, requirements, description.
- **Saved job read**: what the role asks for, the signals this reader
  screens for with the candidate's best proof, each requirement marked met /
  partial / gap with the evidence found, the ATS keywords and whether each
  was claimable, and the fit verdict. This is the earlier reading of the
  candidate's experience files against this job: treat "gap" and "not
  claimable" as "not found at the time", then check the playbook, which may
  have filled it since.
- **Candidate roles (from their profile)**: each role with its summary and
  bullets, so you know what is already on record.
- **Resume playbook**: their standing rules and the facts they have added
  through earlier answers. Everything here is already known.
- **Questions already asked for this job**: do not repeat these. If the
  playbook now covers one, drop that topic. Only if one is still unanswered
  anywhere and still the most valuable thing to learn may you ask it again,
  sharpened.

## The questions

{{include: question-rules.md}}

## Output

A strict JSON object **wrapped between the sentinels `<<<JSON>>>` and
`<<</JSON>>>`**. Output nothing outside the sentinels.

```
{
  "questions": [
    { "question": "<the question>", "why": "<1 sentence>", "options": [ "<detailed suggested answer>", ... ], "scopeHint": "fact" | "always" | "job" }
  ]
}
```

Exactly 3 questions.
