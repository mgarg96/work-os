// ====== KNOW MORE (#/know) + RUN HISTORY (#/runs, #/runs/:scope) ======
// Two pages, one file (they share helpers):
//   Know More   — lives in prompt-map.jsx; this file keeps PIPELINE (what each
//                 step reads / produces), which its info panels show.
//   Run History — every recorded `claude -p` call for a candidate /
//                 application (system prompt, exact input, raw output, timing).
// Old #/debug links are redirected by parseRoute in app.jsx. Server side: trace.mjs +
// routes/traces.mjs. Only calls made after tracing shipped are recorded.
const { useState: useStateD, useEffect: useEffectD, useMemo: useMemoD } = React;

const fmtMs = (ms) => ms == null ? "—" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
const fmtChars = (n) => n == null ? "—" : n < 1000 ? `${n} ch` : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k ch`;
const approxTokens = (n) => Math.round((n || 0) / 4);

// Pull the JSON the model wrapped in sentinels and pretty-print it.
function prettyOutput(raw) {
  if (!raw) return null;
  const m = raw.match(/<<<JSON>>>([\s\S]*?)<<<\/JSON>>>/);
  if (!m) return null;
  try { return JSON.stringify(JSON.parse(m[1].trim()), null, 2); } catch { return null; }
}

const CopyBtn = ({text, label = "Copy"}) => {
  const [done, setDone] = useStateD(false);
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={async (e) => {
      e.stopPropagation();
      try { await navigator.clipboard.writeText(text || ""); setDone(true); setTimeout(() => setDone(false), 1200); } catch {}
    }}>
      <Icon name={done ? "check" : "copy"} size={11}/> {done ? "Copied" : label}
    </button>
  );
};

const TextBlock = ({text, empty = "Nothing recorded."}) => (
  text ? <pre className="dbg-pre">{text}</pre> : <div className="dbg-empty">{empty}</div>
);

// One recorded LLM call, collapsible, with System / Input / Output tabs.
const CallCard = ({call, index}) => {
  const [open, setOpen] = useStateD(false);
  const [tab, setTab] = useStateD("input");
  const [sys, setSys] = useStateD(null);
  const [rawOut, setRawOut] = useStateD(false);
  useEffectD(() => {
    if (!open || tab !== "system" || sys != null || !call.promptSha) return;
    apiFetch(`/trace-prompts/${call.promptSha}`).then(r => setSys(r.text)).catch(() => setSys(""));
  }, [open, tab, sys, call.promptSha]);

  const pretty = useMemoD(() => prettyOutput(call.output), [call.output]);
  const inLen = (call.userMessage || "").length;
  const outLen = (call.output || "").length;
  const shown = tab === "system" ? sys : tab === "input" ? call.userMessage : tab === "error" ? [call.error, call.stderr].filter(Boolean).join("\n\n") : (pretty && !rawOut ? pretty : call.output);

  return (
    <div className={`dbg-call ${call.ok ? "" : "failed"} ${open ? "open" : ""}`}>
      <button type="button" className="dbg-call-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="dbg-idx">{index}</span>
        <Icon name={open ? "chevronDown" : "chevronRight"} size={11}/>
        <span className="dbg-step">{call.step}</span>
        {call.prompt && <span className="co-chip co-chip-quiet">{call.prompt}.md</span>}
        {call.fromCandidate && <span className="co-chip" title="Recorded while this was a candidate">from candidate</span>}
        <span className="dbg-spacer"/>
        {call.usage
          ? <span className="dbg-meta" title="Tokens the CLI reported for this call: everything sent → the answer">{call.usage.input.toLocaleString()} tok in → {call.usage.output.toLocaleString()} out</span>
          : <span className="dbg-meta" title="Characters in → out (≈ tokens; older calls have no measured count)">{fmtChars(inLen)} → {fmtChars(outLen)} · ≈{approxTokens(inLen).toLocaleString()} tok in</span>}
        <span className="dbg-meta">{fmtMs(call.durationMs)}</span>
        <span className={`dbg-status ${call.ok ? "ok" : "bad"}`}>{call.ok ? "ok" : "failed"}</span>
      </button>
      {open && (
        <div className="dbg-call-body">
          <div className="dbg-tabs">
            {[["system", "System prompt"], ["input", "Input message"], ["output", "Output"], ...(call.ok ? [] : [["error", "Error"]])].map(([k, l]) => (
              <button key={k} type="button" className={`dbg-tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{l}</button>
            ))}
            <span className="dbg-spacer"/>
            {tab === "output" && pretty && (
              <label className="filter-checkbox" style={{padding: 0}}>
                <input type="checkbox" checked={rawOut} onChange={e => setRawOut(e.target.checked)}/> <span>Raw</span>
              </label>
            )}
            <CopyBtn text={shown}/>
          </div>
          {tab === "system" && sys == null ? <div className="dbg-empty">Loading…</div> : <TextBlock text={shown}/>}
          <div className="dbg-foot">
            {new Date(call.at).toLocaleString()} · expects JSON: {call.expectJson ? "yes" : "no"}{call.promptSha ? ` · prompt snapshot ${call.promptSha}` : ""}
          </div>
        </div>
      )}
    </div>
  );
};

