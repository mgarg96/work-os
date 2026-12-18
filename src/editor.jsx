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
const RegenerateBar = ({onRegenerate, label = "Regenerate", placeholder = "Optional feedback for this regenerate…"}) => {
  const [feedback, setFeedback] = useStateE("");
  const [busy, setBusy] = useStateE(false);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onRegenerate(feedback.trim());
      setFeedback(""); // one-time — cleared once it's been used
    } catch (e) {
      // onRegenerate already toasts its own failure; keep the feedback text
      // so the user doesn't have to retype it before retrying.
    } finally {
      setBusy(false);
    }
  };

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
      <button className="btn btn-ghost btn-sm" onClick={run} disabled={busy} style={{flexShrink: 0}}>
        <Icon name={busy ? "refresh" : "sparkle"} size={11}/> {busy ? "Regenerating…" : label}
      </button>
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
const CVEditor = ({doc, dispatch, headline, addToast}) => {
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
      addToast?.(`Regenerate failed: ${e.message || e}`);
      throw e; // let RegenerateBar know it failed (keeps the feedback text for retry)
    }
  };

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

  return (
    <div className="cv-editor" style={{display: "flex", flexDirection: "column", gap: 18}}>
      {sections.map((sec, si) => {
        const isSummary = sec.id === "summary";
        const isProjects = sec.id === "projects";
        const isSkills = sec.id === "skills";
        const isExperience = sec.id === "experience";
        const sectionTitle = isSummary ? "About" : (sec.name || "");
        return (
        <div className="cv-section" key={sec.id || si} style={{borderTop: si > 0 ? "1px solid var(--hairline)" : "none", paddingTop: si > 0 ? 18 : 0}}>
          <div className="row between" style={{alignItems: "center", marginBottom: 8}}>
            {isSummary ? (
              <div style={{fontWeight: 600, fontSize: 13, color: "var(--ink)", letterSpacing: "0.01em"}}>
                {sectionTitle}
              </div>
            ) : (
              <input
                className="input"
                value={sec.name || ""}
                onChange={(e)=>updateSection(si, {name: e.target.value})}
                style={{maxWidth: 360, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", fontSize: 12}}
              />
            )}
            <button className="btn btn-ghost btn-sm" onClick={()=>removeSection(si)}>
              <Icon name="trash" size={11}/> Remove section
            </button>
          </div>

          <div style={{display: "flex", flexDirection: "column", gap: 14}}>
            {(sec.entries || []).map((entry, ei) => (
              <div key={ei} className="cv-entry" style={{padding: 12, background: "var(--paper-2)", borderRadius: 8}}>
                {entry.kvs ? (
                  <div style={{display: "flex", flexDirection: "column", gap: 6}}>
                    {entry.kvs.map(([k, v], ki) => (
                      <div key={ki}>
                        <div className="row" style={{gap: 8, alignItems: "flex-start"}}>
                          {!isSummary && (
                            <input
                              className="input"
                              value={k}
                              onChange={(e)=>updateKv(si, ei, ki, 0, e.target.value)}
                              style={{maxWidth: 180, fontWeight: 600}}
                            />
                          )}
                          <textarea
                            className="textarea"
                            value={v}
                            onChange={(e)=>updateKv(si, ei, ki, 1, e.target.value)}
                            rows={Math.min(8, Math.max(isSummary ? 4 : 2, Math.ceil((v?.length || 0) / 80)))}
                            style={{flex: 1}}
                          />
                          {!isSummary && (
                            <button className="btn btn-ghost btn-sm" onClick={()=>removeKv(si, ei, ki)} title="Remove row">
                              <Icon name="trash" size={11}/>
                            </button>
                          )}
                        </div>
                        {/* Projects collapsed into one combined kv entry (verbatim/skip-tailoring
                            CVs only) — "each project" means each row here, so the bar is per-row. */}
                        {isProjects && (
                          <RegenerateBar
                            label="Regenerate this project"
                            onRegenerate={(feedback) => regenerate(
                              "regenerate-project", {entryIndex: ei, rowIndex: ki, feedback}, "Project regenerated."
                            )}
                          />
                        )}
                      </div>
                    ))}
                    {isSummary && (
                      <RegenerateBar
                        label="Regenerate summary"
                        onRegenerate={(feedback) => regenerate("regenerate-summary", {feedback}, "Summary regenerated.")}
                      />
                    )}
                    {!isSummary && (
                      <div className="row" style={{gap: 8, marginTop: 4, alignItems: "center", flexWrap: "wrap"}}>
                        <button className="btn btn-ghost btn-sm" onClick={()=>addKv(si, ei)}><Icon name="plus" size={11}/> Add row</button>
                        <button className="btn btn-ghost btn-sm" onClick={()=>removeEntry(si, ei)}><Icon name="trash" size={11}/> Remove entry</button>
                        {isSkills && (
                          <div style={{flexBasis: "100%"}}>
                            <RegenerateBar
                              label="Regenerate skills"
                              onRegenerate={(feedback) => regenerate("regenerate-skills", {feedback}, "Skills regenerated.")}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{display: "flex", flexDirection: "column", gap: 8}}>
                    <div className="row" style={{gap: 8, flexWrap: "wrap"}}>
                      <label style={{flex: "1 1 220px"}}>
                        <div className="label">Role</div>
                        <input className="input" value={entry.role || ""} onChange={(e)=>updateEntry(si, ei, {role: e.target.value})}/>
                      </label>
                      <label style={{flex: "1 1 220px"}}>
                        <div className="label">Organisation</div>
                        <input className="input" value={entry.org || ""} onChange={(e)=>updateEntry(si, ei, {org: e.target.value})}/>
                      </label>
                      {!isProjects && (
                        <label style={{flex: "1 1 160px"}}>
                          <div className="label">When</div>
                          <input className="input" value={entry.when || ""} onChange={(e)=>updateEntry(si, ei, {when: e.target.value})}/>
                        </label>
                      )}
                    </div>
                    <div>
                      <div className="label">Bullets · {entry.bullets?.length || 0}</div>
                      {(entry.bullets || []).map((b, bi) => (
                        <div key={bi} className="row" style={{gap: 8, marginBottom: 6, alignItems: "flex-start"}}>
                          <span className="mono" style={{color:"var(--ink-3)", paddingTop: 8, fontSize: 12, minWidth: 16}}>{bi + 1}</span>
                          <textarea
                            className="textarea"
                            value={b}
                            onChange={(e)=>updateBullet(si, ei, bi, e.target.value)}
                            rows={Math.min(6, Math.max(2, Math.ceil((b?.length || 0) / 80)))}
                            style={{flex: 1}}
                          />
                          <div style={{display:"flex", flexDirection:"column", gap: 2}}>
                            <button className="btn btn-ghost btn-sm" disabled={bi === 0}                              onClick={()=>moveBullet(si, ei, bi, -1)} title="Move up">
                              <Icon name="arrowUp" size={11}/>
                            </button>
                            <button className="btn btn-ghost btn-sm" disabled={bi === (entry.bullets.length - 1)}    onClick={()=>moveBullet(si, ei, bi, +1)} title="Move down">
                              <Icon name="arrowDown" size={11}/>
                            </button>
                            <button className="btn btn-ghost btn-sm"                                                  onClick={()=>removeBullet(si, ei, bi)} title="Remove bullet">
                              <Icon name="trash" size={11}/>
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="row" style={{gap: 8, marginTop: 4}}>
                        <button className="btn btn-ghost btn-sm" onClick={()=>addBullet(si, ei)}><Icon name="plus" size={11}/> Add bullet</button>
                        <button className="btn btn-ghost btn-sm" onClick={()=>removeEntry(si, ei)} style={{marginLeft: "auto"}}><Icon name="trash" size={11}/> Remove entry</button>
                      </div>
                      {isExperience && (
                        <RegenerateBar
                          label="Regenerate this role"
                          onRegenerate={(feedback) => regenerate(
                            "regenerate-experience", {entryIndex: ei, feedback}, "Experience entry regenerated."
                          )}
                        />
                      )}
                      {isProjects && (
                        <RegenerateBar
                          label="Regenerate this project"
                          onRegenerate={(feedback) => regenerate(
                            "regenerate-project", {entryIndex: ei, feedback}, "Project regenerated."
                          )}
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="row" style={{gap: 8, marginTop: 10}}>
            <button className="btn btn-secondary btn-sm" onClick={()=>addJobEntry(si)}><Icon name="plus" size={11}/> Add role entry</button>
            <button className="btn btn-secondary btn-sm" onClick={()=>addKvEntry(si)}><Icon name="plus" size={11}/> Add key/value entry</button>
          </div>
        </div>
        );
      })}

      <div className="row" style={{marginTop: 6}}>
        <button className="btn btn-secondary btn-sm" onClick={addSection}><Icon name="plus" size={11}/> Add section</button>
      </div>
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

// Regenerate modal — redo the CV + cover letter for an already-generated
// application with a different positioning, without re-scraping or
// re-picking experience context (those carry over from app.contextMask).
// Same picker as the wizard (PositioningPicker, src/wizard.jsx): the app's
// saved brief if it has one, otherwise options are built from its cached JD
// (POST /api/apps/:id/brief). Runs the same background pipeline in place.
const RegenerateModal = ({app, onClose, dispatch, navigate, addToast}) => {
  const saved = app.contextMask?.brief;
  // A brief built for a different role type (the user changed it since) is
  // stale: rebuild. Briefs from before role types existed were product.
  const savedFits = saved?.options && (saved.roleType || "product") === roleTypeOf(app);
  const [brief, setBrief] = useStateE(savedFits ? { state: "done", brief: saved } : { state: "idle" });
  // Array of chosen option indices (several angles can be combined). Seeded
  // from the saved choice (a number or an array).
  const [selected, setSelected] = useStateE(() => Array.isArray(saved?.selected) ? saved.selected : (typeof saved?.selected === "number" ? [saved.selected] : []));
  const toggle = (i) => setSelected(a => a.includes(i) ? a.filter(x => x !== i) : [...a, i]);
  const [positioningNotes, setPositioningNotes] = useStateE(app.contextMask?.positioningNotes || "");
  const [busy, setBusy] = useStateE(false);

  const readJd = async () => {
    setBrief({ state: "running", startedAt: Date.now() }); setSelected([]);
    try {
      const out = await apiFetch(`/apps/${app.id}/brief`, { method: "POST" });
      setBrief({ state: "done", brief: out.brief });
    } catch (e) {
      setBrief({ state: "failed", error: e.serverError?.error || e.message || String(e) });
    }
  };
  useEffectE(() => { if (brief.state === "idle") readJd(); /* eslint-disable-next-line */ }, []);

  const canRegenerate = selected.length > 0 || positioningNotes.trim().length > 0;
  const onRegenerate = async () => {
    if (busy || !canRegenerate) return;
    setBusy(true);
    try {
      const out = await apiFetch(`/apps/${app.id}/regenerate`, {
        method: "POST",
        body: {
          positioning: "brief",
          positioningNotes: positioningNotes.trim() || "",
          // null (not ready) makes the server build a fresh one.
          brief: brief.state === "done" ? { ...brief.brief, selected: selected.length === 0 ? null : selected.length === 1 ? selected[0] : selected.slice().sort((a, b) => a - b) } : null,
        },
      });
      dispatch({type: "START_GEN", app: out.app});
      onClose();
      navigate("/board");
      addToast(`Regenerating ${app.company} — check the progress tray.`);
    } catch (e) {
      addToast(`Regenerate failed: ${e.message || e}`);
      setBusy(false);
    }
  };

  const experience = app.contextMask?.experience || [];
  return (
    <div className="modal-veil" onClick={onClose}>
      <div className="modal" onClick={(e)=>e.stopPropagation()} style={{maxWidth: 680, maxHeight: "88vh", overflowY: "auto"}}>
        <h3>Regenerate this application</h3>
        <p style={{margin: "4px 0 14px", fontSize: 13, color: "var(--ink-2)"}}>
          Redraft the CV with a different positioning. The job posting and your experience-context
          selections stay the same; only the framing changes. A cover letter you already have is left as it is.
        </p>

        <div className="card" style={{padding: 0, marginBottom: 14}}>
          <PositioningPicker
            brief={brief} selected={selected} onToggle={toggle}
            notes={positioningNotes} setNotes={setPositioningNotes} onReread={readJd}
            excluded={(slug) => experience.length > 0 && !experience.includes(slug)}
          />
        </div>

        <div className="modal-actions">
          {!canRegenerate && <span className="foot-meta" style={{alignSelf: "center", marginRight: "auto"}}>Choose a positioning or write your own.</span>}
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" onClick={onRegenerate} disabled={busy || !canRegenerate}>
            <Icon name={busy ? "refresh" : "sparkle"} size={12}/> {busy ? "Starting…" : "Regenerate"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---- Main editor page ----
const EditorPage = ({state, dispatch, navigate, params, addToast, docSave, saveDocNow}) => {
  const [tab, setTab] = useStateE("cover-letter"); // cover-letter | cv | posting
  const [showSent, setShowSent] = useStateE(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useStateE(false);
  const [showRegenerate, setShowRegenerate] = useStateE(false);

  // Esc closes any modal — keyboard hygiene per the plan.
  useEffectE(() => {
    if (!showSent && !showDeleteConfirm && !showRegenerate) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (showSent) setShowSent(false);
        if (showDeleteConfirm) setShowDeleteConfirm(false);
        if (showRegenerate) setShowRegenerate(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSent, showDeleteConfirm, showRegenerate]);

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

  const handleSend = () => {
    dispatch({type: "MOVE_STAGE", id: app.id, stage: "submitted", submittedAt: new Date().toISOString()});
    setShowSent(true);
  };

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

  return (
    <main className="main wide">
      <div className="row between" style={{marginBottom: 4, alignItems: "flex-start"}}>
        <div>
          <h1 className="page-h1 serif" style={{fontSize: 32, lineHeight:"38px"}}>{app.role}</h1>
          <p className="page-sub" style={{marginBottom: 8}}>
            {app.company} · {app.location} · <a className="tlink" href={app.url} target="_blank" rel="noreferrer">View original posting</a>
          </p>
          <FitChip app={app} dispatch={dispatch} addToast={addToast}/>
          <div className="row" style={{gap: 10, marginTop: 10, alignItems: "center"}}>
            <span className="label" style={{margin: 0, whiteSpace: "nowrap"}}>Role type</span>
            <RoleTypePicker
              value={roleTypeOf(app)}
              onChange={(k) => {
                dispatch({type: "UPDATE_APP_COMPANY", appId: app.id, patch: {roleType: k}});
                addToast(`Role type set to ${ROLE_TYPE_OPTIONS.find(o => o.key === k).label}. Regenerate to rewrite the CV and cover letter for it.`);
              }}
            />
          </div>
        </div>
        <div className="row" style={{gap: 8, flexWrap: "wrap", justifyContent: "flex-end"}}>
          <StatusPill stage={app.stage}/>
          <a
            className="btn btn-secondary"
            href={cvPdf || "#"}
            target="_blank"
            rel="noreferrer"
            title={cvPdf ? "Download the approved CV.pdf" : "Approve the CV first to enable this download"}
            style={!cvPdf ? {opacity: 0.45, pointerEvents: "none"} : undefined}
            aria-disabled={!cvPdf}
          >
            <Icon name="download" size={12}/> CV PDF
          </a>
          <button className="btn btn-secondary" onClick={()=>setShowRegenerate(true)} title="Redo the CV + cover letter with a different positioning">
            <Icon name="sparkle" size={12}/> Regenerate
          </button>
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
          <button className="btn btn-ghost" onClick={handleDelete} title="Delete this application" style={{color: "var(--danger-deep)"}}>
            <Icon name="trash" size={12}/> Delete
          </button>
        </div>
      </div>

      <div style={{height: 24}}/>

      <div className="tabs">
        <button className={`tab ${tab === "cover-letter" ? "active" : ""}`} onClick={()=>setTab("cover-letter")}>
          <Icon name="file" size={13}/> Cover letter
        </button>
        <button className={`tab ${tab === "cv" ? "active" : ""}`} onClick={()=>setTab("cv")}>
          <Icon name="files" size={13}/> CV
        </button>
        <button className={`tab ${tab === "posting" ? "active" : ""}`} onClick={()=>setTab("posting")}>
          <Icon name="link" size={13}/> Job posting
        </button>
        <button className={`tab ${tab === "email" ? "active" : ""}`} onClick={()=>setTab("email")}>
          <Icon name="mail" size={13}/> Email
        </button>
        <button className={`tab ${tab === "linkedin" ? "active" : ""}`} onClick={()=>setTab("linkedin")}>
          <Icon name="linkedin" size={13}/> LinkedIn
        </button>
        <button className={`tab ${tab === "referral" ? "active" : ""}`} onClick={()=>setTab("referral")}>
          <Icon name="award" size={13}/> Referral
        </button>
      </div>

      <div>
        {tab !== "posting" && currentDoc && (
          <div className="composer-bar" style={{flexWrap: "wrap"}}>
            <DocSaveChip state={currentDocSave} onSaveNow={() => saveDocNow?.(currentDoc.id)}/>
            <span style={{marginLeft: "auto"}}/>
            {tab === "cover-letter" && (
              <button className="btn btn-primary btn-sm" onClick={handleCopyCl}>
                <Icon name="copy" size={12}/> Copy cover letter
              </button>
            )}
            {tab === "cv" && (() => {
              const kind = "cv";
              const approval = app.approvals?.[kind];
              const isApproved = !!currentDoc.approvedAt;
              if (isApproved && approval?.pdfPath) {
                return (
                  <>
                    <span className="docchip" style={{background:"var(--success-soft)", color:"var(--success-deep)"}}>
                      <Icon name="checkCircle" size={11}/> Approved
                    </span>
                    <a className="btn btn-ghost btn-sm" href={approval.pdfPath} target="_blank" rel="noreferrer">
                      <Icon name="download" size={12}/> Open PDF
                    </a>
                    <button className="btn btn-secondary btn-sm" onClick={handleApprove}>
                      <Icon name="refresh" size={12}/> Re-approve & overwrite PDF
                    </button>
                  </>
                );
              }
              return (
                <button className="btn btn-primary btn-sm" onClick={handleApprove}>
                  <Icon name="checkCircle" size={12}/> Approve & generate PDF
                </button>
              );
            })()}
          </div>
        )}

        {tab === "cover-letter" && clDoc && !(clDoc.body || "").trim() && (
          <article className="draft-paper">
            <div className="label">Cover letter</div>
            <p className="muted" style={{margin: "4px 0 12px", maxWidth: "62ch"}}>
              No cover letter yet. Letters are written only when you ask for one, so an application you never send costs nothing here. It will follow the positioning you chose for the CV (about 20 seconds).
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

        {tab === "cv" && cvDoc && (
          <article className="draft-paper cv">
            <div style={{borderBottom:"1px solid var(--hairline)", paddingBottom: 16, marginBottom: 16}}>
              <h2 className="cv-title">{state.profile.personal.fullName}</h2>
              <div className="cv-contact">
                {state.profile.personal.headline} · {state.profile.personal.email} · {state.profile.personal.phone} · {state.profile.personal.location}
              </div>
            </div>
            <CVEditor doc={cvDoc} dispatch={dispatch} headline={state.profile.personal.headline} addToast={addToast}/>
          </article>
        )}

        {tab === "posting" && (
          <article className="draft-paper" style={{whiteSpace:"pre-wrap"}}>
            <div style={{borderBottom:"1px solid var(--hairline)", paddingBottom: 14, marginBottom: 18}}>
              <h2 className="cv-title" style={{fontSize: 22}}>{app.role}</h2>
              <div className="cv-contact">{app.company} · {app.location} · {app.salary} · {app.type}</div>
            </div>

            {/* Manual override panel for the structured company metadata. Every
                change debounce-PATCHes the app via UPDATE_APP_COMPANY in
                dispatchAndPersist, and is revertable as a company-meta-edit log. */}
            <CompanyEditPanel app={app} dispatch={dispatch}/>

            <div style={{marginBottom: 16}}>
              <div className="label">Requirements (extracted)</div>
              <ul style={{margin: 0, paddingLeft: 18, color:"var(--ink-2)", fontSize: 13, lineHeight: "22px"}}>
                {(app.requirements || []).map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
            <div className="label">Description</div>
            <div style={{fontSize: 14, lineHeight: "22px", color:"var(--ink-2)"}}>{app.jobDescription}</div>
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
      </div>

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
        <RegenerateModal app={app} onClose={()=>setShowRegenerate(false)} dispatch={dispatch} navigate={navigate} addToast={addToast}/>
      )}
    </main>
  );
};

Object.assign(window, {EditorPage});
