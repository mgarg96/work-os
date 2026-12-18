<!-- Shared by evaluate-fit.md (Recompute fit in the editor) and
positioning-brief.md (the fit score every candidate gets) via {{include: …}}.
This is the ONE place the fit dimensions and their scales are defined. The
0-100 number and the verdict are computed in code (server/fit.mjs#normalizeFit)
from the dimension scores, with the weights written under Aggregation. -->

## Scoring rubric

Each dimension is scored on a **1–5 scale** unless noted.

### `cv_match` — skills & experience alignment with the JD's requirements

- 5 = Every named requirement in the JD has a clear, specific match in the
  candidate's profile or corpus, with quantified proof.
- 4 = Most requirements match clearly; 1–2 are adjacent / not directly
  proven.
- 3 = Half match well; the other half are inferred or stretches.
- 2 = A handful of matches but most requirements are gaps.
- 1 = Almost nothing in the candidate's profile maps to the JD.

When scoring this, look at **all of**: `posting.requirements`,
`posting.description`, `posting.tags`. Cross-reference with `profile.skills`,
`profile.experience[].bullets`, and corpus `skills.md` / `projects.md`.

### `north_star` — role-archetype fit

For `ds` and `fde` role types, ignore the archetype list below and score
`north_star` against that role type's screen list in the Role-type lens
(5 = strong on items 1-3, 1 = the role wants a different kind of person).
For `product`, use the list.

Score against these six product archetypes — the shape of operator a
`product` role is looking for:

- Head of Product
- Senior PM — Data/AI
- Senior PM — Growth/PLG
- Senior PM — Operations
- Director of Product / Strategy
- Founding PM / Startup Operator

Plus AI Solutions Architect / AI Forward Deployed Engineer as hybrids.

- 5 = The role is a near-perfect match for one of the candidate's strongest
  archetypes (i.e., the user's adaptive framing has a row that maps cleanly).
- 4 = Strong match for one archetype; one slight misalignment.
- 3 = Hybrid fit — partial match for two archetypes, no single perfect one.
- 2 = Adjacent archetype; the candidate would have to stretch.
- 1 = Wrong archetype; the role wants a different shape of operator.

### `cultural` — culture, stage, remote policy, growth signals

- 5 = Clear positives: remote-friendly (or candidate's preferred location),
  funded / growing stage, named investors / customers / engineering culture,
  no toxic signals.
- 4 = Mostly positive; 1 mild concern (e.g., on-site in a city the
  candidate is open to).
- 3 = Neutral / mixed signals.
- 2 = Several concerns (forced on-site outside preferred cities,
  unstable / shrinking, or red-team-unfriendly tone).
- 1 = Clear cultural / lifestyle blockers.

### `red_flags` — blockers and warnings (negative adjustment)

This dimension is **subtracted** from the weighted average.

- 0 = No blockers worth flagging.
- 1 = One concrete concern (e.g., role-level mismatch the candidate would
  have to negotiate, mandatory commute incompatible with stated preference).
- 2 = Multiple concrete blockers, OR one severe blocker (e.g., posting is
  almost certainly stale / fake; visa-required when candidate has none).

Only deduct when the concern is **specific and grounded in the JD or
profile**, not vibes.

---

## Aggregation

Compensation is not scored: most postings do not state it, so it is left
out of the fit score entirely. Do not raise or lower any dimension because
of a salary figure or its absence.

Compute the unnormalised 1–5 weighted average:

```
weighted = (cv_match * 0.45) + (north_star * 0.35) + (cultural * 0.20)
unnormalised = weighted - red_flags
```

Use `unnormalised` to choose the verdict band (see above).

Then normalise to 0–100:

```
global = round(clamp(unnormalised, 1, 5) * 20)
```

So `1` → 20, `2.5` → 50, `4.0` → 80, `5.0` → 100. Always integer.

---

## Truthfulness floor

- Never invent skills, metrics, or experience the candidate doesn't claim
  somewhere in profile or corpus.
- If a JD field is missing, assume neutral (3) for that dimension and say so
  in the rationale.
- The `summary` field is one sentence — direct, specific, no fluff. Lead
  with the strongest fit signal or the biggest gap, not with platitudes.