// The signal list (server/prompts/product-signals.md), for display.
const SIGNAL_NAMES = {
  outcome: "Outcome and impact, not output", judgment: "Judgment: what was worth building",
  customer: "First-hand customer contact", ai: "AI fluency with heft",
  builder: "Builder leverage and technical depth", systems: "Systems thinking and the core value",
  speed: "Speed and adaptation", leadership: "Leading without authority, trajectory",
};
const SCORE_WORD = {2: "shown up top", 1: "weak or buried", 0: "absent"};

// What the screen review concluded about this application's current CV, and
// what the code did with its corrections (tailor.mjs#reviewCv → app.cvReview).
const ReviewCard = ({review: r}) => {
  const [open, setOpen] = useStateD(true);
  const head = !r.ok ? "Review failed: the first draft was kept"
    : r.applied ? "Corrections applied to the CV"
    : "Corrections NOT applied: the first draft was kept";
  return (
    <section className="dbg-run">
      <div className="dbg-run-head">
        <span className="dbg-run-label">CV screen review</span>
        <span className="foot-meta">{new Date(r.at).toLocaleString()} · {head}</span>
      </div>
      <div className={`dbg-call ${r.ok && r.applied ? "" : "failed"} ${open ? "open" : ""}`}>
        <button type="button" className="dbg-call-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          <Icon name={open ? "chevronDown" : "chevronRight"} size={11}/>
          <span className="dbg-step">How a recruiter reads it: {r.screen?.verdict || "not scored"}{r.after?.verdict ? ` → ${r.after.verdict} after fixes` : ""}</span>
          <span className="dbg-spacer"/>
          <span className="dbg-meta">{(r.issues || []).length} issues · {r.words?.before} → {r.words?.after} words (Summary + Experience + Projects; target 620-720)</span>
        </button>
        {open && (
          <div className="dbg-call-body dbg-review-body">
            {!r.ok && <div>The review call failed ({r.reason}). Nothing was changed.</div>}
            {r.ok && !r.applied && <div><b>Why the corrections were rejected:</b> {r.reason}. The reviewer's findings below still apply to the draft you have.</div>}
            {r.screen?.takeaway && <div><b>Seven-second read:</b> {r.screen.takeaway} {r.screen.why}</div>}
            {r.after?.why && <div><b>After fixes:</b> {r.after.why}</div>}

            {(r.signals || []).length > 0 && <>
              <div className="dbg-review-h">Signals this reader screens for</div>
              <ul className="dbg-map-list">{r.signals.map((g, i) => (
                <li key={i}><b>{SIGNAL_NAMES[g.id] || g.id}</b>: {g.score == null ? "not scored" : `${g.score}/2, ${SCORE_WORD[g.score]}`}{g.where ? ` (${g.where})` : ""}{g.note ? `. ${g.note}` : ""}</li>
              ))}</ul>
            </>}

            {(r.issues || []).length > 0 && <>
              <div className="dbg-review-h">{r.applied ? "What was fixed" : "What the reviewer would fix"}</div>
              <ul className="dbg-map-list">{r.issues.map((x, i) => (
                <li key={i}><b>{x.where || "CV"}</b>: {x.problem}{x.fix ? ` → ${x.fix}` : ""}</li>
              ))}</ul>
            </>}

            {(r.gaps || []).length > 0 && <>
              <div className="dbg-review-h">Evidence your experience files are missing for this job</div>
              <ul className="dbg-map-list">{r.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
            </>}

            <div className="dbg-review-h">Number check (done in code, not by the LLM)</div>
            {(r.numberCheck?.final || []).length === 0
              ? <div>Every number in the CV appears in your profile, experience files or the posting.</div>
              : <ul className="dbg-map-list">{r.numberCheck.final.map((n, i) => (
                  <li key={i}><b>{n.number}</b> in {n.where} is not in your experience files: check it. "{n.text}"</li>
                ))}</ul>}

            {r.keywords?.final && <>
              <div className="dbg-review-h">ATS keyword check (done in code, exact match on the posting's spelling)</div>
              <div>{r.keywords.final.present.length} of {r.keywords.final.total} keywords you can back are on the CV{r.keywords.draft && r.keywords.draft.present.length !== r.keywords.final.present.length ? ` (the first draft had ${r.keywords.draft.present.length})` : ""}.</div>
              {r.keywords.final.missing.length > 0 && <div>Missing: {r.keywords.final.missing.join(", ")}</div>}
              {r.keywords.final.unbacked.length > 0 && <div>On the CV but not backed by your files: check {r.keywords.final.unbacked.join(", ")}</div>}
            </>}

            {r.audit && <>
              <div className="dbg-review-h">The writer's own notes (from the CV call)</div>
              <ul className="dbg-map-list">
                {(r.audit.signals || []).map((g, i) => <li key={"s" + i}>Planned <b>{SIGNAL_NAMES[g.id] || g.id}</b> in {g.shownIn}: {g.proof}</li>)}
                {(r.audit.cut || []).map((c, i) => <li key={"c" + i}>Left out: {c}</li>)}
                {(r.audit.gaps || []).map((c, i) => <li key={"g" + i}>Could not prove: {c}</li>)}
                {(r.audit.jdTerms || []).length > 0 && <li>JD terms used: {r.audit.jdTerms.join(", ")}</li>}
                {(r.audit.keywords?.missing || []).map((k, i) => <li key={"k" + i}>Keyword left off: <b>{k.term}</b>{k.need ? ` (${k.need})` : ""}</li>)}
                {(r.audit.rulesApplied || []).map((c, i) => <li key={"r" + i}>Your rule or answer applied: {c}</li>)}
              </ul>
            </>}
            <div className="dbg-foot">This card describes the CV as it was drafted. Edits you make in the editor afterwards are not re-reviewed.</div>
          </div>
        )}
      </div>
    </section>
  );
};

// Calls of one scope, grouped into runs (a draft, a regenerate, a scrape…).
const TraceDetail = ({scope, meta, navigate, onClear}) => {
  const [calls, setCalls] = useStateD(null);
  const [review, setReview] = useStateD(null);
  const [err, setErr] = useStateD(null);
  useEffectD(() => {
    let live = true;
    setCalls(null); setReview(null); setErr(null);
    const load = () => apiFetch(`/traces/${scope}`).then(r => { if (live) { setCalls(r.calls); setReview(r.review || null); } }).catch(e => { if (live) setErr(e.message || String(e)); });
    load();
    const t = setInterval(load, 8000);   // runs in progress keep adding calls
    return () => { live = false; clearInterval(t); };
  }, [scope]);

  const runs = useMemoD(() => {
    const m = new Map();
    for (const c of calls || []) {
      const k = c.run || c.id;
      if (!m.has(k)) m.set(k, {key: k, label: c.runLabel || c.step, calls: []});
      m.get(k).calls.push(c);
    }
    return [...m.values()];
  }, [calls]);

  if (err) return <div className="dbg-empty">Couldn't load this trace: {err}</div>;
  if (!calls) return <div className="dbg-empty">Loading…</div>;

  let n = 0;
  const totalMs = calls.reduce((t, c) => t + (c.durationMs || 0), 0);
  const measured = calls.length > 0 && calls.every(c => c.usage);
  const tokIn = calls.reduce((t, c) => t + (c.usage ? c.usage.input : approxTokens((c.userMessage || "").length)), 0);
  const failedCalls = calls.filter(c => !c.ok).length;
  return (
    <div>
      <div className="dbg-detail-head">
        <div>
          <div className="dbg-title">{meta?.company || scope}{meta?.title ? ` — ${meta.title}` : ""}</div>
          <div className="foot-meta">{meta?.kind || "scope"} · {scope}{meta && !meta.exists && meta.kind !== "other" ? " · deleted since" : ""}</div>
        </div>
        <div className="row" style={{gap: 8, flex: "none"}}>
          {meta?.exists && meta.kind === "application" && <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/app/${scope}`)}>Open application</button>}
          {meta?.exists && meta.kind === "candidate" && <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/candidates/${scope}`)}>Open candidate</button>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onClear(scope, meta?.company || scope)}><Icon name="trash" size={11}/> Clear this record</button>
        </div>
      </div>
      <div className="dbg-stats">
        <div className="dbg-stat"><b>{calls.length}</b><span>LLM call{calls.length === 1 ? "" : "s"}</span></div>
        <div className="dbg-stat"><b>{runs.length}</b><span>run{runs.length === 1 ? "" : "s"}</span></div>
        <div className="dbg-stat"><b>{fmtMs(totalMs)}</b><span>total time</span></div>
        <div className="dbg-stat"><b>{measured ? "" : "≈"}{tokIn.toLocaleString()}</b><span>{measured ? "tokens sent (measured)" : "tokens sent (estimate; older calls are not measured)"}</span></div>
        <div className={`dbg-stat ${failedCalls ? "bad" : ""}`}><b>{failedCalls}</b><span>failed</span></div>
      </div>
      {calls.length === 0 && <div className="dbg-empty">No LLM calls recorded for this one yet.</div>}
      {review && <ReviewCard review={review}/>}
      {runs.map(r => {
        const first = r.calls[0];
        const total = r.calls.reduce((s, c) => s + (c.durationMs || 0), 0);
        const failed = r.calls.filter(c => !c.ok).length;
        return (
          <section key={r.key} className="dbg-run">
            <div className="dbg-run-head">
              <span className="dbg-run-label">{r.label}</span>
              <span className="foot-meta">{new Date(first.at).toLocaleString()} · {r.calls.length} call{r.calls.length === 1 ? "" : "s"} · {fmtMs(total)}{failed ? ` · ${failed} failed` : ""}</span>
            </div>
            {r.calls.map(c => <CallCard key={c.id} call={c} index={++n}/>)}
          </section>
        );
      })}
    </div>
  );
};

const RunsView = ({scopeParam, navigate, onClear}) => {
  const [list, setList] = useStateD(null);
  const [q, setQ] = useStateD("");
  useEffectD(() => {
    let live = true;
    const load = () => apiFetch("/traces").then(r => { if (live) setList(r.scopes); }).catch(() => { if (live) setList([]); });
    load();
    const t = setInterval(load, 10000);
    return () => { live = false; clearInterval(t); };
  }, []);
  const [kind, setKind] = useStateD("all");
  const counts = useMemoD(() => {
    const c = {all: (list || []).length, application: 0, candidate: 0};
    for (const x of list || []) if (c[x.kind] != null) c[x.kind]++;
    return c;
  }, [list]);
  const shown = useMemoD(() => {
    const s = q.trim().toLowerCase();
    return (list || []).filter(x => kind === "all" || x.kind === kind)
      .filter(x => x.scope !== "unscoped" || !s).filter(x => !s || `${x.company || ""} ${x.title || ""} ${x.scope}`.toLowerCase().includes(s));
  }, [list, q, kind]);
  const selected = scopeParam || shown[0]?.scope;
  const meta = (list || []).find(x => x.scope === selected);

  return (
    <div className="dbg-runs">
      <aside className="dbg-list">
        <div className="filter-search-wrap" style={{margin: "0 0 8px"}}>
          <Icon name="search" size={12}/>
          <input type="search" className="filter-search" placeholder="Search company / role" value={q} onChange={e => setQ(e.target.value)} aria-label="Search runs"/>
        </div>
        <div className="list-filters compact dbg-kind" role="tablist" aria-label="Show">
          {[["all", "All"], ["application", "Applications"], ["candidate", "Candidates"]].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "active" : ""} onClick={() => setKind(k)}>{l}<span className="count">{counts[k]}</span></button>
          ))}
        </div>
        {list == null && <div className="dbg-empty">Loading…</div>}
        {list && list.length === 0 && (
          <div className="dbg-empty">Nothing recorded yet. Scrape a posting, re-read a JD or draft an application and its steps appear here.</div>
        )}
        {list && list.length > 0 && shown.length === 0 && <div className="dbg-empty">No runs match.</div>}
        {shown.map(x => (
          <button key={x.scope} type="button" className={`dbg-list-item ${x.scope === selected ? "active" : ""}`} onClick={() => navigate(`/runs/${x.scope}`)} aria-current={x.scope === selected ? "true" : undefined}>
            <div className="dbg-list-title">{x.company || (x.scope === "unscoped" ? "Unlinked calls" : x.scope)}</div>
            {x.title && <div className="dbg-list-sub">{x.title}</div>}
            <div className="dbg-list-sub dbg-list-meta">
              <span className={`dbg-kind-dot ${x.kind}`}/>{x.kind}{!x.exists && x.kind !== "other" ? " (deleted)" : ""} · {fmtRelative(x.updatedAt)}
            </div>
          </button>
        ))}
      </aside>
      <div className="dbg-main">
        {selected ? <TraceDetail key={selected} scope={selected} meta={meta} navigate={navigate} onClear={onClear}/> : <div className="dbg-empty">Pick a run on the left.</div>}
      </div>
    </div>
  );
};

