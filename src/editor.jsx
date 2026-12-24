// Editor page — tabbed editor (Cover letter | CV | Job posting) for a single application.
// Phase 14 simplification: no diff UI, no versions, no LLM redraft. Fields are always
// editable; every keystroke autosaves through dispatchAndPersist. Approve & generate PDF
// per tab; Export PDF in the topbar gates on whether at least one PDF has been rendered.
const { useState: useStateE, useMemo: useMemoE, useEffect: useEffectE } = React;

// Manual-override panel for the structured company metadata that powers the
// board's filter rail. Editing any field dispatches UPDATE_APP_COMPANY (a
// no-op in the reducer beyond updating local state) which dispatchAndPersist
// debounces into a PATCH /api/apps/:id. The server PATCH route auto-logs the
// edit as a revertable `company-meta-edit` log entry.
//
// `setLocalApp` is the synchronous local-state mirror — we update both the
// optimistic store (so the form is responsive) and the persistence pipeline.
// Company tab of the application's side panel: what is known about the
// company. Facts come from the posting (and, for candidates created before
// 19 Dec 2026, a one-time read of the LinkedIn company page); the notes below
// them come from the web lookup made at Read + Fit (app.companyLookup).
const companySizeLabel = (n) => {
  if (typeof n !== "number" || !(n > 0)) return "";
  const bands = [[1, 10], [11, 50], [51, 200], [201, 500], [501, 1000], [1001, 5000], [5001, 10000]];
  const b = bands.find(([lo, hi]) => n >= lo && n <= hi);
  return b ? `${b[0].toLocaleString()}-${b[1].toLocaleString()} employees` : "10,000+ employees";
};
const CompanyPane = ({app, editing, onToggleEdit, editor}) => {
  const d = app.companyLookup || null;
  const year = new Date().getFullYear();
  const site = app.companyWebsite ? (/^https?:/.test(app.companyWebsite) ? app.companyWebsite : `https://${app.companyWebsite}`) : "";
  const facts = [
    ["Industry", app.companyIndustry],
    ["Stage", app.companyStage],
    ["Size", companySizeLabel(app.companyHeadcount)],
    ["Headquarters", app.companyHQ],
    ["Founded", typeof app.companyFounded === "number" ? `${app.companyFounded} (${year - app.companyFounded} years)` : ""],
    ["Funding", app.companyFunding],
  ].filter(([, v]) => v);
  const missing = ["Industry", "Stage", "Size", "Headquarters", "Founded"].filter(k => !facts.some(([f]) => f === k));
  const news = (n, i) => (
    <li key={i}>
      <span className="rd-news-head">{n.headline}</span>{n.date && <span className="rd-news-date">{n.date}</span>}
      {n.detail && <div className="rd-small">{n.detail}</div>}
      {n.url && <a className="rd-news-src" href={n.url} target="_blank" rel="noreferrer">{(() => { try { return new URL(n.url).hostname.replace(/^www\./, ""); } catch { return "source"; } })()}</a>}
    </li>
  );
  return (
    <div className="ap-posting ap-co">
      <div className="ap-posting-head">
        <div>
          <div className="ap-posting-title">{app.company}</div>
          {app.companyMeta && <div className="rd-small">{app.companyMeta}</div>}
        </div>
        <div className="ap-co-links">
          {site && <a className="btn btn-ghost btn-sm" href={site} target="_blank" rel="noreferrer"><Icon name="link" size={12}/> Website</a>}
          <a className="btn btn-ghost btn-sm" href={`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(app.company || "")}`} target="_blank" rel="noreferrer" title="Search for this company on LinkedIn"><Icon name="linkedin" size={12}/> LinkedIn</a>
        </div>
      </div>
      {facts.length > 0 && (
        <dl className="ap-co-facts">
          {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      {missing.length > 0 && <div className="rd-small">Not known: {missing.join(", ").toLowerCase()}. Add {missing.length === 1 ? "it" : "them"} under "Edit details".</div>}
      {d ? (
        <>
          {d.what && <div className="rd-block"><div className="label">What the company does today</div><div className="rd-text">{d.what}</div></div>}
          {d.direction && <div className="rd-block"><div className="label">Where it is heading</div><div className="rd-text">{d.direction}</div></div>}
          {d.roleFit && <div className="rd-block"><div className="label">What this role would change</div><div className="rd-text">{d.roleFit}</div></div>}
          <div className="rd-block">
            <div className="label">Worth knowing</div>
            {(d.watch || []).length > 0 ? <ul className="rd-news warn">{d.watch.map(news)}</ul> : <div className="rd-text">Nothing concerning turned up in the search.</div>}
          </div>
          {(d.good || []).length > 0 && <div className="rd-block"><div className="label">In its favour</div><ul className="rd-news">{d.good.map(news)}</ul></div>}
          <div className="rd-small">
            From a web search{d.checkedAt ? ` on ${new Date(d.checkedAt).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"})}` : ""}{d.confidence && d.confidence !== "high" ? `, ${d.confidence} confidence` : ""}. Shown to you only: the CV is argued from the posting alone.
          </div>
        </>
      ) : (
        <div className="rd-small">No web lookup was saved with this application (it was drafted before the lookup existed, or the lookup had not finished).</div>
      )}
      <div className="rd-block">
        <button type="button" className="rd-link" aria-expanded={editing} onClick={onToggleEdit}>{editing ? "Hide editing" : "Edit details and role type"}</button>
        {editing && editor}
      </div>
    </div>
  );
};

const CompanyEditPanel = ({app, dispatch}) => {
  // Mirror keystrokes into local state immediately so the inputs feel native;
  // dispatch the persistence-bearing action alongside so the disk catches up.
  const [draft, setDraft] = useStateE({
    companyStage:     app.companyStage     || "",
    companyHeadcount: (typeof app.companyHeadcount === "number") ? String(app.companyHeadcount) : "",
    companyHQ:        app.companyHQ        || "",
    companyFunding:   app.companyFunding   || "",
    companyIndustry:  app.companyIndustry  || "",
    companyWebsite:   app.companyWebsite   || "",
    jobCountry:       app.jobCountry       || "",
    remoteOk:         !!app.remoteOk,
  });

  // If the app updates from elsewhere (e.g. generation completes, server
  // hydrate) reset the draft so it reflects the new ground truth.
  useEffectE(() => {
    setDraft({
      companyStage:     app.companyStage     || "",
      companyHeadcount: (typeof app.companyHeadcount === "number") ? String(app.companyHeadcount) : "",
      companyHQ:        app.companyHQ        || "",
      companyFunding:   app.companyFunding   || "",
      companyIndustry:  app.companyIndustry  || "",
      companyWebsite:   app.companyWebsite   || "",
      jobCountry:       app.jobCountry       || "",
      remoteOk:         !!app.remoteOk,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.id, app.companyStage, app.companyHeadcount, app.companyHQ, app.companyFunding, app.companyIndustry, app.companyWebsite, app.jobCountry, app.remoteOk]);

  const update = (key, value, patchOverride) => {
    setDraft(d => ({...d, [key]: value}));
    const patch = patchOverride || {[key]: value};
    dispatch({type: "UPDATE_APP_COMPANY", appId: app.id, patch});
  };

  const onHeadcountChange = (raw) => {
    setDraft(d => ({...d, companyHeadcount: raw}));
    const n = raw.trim() === "" ? null : Number(raw.replace(/[^\d]/g, ""));
    const value = (typeof n === "number" && isFinite(n) && n > 0) ? n : null;
    dispatch({type: "UPDATE_APP_COMPANY", appId: app.id, patch: {companyHeadcount: value}});
  };

  return (
    <div className="company-edit-panel">
      <div className="label">Company info — used by the board filters</div>
      <p style={{margin: "2px 0 12px", fontSize: 12, color: "var(--ink-3)"}}>
        Auto-extracted on scrape. Override anything that looks off — the change is saved as you type and shows up as a revertable entry in the change log.
      </p>
      <div className="cep-grid">
        <label className="cep-field">
          <span>Company stage</span>
          <select value={draft.companyStage} onChange={(e) => update("companyStage", e.target.value)}>
            <option value="">— unknown —</option>
            <option value="early">Early (Seed/A)</option>
            <option value="growth">Growth (Series B/C)</option>
            <option value="late">Late (Series D+ / pre-IPO)</option>
            <option value="enterprise">Enterprise / Public</option>
            <option value="mnc">MNC (very large)</option>
          </select>
        </label>
        <label className="cep-field">
          <span>Headcount (~employees)</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="e.g. 250"
            value={draft.companyHeadcount}
            onChange={(e) => onHeadcountChange(e.target.value)}
          />
        </label>
        <label className="cep-field">
          <span>Headquarters</span>
          <input
            type="text"
            placeholder="City, Country"
            value={draft.companyHQ}
            onChange={(e) => update("companyHQ", e.target.value)}
          />
        </label>
        <label className="cep-field">
          <span>Funding</span>
          <input
            type="text"
            placeholder="e.g. Series B · $50M raised"
            value={draft.companyFunding}
            onChange={(e) => update("companyFunding", e.target.value)}
          />
        </label>
        <label className="cep-field">
          <span>Industry</span>
          <input
            type="text"
            placeholder="e.g. Fintech"
            value={draft.companyIndustry}
            onChange={(e) => update("companyIndustry", e.target.value)}
          />
        </label>
        <label className="cep-field">
          <span>Website</span>
          <input
            type="url"
            placeholder="https://…"
            value={draft.companyWebsite}
            onChange={(e) => update("companyWebsite", e.target.value)}
          />
        </label>
        <label className="cep-field">
          <span>Job country</span>
          <input
            type="text"
            placeholder="e.g. India"
            value={draft.jobCountry}
            onChange={(e) => update("jobCountry", e.target.value)}
          />
        </label>
        <label className="cep-field cep-field-checkbox">
          <input
            type="checkbox"
            checked={draft.remoteOk}
            onChange={(e) => update("remoteOk", e.target.checked)}
          />
          <span>Remote-friendly</span>
        </label>
      </div>
    </div>
  );
};

// Generic inline "feedback + regenerate" row — reused everywhere a single
// section/entry/document can be redone with one-time feedback: each CV
// section/entry below, and the whole-document Cover letter / Email /
// LinkedIn regenerate actions further down. The feedback text is local
// component state only — it is never dispatched, never sent anywhere except
// as the body of the one regenerate call, and is cleared after a successful
// call. Nothing about it is saved; a page refresh loses it, by design.
// `compact` (the CV editor): a quiet text button that opens the feedback box
// in place, so a regenerate costs no room until it is asked for.
const RegenerateBar = ({onRegenerate, label = "Regenerate", placeholder = "Optional feedback for this regenerate…", compact = false, onRefine = null}) => {
  const [feedback, setFeedback] = useStateE("");
  const [busy, setBusy] = useStateE(false);
  const [open, setOpen] = useStateE(false);
  // "Refine with Gemini": a second model rewords this part (POST /docs/:id/refine).
  const [refining, setRefining] = useStateE(false);
  const refine = async () => {
    if (busy || refining || !onRefine) return;
    setRefining(true);
    try { await onRefine(feedback.trim()); setFeedback(""); setOpen(false); }
    catch (e) { /* onRefine toasts its own failure; keep the note for a retry */ }
    finally { setRefining(false); }
  };
  const refineBtn = (cls) => onRefine && (
    <button type="button" className={cls} onClick={refine} disabled={busy || refining}
      title="Gemini rewords this part for better writing, using the job and the pitch as context. It adds no facts: a new number or skill is rejected.">
      <Icon name={refining ? "refresh" : "sparkle"} size={11} className={refining ? "spin" : ""}/> {refining ? "Refining…" : "Refine with Gemini"}
    </button>
  );

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onRegenerate(feedback.trim());
      setFeedback(""); // one-time — cleared once it's been used
      setOpen(false);
    } catch (e) {
      // onRegenerate already toasts its own failure; keep the feedback text
      // so the user doesn't have to retype it before retrying.
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    if (!open) return (
      <>
        <button type="button" className="cvx-link" onClick={() => setOpen(true)} disabled={refining}><Icon name="sparkle" size={11}/> {label}</button>
        {refineBtn("cvx-link cvx-gem")}
      </>
    );
    return (
      <div className="cvx-regen">
        <input
          className="input" autoFocus value={feedback} disabled={busy || refining}
          onChange={(e)=>setFeedback(e.target.value)}
          onKeyDown={(e)=>{ if (e.key === "Enter") { e.preventDefault(); run(); } if (e.key === "Escape" && !busy) setOpen(false); }}
          placeholder="What should change? Optional: press Enter to regenerate as it is"
          aria-label={`Feedback for: ${label}`}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={run} disabled={busy || refining}>
          <Icon name={busy ? "refresh" : "sparkle"} size={11} className={busy ? "spin" : ""}/> {busy ? "Regenerating…" : label}
        </button>
        {refineBtn("btn btn-secondary btn-sm cvx-gem")}
        {!busy && !refining && <button type="button" className="cvx-ic" onClick={() => setOpen(false)} title="Cancel" aria-label="Cancel"><Icon name="x" size={12}/></button>}
      </div>
    );
  }

  return (
    <div className="row" style={{gap: 6, marginTop: 6, alignItems: "center"}}>
      <input
        className="input"
        value={feedback}
        onChange={(e)=>setFeedback(e.target.value)}
        onKeyDown={(e)=>{ if (e.key === "Enter") { e.preventDefault(); run(); } }}
        placeholder={placeholder}
        style={{flex: 1, fontSize: 12, padding: "6px 10px"}}
        disabled={busy}
      />
      <button className="btn btn-ghost btn-sm" onClick={run} disabled={busy || refining} style={{flexShrink: 0}}>
        <Icon name={busy ? "refresh" : "sparkle"} size={11}/> {busy ? "Regenerating…" : label}
      </button>
      {refineBtn("btn btn-ghost btn-sm cvx-gem")}
    </div>
  );
};

// CV structured editor — used permanently on the CV tab.
// Each change dispatches UPDATE_DOC_SECTIONS; the App's dispatchAndPersist
// debounces a PATCH to /api/docs/:id 800ms later.
//
// Section/entry-level regenerate: each call hits its own narrow endpoint
// (server/routes/docs.mjs) and gets back the FULL updated {doc, app} — the
// server is the source of truth for the new content, so on success we just
// dispatch ADD_GENERATED_DOC wholesale rather than trying to merge the one
// changed piece into local state ourselves (avoids any chance of drifting
// from what was actually written to disk).
// "8+ years": whole years since the earliest role in the profile started.
// Same rule as server/render.mjs#totalExperienceLabel, which prints it beside
// the Experience heading on the PDF.
const cvTotalExperience = (experience) => {
  let first = Infinity;
  for (const e of (experience || [])) {
    const t = Date.parse("1 " + String(e?.from || "").trim());
    if (!Number.isNaN(t)) first = Math.min(first, t);
  }
  if (!Number.isFinite(first)) return "";
  const years = Math.floor((Date.now() - first) / (365.25 * 24 * 3600 * 1000));
  return years >= 1 ? `${years}+ years` : "";
};

// Icon-only tool button used across the CV editor rows.
const IcBtn = ({icon, title, onClick, disabled}) => (
  <button type="button" className="cvx-ic" onClick={onClick} disabled={disabled} title={title} aria-label={title}><Icon name={icon} size={12}/></button>
);

const CVEditor = ({doc, dispatch, headline, addToast, totalExperience = ""}) => {
  const sections = doc.sections || [];

  const commit = (next) => {
    dispatch({type: "UPDATE_DOC_SECTIONS", docId: doc.id, sections: next});
  };

  const regenerate = async (endpoint, body, successMsg) => {
    try {
      const out = await apiFetch(`/docs/${doc.id}/${endpoint}`, {method: "POST", body});
      dispatch({type: "ADD_GENERATED_DOC", app: out.app, doc: out.doc});
      addToast?.(successMsg);
    } catch (e) {
      addToast?.(endpoint === "refine" ? `Not refined: ${e.message || e}` : `Regenerate failed: ${e.message || e}`);
      throw e; // let RegenerateBar know it failed (keeps the feedback text for retry)
    }
  };

  const refine = (body) => (feedback) => regenerate("refine", {...body, feedback}, "Refined with Gemini.");

  const updateSection = (si, patch) => {
    commit(sections.map((s, i) => i === si ? {...s, ...patch} : s));
  };
  const removeSection = (si) => {
    if (!confirm("Remove this section?")) return;
    commit(sections.filter((_, i) => i !== si));
  };
  const addSection = () => {
    const id = "section-" + Date.now().toString(36);
    commit([...sections, {id, name: "New section", entries: []}]);
  };

  const updateEntry = (si, ei, patch) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j === ei ? {...e, ...patch} : e),
    }));
  };
  const removeEntry = (si, ei) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.filter((_, j) => j !== ei),
    }));
  };
  const addJobEntry = (si) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: [...s.entries, {role: "Role", org: "Org", when: "", bullets: [""]}],
    }));
  };
  const addKvEntry = (si) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: [...s.entries, {kvs: [["Key", "Value"]]}],
    }));
  };

  const moveBullet = (si, ei, fromIdx, delta) => {
    const toIdx = fromIdx + delta;
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((entry, j) => {
        if (j !== ei) return entry;
        if (toIdx < 0 || toIdx >= (entry.bullets || []).length) return entry;
        const next = [...entry.bullets];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return { ...entry, bullets: next };
      }),
    }));
  };

  const updateBullet = (si, ei, bi, value) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j !== ei ? e : {...e, bullets: e.bullets.map((b, k) => k === bi ? value : b)}),
    }));
  };
  const removeBullet = (si, ei, bi) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j !== ei ? e : {...e, bullets: e.bullets.filter((_, k) => k !== bi)}),
    }));
  };
  const addBullet = (si, ei) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j !== ei ? e : {...e, bullets: [...(e.bullets || []), ""]}),
    }));
  };

  const updateKv = (si, ei, ki, idx, value) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j !== ei ? e : {
        ...e,
        kvs: e.kvs.map((kv, k) => k !== ki ? kv : (idx === 0 ? [value, kv[1]] : [kv[0], value])),
      }),
    }));
  };
  const removeKv = (si, ei, ki) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j !== ei ? e : {...e, kvs: e.kvs.filter((_, k) => k !== ki)}),
    }));
  };
  const addKv = (si, ei) => {
    commit(sections.map((s, i) => i !== si ? s : {
      ...s,
      entries: s.entries.map((e, j) => j !== ei ? e : {...e, kvs: [...(e.kvs || []), ["Key", "Value"]]}),
    }));
  };

  // Compact layout (24 Dec 2026): the CV pane shares the page with the job
  // posting panel, so the editor reads like the page itself. Fields have no
  // box until hovered or focused, text areas grow with their text
  // (`field-sizing`), and row tools appear on hover or keyboard focus.
  return (
    <div className="cv-editor cvx">
      {sections.map((sec, si) => {
        const isSummary = sec.id === "summary";
        const isProjects = sec.id === "projects";
        const isSkills = sec.id === "skills";
        const isExperience = sec.id === "experience";
        const entries = sec.entries || [];
        return (
        <section className="cvx-sec" key={sec.id || si}>
          <header className="cvx-sec-head">
            {isSummary
              ? <div className="cvx-sec-name">About</div>
              : <input className="cvx-f cvx-sec-name" value={sec.name || ""} aria-label="Section heading" onChange={(e)=>updateSection(si, {name: e.target.value})}/>}
            {isExperience && totalExperience && (
              <span className="co-chip co-chip-quiet" title="Total experience, counted from the start of your earliest role. Printed beside this heading on the PDF.">{totalExperience}</span>
            )}
            <span className="cvx-tools cvx-sec-tools">
              {(!isSummary || entries.length === 0) && <>
                <button type="button" className="cvx-link" onClick={()=>addJobEntry(si)} title="Add an entry with a role, organisation, dates and bullets"><Icon name="plus" size={11}/> Role</button>
                <button type="button" className="cvx-link" onClick={()=>addKvEntry(si)} title="Add a group of label and text rows"><Icon name="plus" size={11}/> Rows</button>
              </>}
              <IcBtn icon="trash" title="Remove section" onClick={()=>removeSection(si)}/>
            </span>
          </header>

          {entries.map((entry, ei) => entry.kvs ? (
            <div key={ei} className="cvx-entry">
              {entry.kvs.map(([k, v], ki) => (
                <div key={ki} className={`cvx-row ${isSummary ? "solo" : "kv"}`}>
                  {!isSummary && <input className="cvx-f cvx-k" value={k} aria-label="Label" onChange={(e)=>updateKv(si, ei, ki, 0, e.target.value)}/>}
                  <textarea className="cvx-f cvx-t" value={v} rows={1} aria-label={isSummary ? "About" : `Text for ${k}`} onChange={(e)=>updateKv(si, ei, ki, 1, e.target.value)}/>
                  {!isSummary && <span className="cvx-tools"><IcBtn icon="trash" title="Remove row" onClick={()=>removeKv(si, ei, ki)}/></span>}
                  {/* Projects collapsed into one combined kv entry (verbatim/skip-tailoring
                      CVs only): "each project" means each row here, so the bar is per-row. */}
                  {isProjects && (
                    <div className="cvx-foot wide">
                      <RegenerateBar compact label="Regenerate this project" onRefine={refine({part: "project", entryIndex: ei, rowIndex: ki})} onRegenerate={(feedback) => regenerate("regenerate-project", {entryIndex: ei, rowIndex: ki, feedback}, "Project regenerated.")}/>
                    </div>
                  )}
                </div>
              ))}
              <div className="cvx-foot">
                {isSummary && <RegenerateBar compact label="Regenerate summary" onRefine={refine({part: "summary"})} onRegenerate={(feedback) => regenerate("regenerate-summary", {feedback}, "Summary regenerated.")}/>}
                {!isSummary && <button type="button" className="cvx-link" onClick={()=>addKv(si, ei)}><Icon name="plus" size={11}/> Add row</button>}
                {isSkills && <RegenerateBar compact label="Regenerate skills" onRefine={refine({part: "skills"})} onRegenerate={(feedback) => regenerate("regenerate-skills", {feedback}, "Skills regenerated.")}/>}
                {!isSummary && <button type="button" className="cvx-link cvx-end" onClick={()=>removeEntry(si, ei)}><Icon name="trash" size={11}/> Remove group</button>}
              </div>
            </div>
          ) : (
            <div key={ei} className="cvx-entry">
              <div className={`cvx-entry-head ${isProjects ? "two" : ""}`}>
                <input className="cvx-f cvx-role" value={entry.role || ""} placeholder="Role" aria-label="Role" onChange={(e)=>updateEntry(si, ei, {role: e.target.value})}/>
                <input className="cvx-f cvx-org" value={entry.org || ""} placeholder="Organisation" aria-label="Organisation" onChange={(e)=>updateEntry(si, ei, {org: e.target.value})}/>
                {!isProjects && <input className="cvx-f cvx-when" value={entry.when || ""} placeholder="When" aria-label="When" onChange={(e)=>updateEntry(si, ei, {when: e.target.value})}/>}
              </div>
              <ul className="cvx-bullets">
                {(entry.bullets || []).map((b, bi) => (
                  <li key={bi} className="cvx-row bullet">
                    <span className="cvx-dot" aria-hidden="true"/>
                    <textarea className="cvx-f cvx-t" value={b} rows={1} aria-label={`Bullet ${bi + 1}`} onChange={(e)=>updateBullet(si, ei, bi, e.target.value)}/>
                    <span className="cvx-tools">
                      <IcBtn icon="arrowUp" title="Move up" disabled={bi === 0} onClick={()=>moveBullet(si, ei, bi, -1)}/>
                      <IcBtn icon="arrowDown" title="Move down" disabled={bi === (entry.bullets.length - 1)} onClick={()=>moveBullet(si, ei, bi, +1)}/>
                      <IcBtn icon="trash" title="Remove bullet" onClick={()=>removeBullet(si, ei, bi)}/>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="cvx-foot">
                <button type="button" className="cvx-link" onClick={()=>addBullet(si, ei)}><Icon name="plus" size={11}/> Add bullet</button>
                {isExperience && <RegenerateBar compact label="Regenerate this role" onRefine={refine({part: "experience", entryIndex: ei})} onRegenerate={(feedback) => regenerate("regenerate-experience", {entryIndex: ei, feedback}, "Experience entry regenerated.")}/>}
                {isProjects && <RegenerateBar compact label="Regenerate this project" onRefine={refine({part: "project", entryIndex: ei})} onRegenerate={(feedback) => regenerate("regenerate-project", {entryIndex: ei, feedback}, "Project regenerated.")}/>}
                <button type="button" className="cvx-link cvx-end" onClick={()=>removeEntry(si, ei)}><Icon name="trash" size={11}/> Remove entry</button>
              </div>
            </div>
          ))}
        </section>
        );
      })}
      <div><button type="button" className="cvx-link" onClick={addSection}><Icon name="plus" size={11}/> Add section</button></div>
    </div>
  );
};

// Fit chip — shows the LLM-computed fit score + verdict + a recompute button.
// Tooltip surfaces the per-dimension breakdown.
const FitChip = ({app, dispatch, addToast}) => {
  const [busy, setBusy] = useStateE(false);
  const fb = app.fitBreakdown;
  const verdict = fb?.verdict;
  const tone = verdict === "Strong" ? {bg: "var(--success-soft)", fg: "var(--success-deep)"}
            : verdict === "Good"   ? {bg: "var(--success-soft)", fg: "var(--success-deep)"}
            : verdict === "Decent" ? {bg: "var(--warning-soft)", fg: "var(--warning-deep)"}
            : verdict === "Weak"   ? {bg: "var(--danger-soft)",  fg: "var(--danger-deep)"}
            :                        {bg: "var(--paper-2)",      fg: "var(--ink-3)"};
  const tip = fb
    ? [
        fb.summary,
        "",
        ...Object.entries(fb.dimensions || {}).map(([k, v]) => `${k}: ${v.score} — ${(v.rationale || "").slice(0, 140)}`),
      ].filter(Boolean).join("\n")
    : "Fit not yet computed. Click recompute.";
  const onRecompute = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const out = await apiFetch(`/apps/${app.id}/recompute-fit`, {method: "POST", body: {}});
      dispatch({type: "UPDATE_APP_FIT", appId: app.id, fit: out.fit.global, fitBreakdown: out.fit});
      addToast(`Fit recomputed: ${out.fit.global}/100 · ${out.fit.verdict}`);
    } catch (e) {
      addToast(`Recompute failed: ${e.message || e}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="row" style={{gap: 6, alignItems: "center"}}>
      <span className="docchip" title={tip} style={{background: tone.bg, color: tone.fg, fontWeight: 600}}>
        <Icon name="checkCircle" size={11}/> Fit {app.fit ?? 0}/100{verdict ? ` · ${verdict}` : ""}
      </span>
      <button className="btn btn-ghost btn-sm" onClick={onRecompute} disabled={busy} title="Re-evaluate fit against the posting + your profile">
        <Icon name={busy ? "refresh" : "sparkle"} size={11}/> {busy ? "Recomputing…" : "Recompute"}
      </button>
    </span>
  );
};

// Per-doc save-state chip — mirrors the ProfileSaveChip pattern.
const DocSaveChip = ({state, onSaveNow}) => {
  const [, tick] = useStateE(0);
  React.useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const ds = state || {status: "idle"};
  const status = ds.status;
  if (status === "saving") {
    return <span className="docchip" style={{background:"var(--warning-soft)", color:"var(--warning-deep)"}}><Icon name="refresh" size={11}/> Saving…</span>;
  }
  if (status === "dirty") {
    return (
      <>
        <span className="docchip" style={{background:"var(--warning-soft)", color:"var(--warning-deep)"}}>
          <Icon name="refresh" size={11}/> Unsaved changes
        </span>
        <button className="btn btn-ghost btn-sm" onClick={onSaveNow} title="Save now">
          <Icon name="check" size={12}/> Save now
        </button>
      </>
    );
  }
  if (status === "error") {
    return (
      <span className="docchip" style={{background:"var(--danger-soft)", color:"var(--danger-deep)"}}>
        <Icon name="x" size={11}/> Save failed · <a className="tlink" onClick={onSaveNow} style={{marginLeft: 4}}>Retry</a>
      </span>
    );
  }
  const at = ds.at;
  return (
    <span className="docchip" style={{background:"var(--success-soft)", color:"var(--success-deep)"}}>
      <Icon name="checkCircle" size={11}/> All changes saved{at ? ` · ${fmtRelative(new Date(at).toISOString())}` : ""}
    </span>
  );
};

// Recruiter contact panel — up to four optional fields (name, LinkedIn URL,
// email, contact type) attached to the application, not the document.
// `fields` controls which inputs render (the LinkedIn tab only wants the
// URL — see LinkedinPane below); the underlying app.recruiter object is
// always the same shared shape regardless of which tab edited it. Mirrors
// CompanyEditPanel's pattern: local draft state for responsiveness, synced
// back when the app updates from elsewhere, every keystroke dispatches the
// FULL merged recruiter object (never a partial field — see the reducer
// comment on UPDATE_APP_RECRUITER for why that matters).
const RecruiterPanel = ({app, dispatch, fields = ["name", "linkedinUrl", "email", "contactType"], heading = "Recruiter contact", description = "Not every posting has a named recruiter — fill in whatever you have. Saved here, not asked for at generation time."}) => {
  const want = (k) => fields.includes(k);
  const [draft, setDraft] = useStateE({
    name: app.recruiter?.name || "",
    linkedinUrl: app.recruiter?.linkedinUrl || "",
    email: app.recruiter?.email || "",
    contactType: app.recruiter?.contactType || "",
  });

  useEffectE(() => {
    setDraft({
      name: app.recruiter?.name || "",
      linkedinUrl: app.recruiter?.linkedinUrl || "",
      email: app.recruiter?.email || "",
      contactType: app.recruiter?.contactType || "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.id, app.recruiter?.name, app.recruiter?.linkedinUrl, app.recruiter?.email, app.recruiter?.contactType]);

  const update = (key, value) => {
    const next = {...draft, [key]: value};
    setDraft(next);
    dispatch({type: "UPDATE_APP_RECRUITER", appId: app.id, patch: {recruiter: next}});
  };

  return (
    <div className="company-edit-panel">
      <div className="label">{heading}</div>
      <p style={{margin: "2px 0 12px", fontSize: 12, color: "var(--ink-3)"}}>
        {description}
      </p>
      <div className="cep-grid">
        {want("name") && (
          <label className="cep-field">
            <span>Name</span>
            <input
              type="text"
              placeholder="e.g. Priya Sharma"
              value={draft.name}
              onChange={(e) => update("name", e.target.value)}
            />
          </label>
        )}
        {want("linkedinUrl") && (
          <label className="cep-field">
            <span>LinkedIn profile</span>
            <input
              type="url"
              placeholder="https://linkedin.com/in/…"
              value={draft.linkedinUrl}
              onChange={(e) => update("linkedinUrl", e.target.value)}
            />
          </label>
        )}
        {want("email") && (
          <label className="cep-field">
            <span>Email address</span>
            <input
              type="email"
              placeholder="name@company.com"
              value={draft.email}
              onChange={(e) => update("email", e.target.value)}
            />
          </label>
        )}
        {want("contactType") && (
          <label className="cep-field">
            <span>Contact type</span>
            <select value={draft.contactType} onChange={(e) => update("contactType", e.target.value)}>
              <option value="">— unknown —</option>
              <option value="Recruiter">Recruiter</option>
              <option value="Hiring Manager">Hiring Manager</option>
            </select>
          </label>
        )}
      </div>
    </div>
  );
};

// Email tab — recruiter contact form (always visible) + generate/regenerate
// + the editable draft once one exists. No PDF/approve flow here; the
// deliverable is plain text to paste into Gmail/Outlook/LinkedIn.
const EmailPane = ({app, emailDoc, dispatch, addToast, docSave, saveDocNow}) => {
  const [busy, setBusy] = useStateE(false);
  const [feedback, setFeedback] = useStateE(""); // one-time — never saved, cleared after use
  const hasContact = !!(app.recruiter?.name || app.recruiter?.linkedinUrl || app.recruiter?.email);
  const emailSave = emailDoc ? docSave?.[emailDoc.id] : null;

  const onGenerate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const out = await apiFetch(`/apps/${app.id}/generate-email`, {method: "POST", body: {feedback: feedback.trim()}});
      dispatch({type: "ADD_GENERATED_DOC", app: out.app, doc: out.doc});
      addToast(emailDoc ? "Email regenerated." : "Email drafted.");
      setFeedback("");
    } catch (e) {
      addToast(`Generate failed: ${e.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  const onCopy = async () => {
    if (!emailDoc) return;
    const text = `Subject: ${emailDoc.subject || ""}\n\n${emailDoc.body || ""}`;
    try {
      await navigator.clipboard.writeText(text);
      addToast("Copied to clipboard.");
    } catch {
      addToast("Copy failed — select the text manually.");
    }
  };

  return (
    <article className="draft-paper">
      <RecruiterPanel app={app} dispatch={dispatch}/>

      <div className="composer-bar" style={{flexWrap: "wrap", marginTop: 14, gap: 8}}>
        {emailDoc && <DocSaveChip state={emailSave} onSaveNow={() => saveDocNow?.(emailDoc.id)}/>}
        <input
          className="input"
          value={feedback}
          onChange={(e)=>setFeedback(e.target.value)}
          placeholder="Optional feedback for this regenerate…"
          style={{flex: "1 1 220px", fontSize: 12, marginLeft: "auto", minWidth: 180}}
          disabled={busy}
        />
        {emailDoc && (
          <button className="btn btn-ghost btn-sm" onClick={onCopy}>
            <Icon name="copy" size={12}/> Copy email
          </button>
        )}
        <button
          className="btn btn-primary btn-sm"
          onClick={onGenerate}
          disabled={busy || !hasContact}
          title={!hasContact ? "Add a name, LinkedIn URL, or email above first" : undefined}
        >
          <Icon name={busy ? "refresh" : "sparkle"} size={12}/> {busy ? "Generating…" : (emailDoc ? "Regenerate email" : "Generate email")}
        </button>
      </div>

      {emailDoc ? (
        <div style={{marginTop: 14}}>
          <div className="row" style={{gap: 12, marginBottom: 12, flexWrap: "wrap"}}>
            <label style={{flex: "1 1 240px"}}>
              <div className="label">To</div>
              <input className="input" value={emailDoc.addressee || ""}
                onChange={(e)=>dispatch({type:"UPDATE_DOC_META", docId: emailDoc.id, patch: {addressee: e.target.value}})}/>
            </label>
            <label style={{flex: "2 1 360px"}}>
              <div className="label">Subject</div>
              <input className="input" value={emailDoc.subject || ""}
                onChange={(e)=>dispatch({type:"UPDATE_DOC_META", docId: emailDoc.id, patch: {subject: e.target.value}})}/>
            </label>
          </div>
          <div className="label">Body</div>
          <textarea
            className="textarea"
            rows={16}
            value={emailDoc.body || ""}
            onChange={(e)=>dispatch({type:"UPDATE_DOC_BODY", docId: emailDoc.id, body: e.target.value})}
            style={{fontFamily: "var(--font-sans)", fontSize: 14, lineHeight: "22px", whiteSpace: "pre-wrap"}}
          />
          <div className="foot-meta" style={{marginTop: 8}}>
            {(emailDoc.body || "").length.toLocaleString()} chars · {(emailDoc.body || "").split(/\s+/).filter(Boolean).length} words
          </div>
        </div>
      ) : (
        <p style={{marginTop: 14, fontSize: 13, color: "var(--ink-3)"}}>
          No draft yet. {hasContact ? "Click Generate email above." : "Add recruiter contact info above, then click Generate email."}
        </p>
      )}
    </article>
  );
};

// LinkedIn tab — same recruiter-contact form as Email (shared app.recruiter
// state, so filling it in on either tab updates both), but generates a
// shorter DM-shaped message: no subject field, no CV-attachment language,
// no phone number (see generate-linkedin-message.md). Addressee is kept for
// internal bookkeeping only — never shown to the recipient inside LinkedIn.
const LinkedinPane = ({app, liDoc, dispatch, addToast, docSave, saveDocNow}) => {
  const [busy, setBusy] = useStateE(false);
  const [feedback, setFeedback] = useStateE(""); // one-time — never saved, cleared after use
  const hasContact = !!app.recruiter?.linkedinUrl;
  const liSave = liDoc ? docSave?.[liDoc.id] : null;

  const onGenerate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const out = await apiFetch(`/apps/${app.id}/generate-linkedin-message`, {method: "POST", body: {feedback: feedback.trim()}});
      dispatch({type: "ADD_GENERATED_DOC", app: out.app, doc: out.doc});
      addToast(liDoc ? "LinkedIn message regenerated." : "LinkedIn message drafted.");
      setFeedback("");
    } catch (e) {
      addToast(`Generate failed: ${e.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  const onCopy = async () => {
    if (!liDoc) return;
    try {
      await navigator.clipboard.writeText(liDoc.body || "");
      addToast("Copied to clipboard.");
    } catch {
      addToast("Copy failed — select the text manually.");
    }
  };

  return (
    <article className="draft-paper">
      <RecruiterPanel
        app={app}
        dispatch={dispatch}
        fields={["linkedinUrl"]}
        heading="Recruiter's LinkedIn profile"
        description="Just the profile URL — not asked for at generation time."
      />

      <div className="composer-bar" style={{flexWrap: "wrap", marginTop: 14, gap: 8}}>
        {liDoc && <DocSaveChip state={liSave} onSaveNow={() => saveDocNow?.(liDoc.id)}/>}
        <input
          className="input"
          value={feedback}
          onChange={(e)=>setFeedback(e.target.value)}
          placeholder="Optional feedback for this regenerate…"
          style={{flex: "1 1 220px", fontSize: 12, marginLeft: "auto", minWidth: 180}}
          disabled={busy}
        />
        {liDoc && (
          <button className="btn btn-ghost btn-sm" onClick={onCopy}>
            <Icon name="copy" size={12}/> Copy message
          </button>
        )}
        <button
          className="btn btn-primary btn-sm"
          onClick={onGenerate}
          disabled={busy || !hasContact}
          title={!hasContact ? "Add the LinkedIn profile URL above first" : undefined}
        >
          <Icon name={busy ? "refresh" : "sparkle"} size={12}/> {busy ? "Generating…" : (liDoc ? "Regenerate message" : "Generate message")}
        </button>
      </div>

      {liDoc ? (
        <div style={{marginTop: 14}}>
          <label style={{display: "block", marginBottom: 12}}>
            <div className="label">To</div>
            <input className="input" value={liDoc.addressee || ""}
              onChange={(e)=>dispatch({type:"UPDATE_DOC_META", docId: liDoc.id, patch: {addressee: e.target.value}})}/>
          </label>
          <div className="label">Message</div>
          <textarea
            className="textarea"
            rows={10}
            value={liDoc.body || ""}
            onChange={(e)=>dispatch({type:"UPDATE_DOC_BODY", docId: liDoc.id, body: e.target.value})}
            style={{fontFamily: "var(--font-sans)", fontSize: 14, lineHeight: "22px", whiteSpace: "pre-wrap"}}
          />
          <div className="foot-meta" style={{marginTop: 8}}>
            {(liDoc.body || "").length.toLocaleString()} chars · {(liDoc.body || "").split(/\s+/).filter(Boolean).length} words
          </div>
        </div>
      ) : (
        <p style={{marginTop: 14, fontSize: 13, color: "var(--ink-3)"}}>
          No draft yet. {hasContact ? "Click Generate message above." : "Add the LinkedIn profile URL above, then click Generate message."}
        </p>
      )}
    </article>
  );
};

// One question/answer card inside the Referral tab's list. Own local
// feedback/busy state since several of these can be on screen at once.
const ReferralQuestionCard = ({app, doc, dispatch, addToast, docSave, saveDocNow, onDelete}) => {
  const [busy, setBusy] = useStateE(false);
  const [feedback, setFeedback] = useStateE(""); // one-time — never saved, cleared after use
  const save = docSave?.[doc.id];

  const onRegenerate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const out = await apiFetch(`/docs/${doc.id}/regenerate-referral-answer`, {method: "POST", body: {feedback: feedback.trim()}});
      dispatch({type: "ADD_GENERATED_DOC", app, doc: out.doc});
      addToast("Answer regenerated.");
      setFeedback("");
    } catch (e) {
      addToast(`Regenerate failed: ${e.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(doc.body || "");
      addToast("Copied to clipboard.");
    } catch {
      addToast("Copy failed — select the text manually.");
    }
  };

  return (
    <div className="cv-entry" style={{padding: 14, background: "var(--paper-2)", borderRadius: 8, marginBottom: 14}}>
      <div className="row" style={{alignItems: "flex-start", gap: 8, marginBottom: 8}}>
        <label style={{flex: 1}}>
          <div className="label">Question</div>
          <input
            className="input"
            value={doc.question || ""}
            onChange={(e)=>dispatch({type:"UPDATE_DOC_META", docId: doc.id, patch: {question: e.target.value}})}
            style={{fontWeight: 500}}
          />
        </label>
        <button className="btn btn-ghost btn-sm" onClick={onDelete} title="Remove this question" style={{marginTop: 20}}>
          <Icon name="trash" size={12}/>
        </button>
      </div>

      <div className="label">Answer</div>
      <textarea
        className="textarea"
        rows={8}
        value={doc.body || ""}
        onChange={(e)=>dispatch({type:"UPDATE_DOC_BODY", docId: doc.id, body: e.target.value})}
        style={{fontFamily: "var(--font-sans)", fontSize: 14, lineHeight: "22px", whiteSpace: "pre-wrap"}}
      />
      <div className="foot-meta" style={{marginTop: 6, marginBottom: 8}}>
        {(doc.body || "").length.toLocaleString()} chars · {(doc.body || "").split(/\s+/).filter(Boolean).length} words
      </div>

      <div className="row" style={{gap: 8, flexWrap: "wrap", alignItems: "center"}}>
        {save && <DocSaveChip state={save} onSaveNow={() => saveDocNow?.(doc.id)}/>}
        <input
          className="input"
          value={feedback}
          onChange={(e)=>setFeedback(e.target.value)}
          placeholder="Optional feedback for this regenerate…"
          style={{flex: "1 1 200px", fontSize: 12, marginLeft: "auto", minWidth: 160}}
          disabled={busy}
        />
        <button className="btn btn-ghost btn-sm" onClick={onCopy}>
          <Icon name="copy" size={12}/> Copy
        </button>
        <button className="btn btn-secondary btn-sm" onClick={onRegenerate} disabled={busy}>
          <Icon name={busy ? "refresh" : "sparkle"} size={12}/> {busy ? "Regenerating…" : "Regenerate"}
        </button>
      </div>
    </div>
  );
};

// Referral tab — a growing list of one-off referral/application-workflow
// questions ("What is your recommendation for this person?", "Let the
// company know about your interest in working there," and whatever else
// comes up next). Standalone and opt-in: nothing here is generated
// automatically during CV+CL generation, since most applications never need
// any of these — paste in whatever question actually comes up, generate an
// answer, done. No recruiter panel — none of this text addresses anyone by
// name. One shared generator on the backend works out from the question's
// own wording whether it needs the referrer's voice or the candidate's.
const ReferralQuestionsPane = ({app, questionDocs, dispatch, addToast, docSave, saveDocNow}) => {
  const [newQuestion, setNewQuestion] = useStateE("");
  const [newFeedback, setNewFeedback] = useStateE("");
  const [busy, setBusy] = useStateE(false);

  const onAdd = async () => {
    const question = newQuestion.trim();
    if (!question || busy) return;
    setBusy(true);
    try {
      const out = await apiFetch(`/apps/${app.id}/referral-questions`, {method: "POST", body: {question, feedback: newFeedback.trim()}});
      dispatch({type: "ADD_GENERATED_DOC", app: out.app, doc: out.doc});
      addToast("Answer drafted.");
      setNewQuestion("");
      setNewFeedback("");
    } catch (e) {
      addToast(`Generate failed: ${e.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (docId) => {
    try {
      const out = await apiFetch(`/apps/${app.id}/referral-questions/${docId}`, {method: "DELETE"});
      dispatch({type: "REMOVE_REFERRAL_QUESTION", app: out.app, docId});
      addToast("Question removed.");
    } catch (e) {
      addToast(`Remove failed: ${e.message || e}`);
    }
  };

  return (
    <article className="draft-paper">
      <div className="label">Referral &amp; application questions</div>
      <p style={{margin: "2px 0 12px", fontSize: 12, color: "var(--ink-3)"}}>
        For one-off questions a referrer or application portal asks — "what's your recommendation for this person,"
        "let the company know about your interest in working there," and whatever else comes up. Paste the exact
        question, generate an answer, copy it over. Most applications won't need this.
      </p>

      {questionDocs.map(doc => (
        <ReferralQuestionCard
          key={doc.id}
          app={app}
          doc={doc}
          dispatch={dispatch}
          addToast={addToast}
          docSave={docSave}
          saveDocNow={saveDocNow}
          onDelete={() => onDelete(doc.id)}
        />
      ))}

      <div style={{padding: 14, border: "1px dashed var(--hairline)", borderRadius: 8}}>
        <div className="label" style={{marginBottom: 6}}>Add a question</div>
        <textarea
          className="textarea"
          rows={2}
          value={newQuestion}
          onChange={(e)=>setNewQuestion(e.target.value)}
          placeholder='Paste the exact question text, e.g. "Let the company know about your interest in working there"'
          style={{fontSize: 13, marginBottom: 8}}
          disabled={busy}
        />
        <div className="row" style={{gap: 8, flexWrap: "wrap", alignItems: "center"}}>
          <input
            className="input"
            value={newFeedback}
            onChange={(e)=>setNewFeedback(e.target.value)}
            placeholder="Optional feedback for this draft…"
            style={{flex: "1 1 200px", fontSize: 12, minWidth: 160}}
            disabled={busy}
          />
          <button className="btn btn-primary btn-sm" onClick={onAdd} disabled={busy || !newQuestion.trim()} style={{marginLeft: "auto"}}>
            <Icon name={busy ? "refresh" : "sparkle"} size={12}/> {busy ? "Generating…" : "Generate answer"}
          </button>
        </div>
      </div>
    </article>
  );
};

// "How this CV pitches you": the pitch step 2 decided for this application
// (app.cvPositioning), why it won, what it assumed and the angles it turned
// down. Any of those can be used for a new draft. Also shows how many of the
// posting's ATS keywords the CV carries (counted in code at review time).
const PitchCard = ({app, onRegenerate, compact = false}) => {
  const p = app.cvPositioning;
  const [open, setOpen] = useStateE(false);
  if (!p?.pitch) return null;
  const kw = app.cvReview?.keywords?.final;
  const verdict = app.cvReview?.after?.verdict || app.cvReview?.screen?.verdict;
  // Compact (application page): one line of checks, so the CV stays on top.
  // The pitch itself and the reasoning open on demand.
  if (compact && !open) return (
    <div className="ap-pitch-row" aria-label="How this CV pitches you">
      {verdict && <span className={`rd-strength ${verdict === "advance" ? "strong" : verdict === "borderline" ? "partial" : "gap"}`} title="The screen review's seven-second verdict">Screen read: {verdict}</span>}
      {kw && kw.total > 0 && <span className={`rd-strength ${kw.missing.length === 0 ? "strong" : "partial"}`} title={kw.missing.length ? `Missing: ${kw.missing.join(", ")}` : "Every keyword you can back is on the CV"}>ATS keywords {kw.present.length} of {kw.total}</span>}
      {app.aboutRefine && (app.aboutRefine.applied
        ? <span className="rd-strength strong" title={`The About is Gemini's tight, high-impact version of the drafted summary.${app.aboutRefine.read ? " " + app.aboutRefine.read : ""}`}>About: refined by Gemini</span>
        : <span className="rd-strength partial" title={`Gemini's version was not used, so the drafted About stands. Reason: ${app.aboutRefine.reason}`}>About: Gemini not applied</span>)}
      <span className="ap-pitch-text" title={p.pitch}>{p.pitch}</span>
      <button className="btn btn-ghost btn-sm" aria-expanded={false} onClick={() => setOpen(true)}>Why this pitch</button>
    </div>
  );
  return (
    <section className="card rd-pitch" aria-label="How this CV pitches you">
      <div className="rd-sec-head">
        <div>
          <div className="label">How this CV pitches you</div>
          <div className="rd-text strong">{p.pitch}</div>
        </div>
        <button className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? "Hide" : "Why this pitch"}</button>
      </div>
      <div className="rd-pitch-meta">
        {p.lead?.story && <span className="co-chip co-chip-quiet" title={p.lead.proof}>Leads with: {p.lead.story}{p.lead.company ? ` · ${p.lead.company}` : ""}</span>}
        {kw && kw.total > 0 && <span className={`rd-strength ${kw.missing.length === 0 ? "strong" : "partial"}`} title={kw.missing.length ? `Missing: ${kw.missing.join(", ")}` : "Every keyword you can back is on the CV"}>ATS keywords {kw.present.length} of {kw.total}</span>}
        {verdict && <span className={`rd-strength ${verdict === "advance" ? "strong" : verdict === "borderline" ? "partial" : "gap"}`} title="The screen review's seven-second verdict">Screen read: {verdict}</span>}
      </div>
      {open && (
        <div className="rd-pitch-body">
          {p.hire && <div className="rd-block"><div className="label">The hire this reader wants</div><div className="rd-text">{p.hire}</div></div>}
          {p.why && <div className="rd-block"><div className="label">Why this pitch</div><div className="rd-text">{p.why}</div></div>}
          {(p.support || []).length > 0 && (
            <div className="rd-block"><div className="label">Backed by</div>
              <ul className="rd-list">{p.support.map((s, i) => <li key={i}>{s.story}{s.company ? ` · ${s.company}` : ""}{s.proof ? `: ${s.proof}` : ""}</li>)}</ul>
            </div>
          )}
          {(p.emphasise || p.downplay) && (
            <div className="rd-block"><div className="label">Put first / pushed down</div>
              <div className="rd-text">{[p.emphasise && `First: ${p.emphasise}`, p.downplay && `Down: ${p.downplay}`].filter(Boolean).join(" · ")}</div>
            </div>
          )}
          {(p.assumptions || []).length > 0 && (
            <div className="rd-block"><div className="label">Assumed (correct any of these with a new draft)</div>
              <ul className="rd-list">{p.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
            </div>
          )}
          {kw && kw.missing.length > 0 && (
            <div className="rd-block"><div className="label">Keywords not on the CV</div><div className="rd-text">{kw.missing.join(", ")}</div></div>
          )}
          {(p.considered || []).length > 0 && (
            <div className="rd-block"><div className="label">Angles considered and turned down</div>
              <ul className="rd-alt">
                {p.considered.map((c, i) => (
                  <li key={i}>
                    <div>
                      <div className="rd-opt-title">{c.title}</div>
                      <div className="rd-opt-pitch">{c.pitch}</div>
                      {c.whyNot && <div className="rd-small">Not chosen: {c.whyNot}</div>}
                    </div>
                    <button className="btn btn-secondary btn-sm" onClick={() => onRegenerate(i)}>Use this angle</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

// Regenerate modal: a new draft of the CV for an existing application. The
// job read, your answers and your context selections carry over
// (app.contextMask); you say what to change, or pick one of the angles the
// writer turned down, and step 2 decides the pitch again. Feedback can be
// saved to the resume playbook so every later CV follows it.
const RegenerateModal = ({app, onClose, dispatch, navigate, addToast, presetAngle = null}) => {
  const p = app.cvPositioning;
  const alts = p?.considered || [];
  const [angle, setAngle] = useStateE(presetAngle);              // index into alts, or null
  const [feedback, setFeedback] = useStateE("");
  const [remember, setRemember] = useStateE(false);
  const [busy, setBusy] = useStateE(false);

  const canRegenerate = angle !== null || feedback.trim().length > 0;
  const onRegenerate = async () => {
    if (busy || !canRegenerate) return;
    setBusy(true);
    try {
      const fb = feedback.trim();
      // The feedback loop: a note worth keeping becomes a playbook rule.
      if (remember && fb) {
        const pb = await apiFetch("/playbook");
        await apiFetch("/playbook", { method: "PUT", body: { ...pb, rules: [...(pb.rules || []), { text: fb, source: "manual" }] } });
      }
      const a = angle !== null ? alts[angle] : null;
      const notes = [a ? `Use this angle instead of the previous pitch: "${a.title}": ${a.pitch}` : "", fb].filter(Boolean).join("\n");
      const out = await apiFetch(`/apps/${app.id}/regenerate`, {
        method: "POST",
        body: { positioning: "brief", positioningNotes: notes },
      });
      dispatch({type: "START_GEN", app: out.app});
      onClose();
      navigate("/board");
      addToast(`Regenerating ${app.company}: check the progress tray.${remember && fb ? " Saved to your resume playbook." : ""}`);
    } catch (e) {
      addToast(`Regenerate failed: ${e.message || e}`);
      setBusy(false);
    }
  };

  return (
    <div className="modal-veil" onClick={onClose}>
      <div className="modal" onClick={(e)=>e.stopPropagation()} style={{maxWidth: 640, maxHeight: "88vh", overflowY: "auto"}}>
        <h3>Draft this CV again</h3>
        <p className="rd-small" style={{margin: "4px 0 14px"}}>
          The job read, your answers and your experience selections stay the same. Say what to change and the pitch is
          decided again. A cover letter you already have is left as it is.
        </p>

        {p?.pitch && (
          <div className="rd-block">
            <div className="label">Current pitch</div>
            <div className="rd-text">{p.pitch}</div>
          </div>
        )}

        {alts.length > 0 && (
          <div className="rd-block">
            <div className="label">Switch to an angle that was turned down (optional)</div>
            <div className="rd-opts" role="radiogroup" aria-label="Other angles">
              {alts.map((c, i) => (
                <div key={i} className={`rd-opt ${angle === i ? "on" : ""}`} role="radio" aria-checked={angle === i} tabIndex={0}
                  onClick={() => setAngle(angle === i ? null : i)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAngle(angle === i ? null : i); } }}>
                  <span className="rd-opt-num" aria-hidden="true">{angle === i ? <Icon name="check" size={12} stroke={2.4}/> : i + 1}</span>
                  <div className="rd-opt-body">
                    <div className="rd-opt-title">{c.title}</div>
                    <div className="rd-opt-pitch">{c.pitch}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rd-block">
          <div className="label">{angle !== null ? "Anything else to change (optional)" : "What should change"}</div>
          <textarea
            className="textarea rd-textarea" rows={3} autoFocus
            value={feedback} onChange={e => setFeedback(e.target.value)}
            placeholder="e.g., the summary reads too technical; lead with the roadmap rebuild; fewer numbers in the Inc42 bullets"
          />
          <label className="rd-check" style={{marginTop: 8}}>
            <input type="checkbox" checked={remember} disabled={!feedback.trim()} onChange={e => setRemember(e.target.checked)}/>
            <span className="rd-check-main">Remember this for every CV</span>
            <span className="rd-check-sub">Adds it to your resume playbook</span>
          </label>
        </div>

        <div className="modal-actions">
          {!canRegenerate && <span className="foot-meta" style={{alignSelf: "center", marginRight: "auto"}}>Say what to change, or pick an angle.</span>}
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" onClick={onRegenerate} disabled={busy || !canRegenerate}>
            <Icon name={busy ? "refresh" : "sparkle"} size={12}/> {busy ? "Starting…" : "Draft again"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---- How the application was sent (app.submissions) ----
// One entry per method and per person. Logged from the form that opens on
// "Mark Submitted", and from the Submissions side tab afterwards.
const SUBMIT_CHANNELS = [
  {key: "portal",   label: "Job portal",            hint: "Applied on the company site, LinkedIn Easy Apply or a job board.", fields: ["via"]},
  {key: "linkedin", label: "LinkedIn message",      hint: "Wrote to the recruiter or hiring manager directly.",               fields: ["contactName", "contactRole", "contactUrl"]},
  {key: "email",    label: "Email",                 hint: "Emailed the recruiter or hiring manager.",                        fields: ["contactName", "contactRole", "contactEmail", "emailSource"]},
  {key: "referral", label: "Referral request",      hint: "Asked someone inside the company to refer me.",                   fields: ["contactName", "contactUrl"]},
  {key: "other",    label: "Other",                 hint: "Anything else: agency, event, walk-in.",                          fields: ["via"]},
];
const SUBMIT_CHANNEL_LABEL = Object.fromEntries(SUBMIT_CHANNELS.map(c => [c.key, c.label]));
const SUBMIT_ROLES = [["recruiter", "Recruiter / HR"], ["hiring-manager", "Hiring manager"], ["employee", "Employee"], ["other", "Other"]];
const SUBMIT_OUTCOMES = [["sent", "Sent, waiting"], ["replied", "Got a reply"], ["referred", "Referred me"], ["no-reply", "No response"], ["failed", "Failed or bounced"]];
const SUBMIT_FIELD = {
  via:          {label: "Where",           placeholder: "e.g. Company careers site, LinkedIn Easy Apply"},
  contactName:  {label: "Who",             placeholder: "Name"},
  contactUrl:   {label: "LinkedIn profile", placeholder: "https://linkedin.com/in/…"},
  contactEmail: {label: "Email address",   placeholder: "name@company.com"},
  emailSource:  {label: "Email found via", placeholder: "Apollo"},
};
const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtYmd = (s) => { const d = new Date(`${s}T12:00:00`); return isNaN(d) ? s : d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"}); };

// mode "submit": opened by Mark Submitted (job portal pre-ticked, saving moves
// the application to Submitted). mode "add": log another method later.
const SubmissionModal = ({app, mode, onClose, dispatch, addToast}) => {
  const rec = app.recruiter || {};
  const initial = () => ({
    portal:   {on: mode === "submit", via: app.source && app.source !== "manual" ? app.source : ""},
    linkedin: {on: false, contactName: rec.name || "", contactRole: "recruiter", contactUrl: rec.linkedinUrl || ""},
    email:    {on: false, contactName: rec.name || "", contactRole: "recruiter", contactEmail: rec.email || "", emailSource: rec.email ? "" : "Apollo"},
    referral: {on: false, contactName: "", contactUrl: ""},
    other:    {on: false, via: ""},
  });
  const [rows, setRows] = useStateE(initial);
  const [date, setDate] = useStateE(todayYmd());
  const [note, setNote] = useStateE("");
  const [busy, setBusy] = useStateE(false);
  const set = (k, patch) => setRows(r => ({...r, [k]: {...r[k], ...patch}}));
  const picked = SUBMIT_CHANNELS.filter(c => rows[c.key].on);
  const save = async () => {
    if (!picked.length || busy) return;
    setBusy(true);
    try {
      const entries = picked.map(c => { const {on, ...rest} = rows[c.key]; return {channel: c.key, date, note: picked.length === 1 ? note : "", ...rest}; });
      if (picked.length > 1 && note.trim()) entries[0].note = note;
      const out = await apiFetch(`/apps/${app.id}/submissions`, {method: "POST", body: {entries, markSubmitted: mode === "submit"}});
      dispatch({type: "REPLACE_APP", app: out.app});
      addToast(mode === "submit" ? `Marked submitted · ${picked.map(c => c.label).join(", ")}` : "Logged.");
      onClose();
    } catch (e) {
      addToast(`Couldn't save: ${e.serverError?.error || e.message || e}`);
      setBusy(false);
    }
  };
  return (
    <div className="modal-veil" onClick={onClose}>
      <div className="modal sm-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{mode === "submit" ? "How did you send it?" : "Log another way you sent it"}</h3>
        <p className="rd-small">{app.role} · {app.company}. Tick every way you used; you can add more later from the Submissions tab.</p>
        <div className="sm-list">
          {SUBMIT_CHANNELS.map(c => {
            const r = rows[c.key];
            return (
              <div key={c.key} className={`sm-row ${r.on ? "on" : ""}`}>
                <label className="sm-row-head">
                  <input type="checkbox" checked={r.on} onChange={(e) => set(c.key, {on: e.target.checked})}/>
                  <span className="sm-row-title">{c.label}</span>
                  <span className="rd-small sm-row-hint">{c.hint}</span>
                </label>
                {r.on && (
                  <div className="sm-fields">
                    {c.fields.map(f => f === "contactRole" ? (
                      <label key={f} className="sm-field">
                        <span className="label">Their role</span>
                        <select className="select" value={r.contactRole} onChange={(e) => set(c.key, {contactRole: e.target.value})}>
                          {SUBMIT_ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </label>
                    ) : (
                      <label key={f} className="sm-field">
                        <span className="label">{SUBMIT_FIELD[f].label}</span>
                        <input className="input" value={r[f] || ""} placeholder={SUBMIT_FIELD[f].placeholder} onChange={(e) => set(c.key, {[f]: e.target.value})}/>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="sm-fields sm-common">
          <label className="sm-field">
            <span className="label">Date sent</span>
            <input className="input" type="date" value={date} max={todayYmd()} onChange={(e) => setDate(e.target.value)}/>
          </label>
          <label className="sm-field sm-grow">
            <span className="label">Note (optional)</span>
            <input className="input" value={note} placeholder="e.g. portal threw an error on upload, sent CV by email instead" onChange={(e) => setNote(e.target.value)}/>
          </label>
        </div>
        <div className="modal-actions">
          {!picked.length && <span className="foot-meta" style={{marginRight: "auto", alignSelf: "center"}}>Tick at least one.</span>}
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!picked.length || busy} onClick={save}>
            <Icon name="send" size={12}/> {busy ? "Saving…" : mode === "submit" ? "Mark submitted" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Side tab: everything logged so far, with an outcome per entry.
const SubmissionsPane = ({app, dispatch, addToast, onAdd}) => {
  const list = (app.submissions || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const patch = async (sid, body) => {
    try { const out = await apiFetch(`/apps/${app.id}/submissions/${sid}`, {method: "PATCH", body}); dispatch({type: "REPLACE_APP", app: out.app}); }
    catch (e) { addToast(`Couldn't save: ${e.message || e}`); }
  };
  const remove = async (sid) => {
    try { const out = await apiFetch(`/apps/${app.id}/submissions/${sid}`, {method: "DELETE"}); dispatch({type: "REPLACE_APP", app: out.app}); }
    catch (e) { addToast(`Couldn't remove: ${e.message || e}`); }
  };
  return (
    <div className="sm-pane">
      <div className="ap-posting-head">
        <div>
          <div className="ap-posting-title">How this application was sent</div>
          <div className="rd-small">{list.length ? `${list.length} logged` : "Nothing logged yet."} Portals fail silently, so log each extra route you used.</div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={onAdd}><Icon name="plus" size={12}/> Log a method</button>
      </div>
      {list.map(s => (
        <div key={s.id} className="sm-entry">
          <div className="sm-entry-head">
            <span className={`sm-chip sm-${s.channel}`}>{SUBMIT_CHANNEL_LABEL[s.channel] || s.channel}</span>
            <span className="foot-meta">{fmtYmd(s.date)}{s.backfilled ? " · assumed" : ""}</span>
            <select className="select sm-outcome" aria-label="Outcome" value={s.outcome || "sent"} onChange={(e) => patch(s.id, {outcome: e.target.value})}>
              {SUBMIT_OUTCOMES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button className="btn btn-ghost btn-sm" aria-label="Remove this entry" title="Remove this entry" onClick={() => remove(s.id)}><Icon name="trash" size={11}/></button>
          </div>
          <div className="rd-text">
            {[s.contactName && `${s.contactName}${s.contactRole ? ` (${(SUBMIT_ROLES.find(r => r[0] === s.contactRole) || [])[1] || s.contactRole})` : ""}`,
              s.via, s.contactEmail && `${s.contactEmail}${s.emailSource ? ` · found via ${s.emailSource}` : ""}`].filter(Boolean).join(" · ")}
            {s.contactUrl && <> {" "}<a className="tlink" href={s.contactUrl} target="_blank" rel="noreferrer">LinkedIn profile</a></>}
          </div>
          {s.note && <div className="rd-small">{s.note}</div>}
        </div>
      ))}
    </div>
  );
};

// The CV as the finished page: the same HTML the PDF is printed from
// (POST /api/docs/:id/preview renders the in-memory sections with
// server/render.mjs), scaled to the pane. Re-renders shortly after an edit.
const CV_PAGE_W = 816; // US Letter at 96dpi, the width the PDF is laid out at
const CvPreview = ({doc, onEdit}) => {
  const [html, setHtml] = useStateE(null);
  const [err, setErr] = useStateE(null);
  const [pageH, setPageH] = useStateE(1056);
  const [scale, setScale] = useStateE(1);
  const wrapRef = React.useRef(null);
  const frameRef = React.useRef(null);
  const sig = JSON.stringify(doc.sections || []);
  useEffectE(() => {
    let dead = false;
    const t = setTimeout(() => {
      apiFetch(`/docs/${doc.id}/preview`, {method: "POST", body: {sections: doc.sections}})
        .then(o => { if (!dead) { setHtml(o.html); setErr(null); } })
        .catch(e => { if (!dead) setErr(e.message || String(e)); });
    }, html === null ? 0 : 400);
    return () => { dead = true; clearTimeout(t); };
    // eslint-disable-next-line
  }, [doc.id, sig]);
  useEffectE(() => {
    const el = wrapRef.current; if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / CV_PAGE_W));
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [html === null]);
  const measure = () => {
    try { const d = frameRef.current.contentDocument; setPageH(Math.max(d.documentElement.scrollHeight, d.body.scrollHeight)); } catch {}
  };
  if (err && html === null) return <div className="card ap-empty">Couldn't show the CV page ({err}). <button className="rd-link" onClick={onEdit}>Open the editor instead</button></div>;
  if (html === null) return <div className="card ap-empty"><Icon name="refresh" size={13} className="spin"/> Laying out the CV…</div>;
  return (
    <div className="ap-paper">
      <div className="ap-paper-fit" ref={wrapRef} style={{height: Math.round(pageH * scale)}}>
        <iframe ref={frameRef} title="CV as it will print" srcDoc={html} onLoad={measure}
          style={{width: CV_PAGE_W, height: pageH, transform: `scale(${scale})`}}/>
      </div>
    </div>
  );
};

const EditorPage = ({state, dispatch, navigate, params, addToast, docSave, saveDocNow}) => {
  // Side panel: the posting first, then what gets written while applying.
  const [tab, setTab] = useStateE("posting"); // posting | cover-letter | email | linkedin | referral
  const [cvMode, setCvMode] = useStateE("edit"); // edit (default) | view (the finished page)
  const [showCompany, setShowCompany] = useStateE(false);
  const [showSent, setShowSent] = useStateE(false);
  const [submitForm, setSubmitForm] = useStateE(null);   // null | "submit" | "add"
  const [showDeleteConfirm, setShowDeleteConfirm] = useStateE(false);
  const [showRegenerate, setShowRegenerate] = useStateE(false);
  const [regenAngle, setRegenAngle] = useStateE(null);   // a turned-down angle picked on the pitch card

  // Esc closes any modal — keyboard hygiene per the plan.
  useEffectE(() => {
    if (!showSent && !showDeleteConfirm && !showRegenerate && !submitForm) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (showSent) setShowSent(false);
        if (showDeleteConfirm) setShowDeleteConfirm(false);
        if (showRegenerate) setShowRegenerate(false);
        if (submitForm) setSubmitForm(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSent, showDeleteConfirm, showRegenerate, submitForm]);

  const app = state.applications.find(a => a.id === params.id);
  if (!app) return <main className="main"><p>Application not found.</p></main>;

  const cvDoc = state.documents[app.cv?.docId];
  const clDoc = state.documents[app.coverLetter?.docId];
  const emailDoc = state.documents[app.email?.docId];
  const liDoc = state.documents[app.linkedinMessage?.docId];
  const referralQuestionDocs = (app.referralQuestions || [])
    .map(q => state.documents[q.docId])
    .filter(Boolean);

  // Only cv/cover-letter use the shared composer-bar below. The CV gets
  // Approve & generate PDF; the cover letter is copy-only (nobody asks for it
  // as a PDF). Email, LinkedIn and Referral tabs build their own bars.
  const currentDoc = tab === "cv" ? cvDoc : tab === "cover-letter" ? clDoc : null;
  const currentDocSave = currentDoc ? (docSave?.[currentDoc.id]) : null;

  const handleCopyCl = async () => {
    try {
      await navigator.clipboard.writeText(clDoc?.body || "");
      addToast("Cover letter copied");
    } catch (e) {
      addToast(`Copy failed: ${e.message || e}`);
    }
  };

  const handleApprove = async () => {
    const docId = app.cv.docId;
    const kind = "cv";
    addToast(`Generating PDF…`);
    try {
      const out = await apiFetch(`/docs/${docId}/approve`, { method: "POST", body: {} });
      dispatch({ type: "UPDATE_DOC_APPROVAL", docId, approvedAt: out.doc.approvedAt, approvedVersionId: null });
      dispatch({ type: "UPDATE_APP_APPROVAL", appId: app.id, kind, approval: out.approval });
      addToast(`Approved · PDF saved`);
    } catch (e) {
      addToast(`Approve failed: ${e.message || e}`);
    }
  };



  const handleMarkClosed = () => {
    dispatch({type: "MOVE_STAGE", id: app.id, stage: "closed"});
    addToast("Marked Closed: no longer accepting applications.");
  };

  // Marking submitted opens the form that records how it was sent; saving it
  // moves the stage (POST /api/apps/:id/submissions with markSubmitted).
  const handleSend = () => setSubmitForm("submit");

  const cvPdf = app.approvals?.cv?.pdfPath;

  const handleDelete = () => setShowDeleteConfirm(true);

  // Confirmed by the modal — optimistic delete: update UI immediately, run the
  // server cleanup in the background. If the server fails, follow-up toast.
  const confirmDelete = () => {
    const id = app.id;
    const company = app.company;
    setShowDeleteConfirm(false);
    // Optimistic: navigate first so the editor unmounts before its `app` prop
    // becomes undefined; then dispatch removes it from local state; then toast.
    navigate("/board");
    dispatch({type: "DELETE_APP", id});
    addToast(`Deleted ${company}`);
    // Server cleanup runs after the UI handoff. Failure → toast (UI is already
    // optimistic; reload re-syncs from disk).
    apiFetch(`/apps/${id}`, {method: "DELETE"}).catch(e => {
      addToast(`Server cleanup failed: ${e.message || e}. Reload to recover.`);
    });
  };

  const cvReady = !!(cvDoc && (cvDoc.sections || []).length);
  const cvApproval = app.approvals?.cv;
  const cvApproved = !!(cvDoc?.approvedAt && cvApproval?.pdfPath);
  const has = {
    "cover-letter": !!(clDoc?.body || "").trim(),
    email: !!(emailDoc?.body || "").trim(),
    linkedin: !!(liDoc?.body || "").trim(),
    referral: referralQuestionDocs.length > 0,
    submissions: (app.submissions || []).length > 0,
  };
  const SIDE_TABS = [
    {key: "posting", label: "Job posting", icon: "link"},
    {key: "company", label: "Company", icon: "briefcase"},
    {key: "cover-letter", label: "Cover letter", icon: "file"},
    {key: "email", label: "Email", icon: "mail"},
    {key: "linkedin", label: "LinkedIn", icon: "linkedin"},
    {key: "referral", label: "Answers", icon: "award"},
    {key: "submissions", label: "Submissions", icon: "send"},
  ];

  return (
    <main className="main wide ap-page">
      <header className="ap-head">
        <div className="ap-head-main">
          <h1 className="ap-title">{app.role}</h1>
          <div className="ap-sub">
            <span>{[app.company, app.location].filter(Boolean).join(" · ")}</span>
            <StatusPill stage={app.stage}/>
            <FitChip app={app} dispatch={dispatch} addToast={addToast}/>
          </div>
        </div>
        <div className="ap-actions">
          {(app.stage === "drafting" || app.stage === "ready") && (
            <button className="btn btn-primary" onClick={handleSend}>
              <Icon name="send" size={12}/> Mark Submitted
            </button>
          )}
          {app.stage !== "closed" && (
            <button className="btn btn-secondary" onClick={handleMarkClosed} title="The recruiter has stopped taking applications for this role">
              <Icon name="lock" size={12}/> Mark Closed
            </button>
          )}
          <button className="btn btn-ghost ap-delete" onClick={handleDelete} title="Delete this application" aria-label="Delete this application">
            <Icon name="trash" size={12}/> Delete
          </button>
        </div>
      </header>

      <div className="ap-grid">
        {/* 1. The CV: shown as the finished page first; editing is one click away. */}
        <section className="ap-cv" aria-label="CV">
          <div className="ap-bar">
            <div className="list-filters compact" role="tablist" aria-label="CV view">
              <button role="tab" aria-selected={cvMode === "edit"} className={cvMode === "edit" ? "active" : ""} onClick={() => setCvMode("edit")}>Edit</button>
              <button role="tab" aria-selected={cvMode === "view"} className={cvMode === "view" ? "active" : ""} onClick={() => setCvMode("view")}>View</button>
            </div>
            {cvDoc && <DocSaveChip state={docSave?.[cvDoc.id]} onSaveNow={() => saveDocNow?.(cvDoc.id)}/>}
            <span className="ap-bar-gap"/>
            <button className="btn btn-secondary btn-sm" onClick={()=>setShowRegenerate(true)} title="Draft the CV again: say what to change, or switch to another angle">
              <Icon name="sparkle" size={12}/> Regenerate
            </button>
            {cvReady && (cvApproved ? (
              <>
                <button className="btn btn-ghost btn-sm" onClick={handleApprove} title="Render the PDF again from the current CV">
                  <Icon name="refresh" size={12}/> Update PDF
                </button>
                <a className="btn btn-primary btn-sm" href={cvApproval.pdfPath} target="_blank" rel="noreferrer">
                  <Icon name="download" size={12}/> Open PDF
                </a>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={handleApprove}>
                <Icon name="checkCircle" size={12}/> Approve &amp; get PDF
              </button>
            ))}
          </div>

          {cvDoc && <PitchCard compact app={app} onRegenerate={(i) => { setRegenAngle(i); setShowRegenerate(true); }}/>}

          {!cvReady && (
            <div className="card ap-empty">
              {isActiveGen(app)
                ? <><Icon name="refresh" size={13} className="spin"/> The CV is being written. It will appear here the moment it is ready.</>
                : "No CV on this application yet. Use Regenerate to draft one."}
            </div>
          )}
          {cvReady && cvMode === "view" && <CvPreview doc={cvDoc} onEdit={() => setCvMode("edit")}/>}
          {cvReady && cvMode === "edit" && (
            <article className="draft-paper cv">
              <div className="cvx-id">
                <h2 className="cv-title">{state.profile.personal.fullName}</h2>
                <div className="cv-contact">
                  {state.profile.personal.headline} · {state.profile.personal.email} · {state.profile.personal.phone} · {state.profile.personal.location}
                </div>
              </div>
              <CVEditor doc={cvDoc} dispatch={dispatch} headline={state.profile.personal.headline} addToast={addToast} totalExperience={cvTotalExperience(state.profile.experience)}/>
            </article>
          )}
        </section>

        {/* 2. The job posting, then 3. what gets written while applying. */}
        <aside className="ap-side" aria-label="Job posting and application extras">
          <div className="ap-side-tabs" role="tablist">
            {SIDE_TABS.map(t => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} className={`ap-side-tab ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>
                <Icon name={t.icon} size={12}/> {t.label}
                {has[t.key] && <span className="ap-dot" title="Written"/>}
              </button>
            ))}
          </div>
          <div className="ap-side-body">
        {tab === "posting" && (
          <div className="ap-posting">
            <div className="ap-posting-head">
              <div>
                <div className="ap-posting-title">{app.role}</div>
                <div className="rd-small">{[app.company, app.location, app.salary && app.salary !== "—" ? app.salary : null, app.type].filter(Boolean).join(" · ")}</div>
              </div>
              {app.url && <a className="btn btn-ghost btn-sm" href={app.url} target="_blank" rel="noreferrer"><Icon name="link" size={12}/> Open</a>}
            </div>
            {(app.requirements || []).length > 0 && (
              <div className="rd-block">
                <div className="label">Requirements</div>
                <ul className="rd-list">{app.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>
              </div>
            )}
            <div className="rd-block">
              <div className="label">Description</div>
              <div className="ap-jd">{app.jobDescription}</div>
            </div>
          </div>
        )}

        {tab === "company" && (
          <CompanyPane app={app}
            editing={showCompany} onToggleEdit={() => setShowCompany(o => !o)}
            editor={<div className="ap-company">
              <div className="label">Role type</div>
              <RoleTypePicker
                value={roleTypeOf(app)}
                onChange={(k) => {
                  dispatch({type: "UPDATE_APP_COMPANY", appId: app.id, patch: {roleType: k}});
                  addToast(`Role type set to ${ROLE_TYPE_OPTIONS.find(o => o.key === k).label}. Regenerate to rewrite the CV for it.`);
                }}
              />
              <CompanyEditPanel app={app} dispatch={dispatch}/>
            </div>}
          />
        )}

        {tab === "cover-letter" && clDoc && (clDoc.body || "").trim() && (
          <div className="composer-bar">
            <DocSaveChip state={docSave?.[clDoc.id]} onSaveNow={() => saveDocNow?.(clDoc.id)}/>
            <span className="ap-bar-gap"/>
            <button className="btn btn-primary btn-sm" onClick={handleCopyCl}><Icon name="copy" size={12}/> Copy cover letter</button>
          </div>
        )}
        {tab === "cover-letter" && clDoc && !(clDoc.body || "").trim() && (
          <article className="draft-paper">
            <div className="label">Cover letter</div>
            <p className="muted" style={{margin: "4px 0 12px", maxWidth: "62ch"}}>
              No cover letter yet. Letters are written only when you ask for one, so an application you never send costs nothing here. It will follow the pitch this CV was written to (about 20 seconds).
            </p>
            <RegenerateBar
              label="Write cover letter"
              placeholder="Optional instructions: e.g. 'keep it under 200 words', 'lead with the AI work'…"
              onRegenerate={async (feedback) => {
                try {
                  const out = await apiFetch(`/docs/${clDoc.id}/regenerate`, {method: "POST", body: {feedback}});
                  dispatch({type: "ADD_GENERATED_DOC", app: out.app, doc: out.doc});
                  addToast("Cover letter written.");
                } catch (e) {
                  addToast(`Couldn't write the cover letter: ${e.message || e}`);
                  throw e;
                }
              }}
            />
          </article>
        )}

        {tab === "cover-letter" && clDoc && (clDoc.body || "").trim() && (
          <article className="draft-paper">
            <div className="row" style={{gap: 12, marginBottom: 12, flexWrap: "wrap"}}>
              <label style={{flex: "1 1 240px"}}>
                <div className="label">Addressee</div>
                <input className="input" value={clDoc.addressee || ""}
                  onChange={(e)=>dispatch({type:"UPDATE_DOC_META", docId: clDoc.id, patch: {addressee: e.target.value}})}/>
              </label>
              <label style={{flex: "2 1 360px"}}>
                <div className="label">Subject</div>
                <input className="input" value={clDoc.subject || ""}
                  onChange={(e)=>dispatch({type:"UPDATE_DOC_META", docId: clDoc.id, patch: {subject: e.target.value}})}/>
              </label>
            </div>
            <div className="label">Body</div>
            <textarea
              className="textarea"
              rows={22}
              value={clDoc.body || ""}
              onChange={(e)=>dispatch({type:"UPDATE_DOC_BODY", docId: clDoc.id, body: e.target.value})}
              style={{fontFamily: "var(--font-sans)", fontSize: 14, lineHeight: "22px", whiteSpace: "pre-wrap"}}
            />
            <div className="foot-meta" style={{marginTop: 8}}>
              {(clDoc.body || "").length.toLocaleString()} chars · {(clDoc.body || "").split(/\s+/).filter(Boolean).length} words
            </div>
            <RegenerateBar
              onRefine={async (feedback) => {
                try {
                  const out = await apiFetch(`/docs/${clDoc.id}/refine`, {method: "POST", body: {part: "letter", feedback}});
                  dispatch({type: "ADD_GENERATED_DOC", app: out.app, doc: out.doc});
                  addToast("Cover letter refined with Gemini.");
                } catch (e) { addToast(`Not refined: ${e.message || e}`); throw e; }
              }}
              label="Regenerate cover letter"
              placeholder="Optional feedback — e.g. 'cut the third paragraph', 'lead with the AI work instead'…"
              onRegenerate={async (feedback) => {
                try {
                  const out = await apiFetch(`/docs/${clDoc.id}/regenerate`, {method: "POST", body: {feedback}});
                  dispatch({type: "ADD_GENERATED_DOC", app: out.app, doc: out.doc});
                  addToast("Cover letter regenerated.");
                } catch (e) {
                  addToast(`Regenerate failed: ${e.message || e}`);
                  throw e;
                }
              }}
            />
          </article>
        )}

        {tab === "email" && (
          <EmailPane app={app} emailDoc={emailDoc} dispatch={dispatch} addToast={addToast} docSave={docSave} saveDocNow={saveDocNow}/>
        )}
        {tab === "linkedin" && (
          <LinkedinPane app={app} liDoc={liDoc} dispatch={dispatch} addToast={addToast} docSave={docSave} saveDocNow={saveDocNow}/>
        )}
        {tab === "referral" && (
          <ReferralQuestionsPane app={app} questionDocs={referralQuestionDocs} dispatch={dispatch} addToast={addToast} docSave={docSave} saveDocNow={saveDocNow}/>
        )}
        {tab === "submissions" && (
          <SubmissionsPane app={app} dispatch={dispatch} addToast={addToast} onAdd={() => setSubmitForm("add")}/>
        )}
          </div>
        </aside>
      </div>

      {submitForm && (
        <SubmissionModal app={app} mode={submitForm} onClose={() => setSubmitForm(null)} dispatch={dispatch} addToast={addToast}/>
      )}

      <div style={{marginTop: 32, paddingTop: 18, borderTop: "1px solid var(--hairline)", display:"flex", alignItems:"center", gap: 18}}>
        <span className="foot-meta">draft_id {app.id} · saved {fmtRelative(app.updatedAt)}</span>
        <a className="foot-meta" href="#" onClick={(e)=>{e.preventDefault(); navigate("/logs?app="+app.id);}} style={{marginLeft:"auto", color:"var(--accent-deep)", textDecoration:"none"}}>View change log for this application →</a>
      </div>

      {showSent && (
        <div className="modal-veil" onClick={()=>setShowSent(false)}>
          <div className="modal" onClick={(e)=>e.stopPropagation()}>
            <h3>Sent.</h3>
            <p>Marked submitted. The PDFs and source documents are stored locally — pull them up anytime from the application card.</p>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={()=>setShowSent(false)}>Stay on this application</button>
              <button className="btn btn-primary" onClick={()=>{ setShowSent(false); navigate("/board"); }}>Back to board</button>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="modal-veil" onClick={()=>setShowDeleteConfirm(false)}>
          <div className="modal" onClick={(e)=>e.stopPropagation()}>
            <h3>Delete this application?</h3>
            <p style={{marginTop: 4, marginBottom: 12}}>
              <b>{app.role}</b> · {app.company}
            </p>
            <p style={{color: "var(--ink-2)", fontSize: 13, lineHeight: "20px"}}>
              This permanently removes the application JSON, both CV / cover-letter drafts, the cached posting,
              and the approved PDFs in <span className="mono">data/exports/{app.id}/</span> from disk. The
              change-log entries are kept (so you can see this app existed). This cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={()=>setShowDeleteConfirm(false)}
                autoFocus
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={confirmDelete}
                style={{background: "var(--danger)", color: "white", borderColor: "var(--danger)"}}
              >
                <Icon name="trash" size={12}/> Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {showRegenerate && (
        <RegenerateModal app={app} presetAngle={regenAngle} onClose={()=>{ setShowRegenerate(false); setRegenAngle(null); }} dispatch={dispatch} navigate={navigate} addToast={addToast}/>
      )}
    </main>
  );
};

Object.assign(window, {EditorPage});