// The pipeline, in order, with what each step reads. Kept in step with
// scrape.mjs / brief.mjs / tailor.mjs / fit.mjs.
const PIPELINE = [
  {n: "0", title: "The signal list (what every step is written to prove)", prompt: "product-signals.md (included by steps 1, 2, 3 and section rewrites)", llm: false,
   inputs: ["Eight signals a product-leader CV has to show today: outcome and impact (not output), judgment, first-hand customer contact, AI fluency with heft, builder leverage, systems thinking, speed and adaptation, leading without authority",
            "For each: what counts as evidence and what does not, plus the anti-signals (keyword salad, polish without specifics, responsibility lists)",
            "Edit it in Thought Process (it is a shared file under several steps): the job read, the CV, the screen review and section rewrites all change with it",
            "Where it came from: docs/pm-signals-research-2026-12.md (8 Lenny's Podcast episodes + hiring research)"],
   output: "A shared definition of a strong CV, instead of a keyword count"},
  {n: "F", title: "Fetch the job post", prompt: null, llm: false,
   inputs: ["LinkedIn: the public guest job fragment (no sign-in); else the live page via Playwright", "Fallbacks: pasted JD text or an uploaded file"],
   output: "Readable page text"},
  {n: "1", title: "Read + Fit", prompt: "extract-posting.md, then job-read.md (+ role-lens.md, product-signals.md, fit-rubric.md) and company-lookup.md", llm: true,
   inputs: ["Runs by itself as soon as a posting is fetched, so the candidate card shows a fit score and everything is ready when you open it",
            "First the page text is turned into fields (title, company, requirements, role type): a small, fast call, so the candidate appears at once",
            "Then the job read: the posting, the role type, every employer's overview.md, projects.md, metrics.md and case-study.md (each ≤ 14,000 characters), your profile without traits, and your resume playbook",
            "Alongside it, the web lookup: the company name, site, job title and JD go to a call that may search the web. It gets nothing about you",
            "The web lookup is shown to you only. It is never sent to step 2: the CV is argued from the posting alone"],
   output: "A fit score 0-100 (dimension scores from the LLM; the number and verdict are computed in code), what the company does, what the role asks for and what it is meant to change, 3 must-haves, the 4 signals this reader screens hardest for (strong / partial / gap), a requirement-by-requirement match, the ATS keywords (which you can back and which you cannot), 2-3 questions for you. From the web: what the company does today, where it is heading, what this role would change, and anything worth knowing before applying, with sources"},
  {n: "You", title: "You decide, then answer the questions (Candidates → Review & draft)", prompt: null, llm: false,
   inputs: ["Use the fit score, the requirement match and the web lookup to decide whether to apply", "Answer every question: drafting stays off until you have", "Give each answer a reach: this job only, every CV from now on (a rule in your resume playbook) or a fact about your experience (evidence from now on)", "Optionally: extra instructions for this CV, which employers to include, role type"],
   output: "Your answers (saved with the application) and any new playbook rules or facts (Profile → Resume playbook)"},
  {n: "2", title: "Positioning + CV", prompt: "generate-cv.md (+ cv-summary-rules.md, role-lens.md, product-signals.md)", llm: true,
   inputs: ["Profile JSON (without traits, filtered by your context choices), full posting JSON, context mask, role type, the job read from step 1 (ask, signals, requirement match, keywords), your answers, your resume playbook, career narrative pre_inc42.md (≤ 8,000 characters), traits",
            "Experience files: all 8 files for your two most recent roles and for any older employer the job read named as the best proof of a signal; overview + metrics only for the other older roles",
            "Part A, the pitch: names the hire this reader wants and what the role is meant to change, takes stock of what is true, drafts three angles, tests them and picks one, then plans where each signal, must-have and keyword goes",
            "Part B, the CV: a Summary that says who you are and why you fit (at most two numbers), outcome-first bullets (one outcome, at most two numbers each), the two most recent roles carrying the page, every keyword you can back in the posting's exact spelling",
            "Makes the strongest case the facts allow; never invents a fact. Traits are used for the Summary only"],
   output: "The pitch (with why it won, the two angles turned down and anything it assumed), the CV sections, and an audit (which signal is shown where, what was cut, gaps, keywords used and left off, which of your rules and answers were applied)"},
  {n: "3", title: "CV screen review", prompt: "review-cv.md (+ role-lens.md, product-signals.md)", llm: true,
   inputs: ["Posting, role type, the job read and the pitch step 2 chose", "The CV from step 2", "The same experience files step 2 was given (to fact-check), your answers and your playbook",
            "Two checks done in code and handed to the reviewer: every number in the draft that is not in your sources, and which keywords you can back are missing",
            "Then code decides whether to take the corrections (tailor.mjs#reviewCv): rejected if they change the sections, add / remove an Experience entry, change a role, employer or date, or introduce a number that is not in your sources. Education is always kept as drafted. If rejected or the call fails, the step 2 draft is kept"],
   output: "A seven-second recruiter verdict (advance / borderline / pass), a 0-2 score per signal, a list of issues with the fix for each, evidence gaps, the ATS keyword count, and the corrected CV you see in the editor. Saved as app.cvReview and shown on this application's Run History"},
  {n: "CL", title: "Cover letter (only when you ask)", prompt: "generate-cl.md (+ role-lens.md)", llm: true,
   inputs: ["Not written during drafting: Editor → Cover letter → Write cover letter", "Profile, posting, context mask, role type, the pitch the CV was written to, career narrative, traits block", "Experience files, trimmed to what the letter uses: overview, case-study, challenges and metrics; older roles as overview + metrics only", "Your optional instructions"],
   output: "title, addressee, subject, body"},
  {n: "Fit", title: "Re-score the fit (only when you ask)", prompt: "evaluate-fit.md (+ role-lens.md, fit-rubric.md)", llm: true,
   inputs: ["Editor → Recompute fit, and during drafting only if the application has no score yet (older applications, or your own instructions written before the brief was built)", "Posting", "Profile", "Experience files: overview, metrics, skills and projects (older roles: overview + metrics only)", "Career narrative", "Same rubric as step 1 (fit-rubric.md)"],
   output: "Score 0–100, dimension scores, verdict, summary"},
  {n: "Later", title: "Editor rewrites", prompt: "regenerate-cv-section.md (+ cv-summary-rules.md, role-lens.md, product-signals.md), generate-cl.md, generate-email.md, generate-linkedin-message.md, generate-referral-question.md", llm: true,
   inputs: ["The pitch this CV was written to (with its ranked signals), your answers, your playbook and your feedback text", "Narrower corpus file sets per section", "CV section rewrites follow the same bullet, length and Summary rules as step 2; they are not screen-reviewed"],
   output: "One section / document at a time"},
  {n: "Gem", title: "Refine with Gemini (About: always, as the last drafting step; other parts: only when you ask)", prompt: "refine-gemini.md", llm: true,
   inputs: ["Sent to Google's Gemini, not Claude, for positioning and wording only (the content is already decided): the job posting, the pitch this CV makes, the keywords you can claim, your playbook rules and the whole CV as context", "The one part to reword: the Summary, one role's bullets, one project, the Skills rows or the cover letter, plus your optional note", "Not sent: your experience files, profile or contact details, so it has nothing to add facts from", "Checked in code: a number that was not already in the part is rejected and nothing is saved; a role keeps its title, employer, dates and bullet count; Skills keep their labels and gain no new skill"],
   output: "About: always the tight, high-impact version, applied automatically after the screen review and after Regenerate summary; if Gemini fails, adds a number or drops a keyword, the drafted About stands and the application page says so. Other parts: reworded only when you press the button (Change log → Revert undoes it)"},
];

// #/runs[/:scope] — recorded LLM calls per application / candidate.
const RunHistoryPage = ({navigate, params, addToast}) => {
  const [version, setVersion] = useStateD(0);       // bump to reload the list after clearing
  const [busy, setBusy] = useStateD(false);
  // scope = one application / candidate; no scope = everything.
  const clear = async (scope, name) => {
    const ok = window.confirm(scope
      ? `Clear the recorded LLM calls for ${name}?\n\nThe application or candidate itself is not changed. This can't be undone.`
      : "Clear all run history?\n\nEvery recorded LLM call is removed. Applications, candidates and documents are not changed. This can't be undone.");
    if (!ok || busy) return;
    setBusy(true);
    try {
      const r = await apiFetch(scope ? `/traces/${scope}` : "/traces", {method: "DELETE"});
      addToast?.(scope ? `Cleared the run history for ${name}.` : `Run history cleared (${r.removed} record${r.removed === 1 ? "" : "s"}).`);
      navigate("/runs");
      setVersion(v => v + 1);
    } catch (e) { addToast?.(`Couldn't clear: ${e.message || e}`); }
    finally { setBusy(false); }
  };
  return (
    <main className="main wide">
      <div className="dbg-page-head">
        <div>
          <h1 className="page-h1">Run History</h1>
          <p className="page-sub">Every LLM call behind each application and candidate: what was sent, what came back and how long it took.</p>
        </div>
        <div className="row" style={{gap: 8}}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate("/know")}><Icon name="book" size={12}/> How the steps work</button>
          <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => clear()}><Icon name="trash" size={12}/> Clear history</button>
        </div>
      </div>
      <RunsView key={version} scopeParam={params.scope} navigate={navigate} onClear={clear}/>
    </main>
  );
};

Object.assign(window, {RunHistoryPage});
