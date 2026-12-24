// Profile, Logs, Export pages.
const { useState: useStateP, useMemo: useMemoP } = React;

// ====== PROFILE PAGE ======
const PROFILE_SECTIONS = [
  {key:"personal",   name:"Personal info",  icon:"user"},
  {key:"experience", name:"Work experience", icon:"briefcase"},
  {key:"education",  name:"Education",       icon:"award"},
  {key:"skills",     name:"Skills & tools",  icon:"code"},
  {key:"projects",   name:"Projects & writing", icon:"book"},
  {key:"traits",     name:"Traits & values", icon:"sparkle"},
  {key:"notes",      name:"About-me notes",  icon:"file"},
  {key:"playbook",   name:"Resume playbook", icon:"book"},
];

// ====== RESUME PLAYBOOK (Profile → Resume playbook) ======
// Standing rules for every CV and facts about your experience that are not in
// the experience files yet (server/playbook.mjs, data/playbook.json). Grows
// from the answers you give before each draft; editable here. Saves itself.
const PLAYBOOK_SOURCE = {seed: "from your first brief", answer: "from an answer", manual: "added by hand"};
const PlaybookSection = ({addToast}) => {
  const [pb, setPb] = useStateP(null);
  const [saved, setSaved] = useStateP("clean");   // clean | saving | saved | error
  const timer = React.useRef(null);
  React.useEffect(() => {
    apiFetch("/playbook").then(setPb).catch(() => setPb({rules: [], facts: []}));
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, []);
  const save = (next) => {
    setPb(next); setSaved("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await apiFetch("/playbook", {method: "PUT", body: next}); setSaved("saved"); }
      catch (e) { setSaved("error"); addToast?.(`Playbook not saved: ${e.message || e}`); }
    }, 800);
  };
  if (!pb) return <div className="card"><div className="muted">Loading…</div></div>;
  const edit = (key, i, text) => save({...pb, [key]: pb[key].map((e, ix) => ix === i ? {...e, text} : e)});
  const remove = (key, i) => save({...pb, [key]: pb[key].filter((_, ix) => ix !== i)});
  const add = (key) => save({...pb, [key]: [...pb[key], {id: `pb_new_${Date.now()}`, text: "", source: "manual", at: new Date().toISOString()}]});
  const list = (key, title, help, addLabel, placeholder) => (
    <div className="card">
      <div className="row between">
        <h4 style={{margin: 0}}>{title} <span className="foot-meta">· {pb[key].length}</span></h4>
        <button className="btn btn-secondary btn-sm" onClick={() => add(key)}><Icon name="plus" size={12}/> {addLabel}</button>
      </div>
      <p className="helper" style={{marginTop: 6, marginBottom: 12}}>{help}</p>
      {pb[key].length === 0 && <div className="muted" style={{fontSize: 13}}>None yet.</div>}
      {pb[key].map((e, i) => (
        <div key={e.id || i} className="pb-item">
          {e.question && <div className="foot-meta">Asked: {e.question}</div>}
          <div className="row" style={{gap: 8, alignItems: "flex-start"}}>
            <textarea className="textarea" rows={2} style={{flex: 1}} value={e.text} placeholder={placeholder}
              aria-label={`${title} ${i + 1}`} onChange={ev => edit(key, i, ev.target.value)}/>
            <button className="btn btn-ghost btn-sm" title="Remove" aria-label={`Remove ${title.toLowerCase()} ${i + 1}`} onClick={() => remove(key, i)}><Icon name="trash" size={12}/></button>
          </div>
          <div className="foot-meta">{PLAYBOOK_SOURCE[e.source] || e.source}{e.at ? ` · ${new Date(e.at).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"})}` : ""}</div>
        </div>
      ))}
    </div>
  );
  return (
    <div className="stack" style={{gap: 14}}>
      <div className="row between">
        <p className="helper" style={{margin: 0, maxWidth: 640}}>
          How you want every CV written, in your own words. Each job asks you a few questions before drafting; answers you mark
          "Every CV from now on" land here as rules, and answers marked "A fact about my experience" land here as facts. The job read,
          the CV writer and the screen review all follow this page, and you are not asked what it already answers.
        </p>
        <span className="docchip">{saved === "saving" ? "Saving…" : saved === "error" ? "Not saved" : saved === "saved" ? "Saved" : "Up to date"}</span>
      </div>
      {list("rules", "Rules", "Applied to every CV. Later answers and one-off instructions for a single job can override them for that job.", "Add rule", "e.g., never lead with years of experience")}
      {list("facts", "Facts about my experience", "True things your experience files don't say yet. They count as evidence: they can close a gap or make a keyword usable. Better still, add the full story to the employer's files.", "Add fact", "e.g., at Alation I ran weekly calls with 12 enterprise accounts")}
    </div>
  );
};

// Visible save-state for the Profile page. The actual debounce + PUT
// lives in App.dispatchAndPersist (src/app.jsx); this just renders it.
const ProfileSaveChip = ({profileSave, onSaveNow}) => {
  const [, tick] = useStateP(0);
  // Re-render every 30s so "5s ago" → "1m ago" stays accurate.
  React.useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const ps = profileSave || {status: "idle"};
  const status = ps.status;

  if (status === "saving") {
    return (
      <span className="docchip" style={{background:"var(--warning-soft)", color:"var(--warning-deep)"}}>
        <Icon name="refresh" size={11}/> Saving…
      </span>
    );
  }
  if (status === "dirty") {
    return (
      <>
        <span className="docchip" style={{background:"var(--warning-soft)", color:"var(--warning-deep)"}}>
          <Icon name="refresh" size={11}/> Unsaved changes
        </span>
        <button className="btn btn-ghost btn-sm" onClick={onSaveNow} title="Save changes immediately">
          <Icon name="check" size={12}/> Save now
        </button>
      </>
    );
  }
  if (status === "error") {
    return (
      <span className="docchip" style={{background:"var(--danger-soft)", color:"var(--danger-deep)"}}>
        <Icon name="x" size={11}/> Save failed ·
        <a className="tlink" onClick={onSaveNow} style={{marginLeft: 4}}>Retry</a>
      </span>
    );
  }
  // idle / saved
  const at = ps.at;
  return (
    <>
      <span className="docchip" style={{background:"var(--success-soft)", color:"var(--success-deep)"}}>
        <Icon name="checkCircle" size={11}/> All changes saved{at ? ` · ${fmtRelative(new Date(at).toISOString())}` : ""}
      </span>
      <button
        className="btn btn-ghost btn-sm"
        onClick={onSaveNow}
        disabled={status !== "dirty" && status !== "error"}
        title={status === "saved" ? "Nothing to save" : "Save changes immediately"}
      >
        <Icon name="check" size={12}/> Save now
      </button>
    </>
  );
};

const ProfilePage = ({state, dispatch, navigate, addToast, params, profileSave, saveProfileNow}) => {
  const [section, setSection] = useStateP(params.section || "personal");
  const [editing, setEditing] = useStateP(null); // id of entry being edited

  // ---- Corpus state ----
  const [corpusIndex, setCorpusIndex] = useStateP(null);  // {slug: {company, role, duration, topics, fileIndex}}
  const [corpusOpen, setCorpusOpen] = useStateP(null);    // slug | "_pre" | null
  const [corpusActiveFile, setCorpusActiveFile] = useStateP(null); // current file in slide-over
  const [corpusContent, setCorpusContent] = useStateP("");
  const [corpusSavedState, setCorpusSavedState] = useStateP("clean"); // clean | saving | saved | error
  const corpusSaveTimer = React.useRef(null);

  React.useEffect(() => {
    apiFetch("/experience").then(j => setCorpusIndex(j)).catch(() => setCorpusIndex({experiences: {}, slugs: [], hasPre: false}));
  }, []);

  const openCorpus = async (slug, fileName) => {
    const file = fileName || (slug === "_pre" ? "pre_inc42.md" : "overview.md");
    setCorpusOpen(slug);
    setCorpusActiveFile(file);
    setCorpusSavedState("clean");
    try {
      const path = slug === "_pre" ? "/experience/_pre" : `/experience/${slug}/${file}`;
      const out = await apiFetch(path);
      setCorpusContent(out.content || "");
    } catch (e) {
      setCorpusContent(`# Error loading ${file}\n\n${e.message || e}`);
    }
  };

  const onCorpusEdit = (val) => {
    setCorpusContent(val);
    setCorpusSavedState("saving");
    if (corpusSaveTimer.current) clearTimeout(corpusSaveTimer.current);
    corpusSaveTimer.current = setTimeout(async () => {
      try {
        const path = corpusOpen === "_pre" ? "/experience/_pre" : `/experience/${corpusOpen}/${corpusActiveFile}`;
        await apiFetch(path, { method: "PUT", body: { content: val } });
        setCorpusSavedState("saved");
      } catch (e) {
        setCorpusSavedState("error");
        addToast?.(`Save failed: ${e.message || e}`);
      }
    }, 800);
  };

  const p = state.profile;

  const updatePersonal = (field, value) => dispatch({type: "UPDATE_PERSONAL", field, value});
  const updateLinks = (i, field, value) => dispatch({type: "UPDATE_LINK", i, field, value});
  const addLink = () => dispatch({type: "ADD_LINK"});
  const removeLink = (i) => dispatch({type: "REMOVE_LINK", i});

  return (
    <main className="main wide">
      <div className="row between" style={{marginBottom: 4}}>
        <div>
          <h1 className="page-h1">Your context</h1>
          <p className="page-sub" style={{marginBottom: 0}}>The single source Tailor leans on for every application. All edits are logged — restore any change from the log.</p>
        </div>
        <div className="row" style={{gap:8}}>
          <ProfileSaveChip profileSave={profileSave} onSaveNow={saveProfileNow}/>
          <span className="docchip"><Icon name="lock" size={11}/> Stored locally</span>
        </div>
      </div>

      <div style={{height: 24}}/>

      <div className="profile-grid">
        <nav className="profile-nav">
          {PROFILE_SECTIONS.map(s => (
            <button key={s.key} className={section === s.key ? "active" : ""} onClick={()=>setSection(s.key)}>
              {s.name}
            </button>
          ))}
        </nav>

        <div>
          {section === "personal" && (
            <>
              <div className="card">
                <h4>Identity</h4>
                <div className="field-grid">
                  <div>
                    <label className="label">Full name</label>
                    <input className="input" value={p.personal.fullName} onChange={e => updatePersonal("fullName", e.target.value)}/>
                  </div>
                  <div>
                    <label className="label">Headline</label>
                    <input className="input" value={p.personal.headline} onChange={e => updatePersonal("headline", e.target.value)}/>
                  </div>
                  <div>
                    <label className="label">Email</label>
                    <input className="input" value={p.personal.email} onChange={e => updatePersonal("email", e.target.value)}/>
                  </div>
                  <div>
                    <label className="label">Phone</label>
                    <input className="input" value={p.personal.phone} onChange={e => updatePersonal("phone", e.target.value)}/>
                  </div>
                </div>
                <div className="field-grid full" style={{marginTop: 12}}>
                  <div>
                    <label className="label">Location</label>
                    <input className="input" value={p.personal.location} onChange={e => updatePersonal("location", e.target.value)}/>
                    <p className="helper">Show as "City · open to remote" in the CV header.</p>
                  </div>
                </div>
              </div>

              <div className="card" style={{marginTop: 14}}>
                <div className="row between" style={{marginBottom: 12}}>
                  <h4 style={{margin:0}}>Links</h4>
                  <button className="btn btn-ghost btn-sm" onClick={addLink}><Icon name="plus" size={12}/> Add link</button>
                </div>
                {p.personal.links.map((l, i) => (
                  <div key={i} className="row" style={{marginBottom: 8, gap: 8}}>
                    <input className="input" placeholder="Label" value={l.label} onChange={e => updateLinks(i, "label", e.target.value)} style={{maxWidth: 160}}/>
                    <input className="input" placeholder="URL" value={l.url} onChange={e => updateLinks(i, "url", e.target.value)}/>
                    <IconBtn name="trash" label="Remove" subtle onClick={() => removeLink(i)}/>
                  </div>
                ))}
              </div>
            </>
          )}

          {section === "experience" && (
            <div className="stack" style={{gap: 14}}>
              {corpusIndex?.hasPre && (
                <div className="card" style={{background:"var(--paper-2)", padding: "14px 16px"}}>
                  <div className="row between" style={{alignItems:"center"}}>
                    <div>
                      <h4 style={{margin: 0}}>Career narrative</h4>
                      <p style={{fontSize:12, color:"var(--ink-3)", margin:"4px 0 0"}}>First-person backstory (<span className="mono">pre_inc42.md</span>) — voice + arc reference for cover letters.</p>
                    </div>
                    <button className="btn btn-secondary btn-sm" onClick={()=>openCorpus("_pre")}>
                      <Icon name="file" size={12}/> Open editor
                    </button>
                  </div>
                </div>
              )}
              <div className="row between">
                <h2 style={{fontSize:16, fontWeight:500, color:"var(--ink-2)", margin:0, letterSpacing:"0.01em"}}>{p.experience.length} roles</h2>
                <button className="btn btn-secondary btn-sm" onClick={() => dispatch({type:"ADD_EXPERIENCE"})}><Icon name="plus" size={12}/> Add role</button>
              </div>
              {p.experience.map(e => (
                <div className="card" key={e.id}>
                  <div className="field-grid">
                    <div>
                      <label className="label">Role</label>
                      <input className="input" value={e.role} onChange={ev => dispatch({type:"UPDATE_EXPERIENCE", id: e.id, field:"role", value: ev.target.value})}/>
                    </div>
                    <div>
                      <label className="label">Organisation</label>
                      <input className="input" value={e.org} onChange={ev => dispatch({type:"UPDATE_EXPERIENCE", id: e.id, field:"org", value: ev.target.value})}/>
                    </div>
                    <div>
                      <label className="label">From</label>
                      <input className="input" value={e.from} onChange={ev => dispatch({type:"UPDATE_EXPERIENCE", id: e.id, field:"from", value: ev.target.value})}/>
                    </div>
                    <div>
                      <label className="label">To</label>
                      <input className="input" value={e.to} onChange={ev => dispatch({type:"UPDATE_EXPERIENCE", id: e.id, field:"to", value: ev.target.value})}/>
                    </div>
                  </div>
                  <div style={{marginTop: 12}}>
                    <label className="label">Summary</label>
                    <textarea className="textarea" rows={2} value={e.summary || ""} onChange={ev => dispatch({type:"UPDATE_EXPERIENCE", id: e.id, field:"summary", value: ev.target.value})}/>
                  </div>
                  <div style={{marginTop: 12}}>
                    <label className="label">Bullets · {e.bullets.length}</label>
                    {e.bullets.map((b, i) => (
                      <div key={i} className="row" style={{gap: 8, marginBottom: 6, alignItems:"flex-start"}}>
                        <span style={{fontFamily:"var(--font-mono)", fontSize:12, color:"var(--ink-3)", paddingTop: 8}}>{i + 1}</span>
                        <textarea className="textarea" rows={2} value={b} onChange={ev => dispatch({type:"UPDATE_BULLET", id: e.id, i, value: ev.target.value})}/>
                        <div style={{display:"flex", flexDirection:"column", gap: 2, paddingTop: 2}}>
                          <IconBtn name="arrowUp"   label="Move up"   subtle size={11} disabled={i === 0}                       onClick={() => dispatch({type:"MOVE_BULLET", id: e.id, fromIdx: i, toIdx: i - 1})}/>
                          <IconBtn name="arrowDown" label="Move down" subtle size={11} disabled={i === e.bullets.length - 1}    onClick={() => dispatch({type:"MOVE_BULLET", id: e.id, fromIdx: i, toIdx: i + 1})}/>
                          <IconBtn name="trash"     label="Remove"    subtle size={11}                                          onClick={() => dispatch({type:"REMOVE_BULLET", id: e.id, i})}/>
                        </div>
                      </div>
                    ))}
                    <button className="btn btn-ghost btn-sm" onClick={() => dispatch({type:"ADD_BULLET", id: e.id})}>
                      <Icon name="plus" size={12}/> Add bullet
                    </button>
                  </div>
                  {(() => {
                    const meta = corpusIndex?.experiences?.[e.id];
                    if (!meta) return null;
                    const fileCount = meta.fileIndex?.length || 0;
                    const topicCount = meta.topics?.length || 0;
                    const topicPreview = (meta.topics || []).slice(0, 5);
                    const overflow = Math.max(0, topicCount - topicPreview.length);
                    return (
                      <div className="row between" style={{marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--hairline)", flexWrap:"wrap", gap: 8}}>
                        <div className="row" style={{flexWrap:"wrap", gap: 6, alignItems:"center"}}>
                          <span className="docchip" style={{background:"var(--accent-soft)", color:"var(--accent-deep)"}}>
                            <Icon name="folder" size={11}/> Context bank · {fileCount} files
                          </span>
                          {topicPreview.map(t => <span key={t} className="tag" style={{fontSize:10, padding:"1px 6px"}}>{t}</span>)}
                          {overflow > 0 && <span className="foot-meta" title={meta.topics.slice(5).join(", ")}>+{overflow} more</span>}
                        </div>
                        <button className="btn btn-secondary btn-sm" onClick={()=>openCorpus(e.id)}>
                          <Icon name="edit" size={12}/> Open context bank
                        </button>
                      </div>
                    );
                  })()}
                  <div className="row" style={{justifyContent:"flex-end", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--hairline)"}}>
                    <button className="btn btn-danger btn-sm" onClick={() => dispatch({type:"REMOVE_EXPERIENCE", id: e.id})}>Remove role</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === "education" && (
            <div className="stack" style={{gap: 14}}>
              {p.education.map(e => (
                <div className="card" key={e.id}>
                  <div className="field-grid">
                    <div>
                      <label className="label">School</label>
                      <input className="input" value={e.school} onChange={ev => dispatch({type:"UPDATE_EDU", id: e.id, field:"school", value: ev.target.value})}/>
                    </div>
                    <div>
                      <label className="label">Degree</label>
                      <input className="input" value={e.degree} onChange={ev => dispatch({type:"UPDATE_EDU", id: e.id, field:"degree", value: ev.target.value})}/>
                    </div>
                    <div>
                      <label className="label">From</label>
                      <input className="input" value={e.from} onChange={ev => dispatch({type:"UPDATE_EDU", id: e.id, field:"from", value: ev.target.value})}/>
                    </div>
                    <div>
                      <label className="label">To</label>
                      <input className="input" value={e.to} onChange={ev => dispatch({type:"UPDATE_EDU", id: e.id, field:"to", value: ev.target.value})}/>
                    </div>
                  </div>
                  {e.notes !== undefined && (
                    <div style={{marginTop: 12}}>
                      <label className="label">Notes</label>
                      <input className="input" value={e.notes || ""} onChange={ev => dispatch({type:"UPDATE_EDU", id: e.id, field:"notes", value: ev.target.value})}/>
                    </div>
                  )}
                </div>
              ))}
              <button className="btn btn-secondary btn-sm" style={{alignSelf:"flex-start"}} onClick={() => dispatch({type:"ADD_EDU"})}><Icon name="plus" size={12}/> Add education</button>
            </div>
          )}

          {section === "skills" && (
            <div className="stack" style={{gap: 14}}>
              {Object.keys(p.skills).map(group => (
                <div className="card" key={group}>
                  <div className="row between" style={{marginBottom: 10}}>
                    <h4 style={{margin: 0}}>{group}</h4>
                    <span className="foot-meta">{p.skills[group].length} items</span>
                  </div>
                  <div className="tag-row">
                    {p.skills[group].map((s, i) => (
                      <span key={i} className="tag" style={{display:"inline-flex", alignItems:"center", gap:6}}>
                        {s}
                        <button onClick={() => dispatch({type:"REMOVE_SKILL", group, i})} style={{border:"none", background:"none", color:"var(--ink-3)", cursor:"pointer", padding: 0, marginLeft: 2}}>
                          <Icon name="x" size={9} stroke={2.4}/>
                        </button>
                      </span>
                    ))}
                    <button className="btn btn-ghost btn-sm" style={{padding: "2px 8px", fontSize: 11}} onClick={() => {
                      const v = prompt(`Add to ${group}:`);
                      if (v) dispatch({type:"ADD_SKILL", group, value: v});
                    }}>
                      <Icon name="plus" size={10}/> Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === "projects" && (
            <div className="stack" style={{gap: 14}}>
              <div className="row between">
                <h2 style={{fontSize:16, fontWeight:500, color:"var(--ink-2)", margin:0, letterSpacing:"0.01em"}}>{p.projects.length} {p.projects.length === 1 ? "project" : "projects"}</h2>
                <button className="btn btn-secondary btn-sm" onClick={() => dispatch({type:"ADD_PROJECT"})}><Icon name="plus" size={12}/> Add project</button>
              </div>
              {p.projects.map(pr => (
                <div className="card" key={pr.id}>
                  <div className="field-grid">
                    <div>
                      <label className="label">Name</label>
                      <input className="input" value={pr.name} onChange={ev => dispatch({type:"UPDATE_PROJECT", id: pr.id, field:"name", value: ev.target.value})}/>
                    </div>
                    <div>
                      <label className="label">URL</label>
                      <input className="input" value={pr.url || ""} onChange={ev => dispatch({type:"UPDATE_PROJECT", id: pr.id, field:"url", value: ev.target.value})}/>
                    </div>
                  </div>
                  <div style={{marginTop: 12}}>
                    <label className="label">Summary</label>
                    <textarea className="textarea" rows={2} value={pr.summary} onChange={ev => dispatch({type:"UPDATE_PROJECT", id: pr.id, field:"summary", value: ev.target.value})}/>
                  </div>
                  <div className="row" style={{justifyContent:"flex-end", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--hairline)"}}>
                    <button className="btn btn-danger btn-sm" onClick={() => { if (confirm(`Remove project "${pr.name}"?`)) dispatch({type:"REMOVE_PROJECT", id: pr.id}); }}>Remove project</button>
                  </div>
                </div>
              ))}
              {p.projects.length === 0 && (
                <div className="card" style={{textAlign:"center", color:"var(--ink-3)", padding: 32}}>
                  No projects yet. Click <b>Add project</b> to add one.
                </div>
              )}
            </div>
          )}

          {section === "traits" && (() => {
            const traits = p.traits || [];
            return (
              <div className="stack" style={{gap: 14}}>
                <div className="row between">
                  <h2 style={{fontSize:16, fontWeight:500, color:"var(--ink-2)", margin:0, letterSpacing:"0.01em"}}>{traits.length} {traits.length === 1 ? "trait" : "traits"}</h2>
                  <button className="btn btn-secondary btn-sm" onClick={() => dispatch({type:"ADD_TRAIT"})}><Icon name="plus" size={12}/> Add trait</button>
                </div>
                <p className="helper" style={{margin: 0}}>
                  Who you are at work: your traits, values and ways of working, each backed by a real moment from a past role.
                  This is the same for every application. Each cover letter picks the 2–3 traits the job asks for and argues your fit from them; your achievements stay in the CV.
                </p>
                {traits.map(t => (
                  <div className="card" key={t.id}>
                    <div>
                      <label className="label">Trait or value</label>
                      <input className="input" value={t.name} placeholder="e.g. Evidence over opinion"
                        onChange={ev => dispatch({type:"UPDATE_TRAIT", id: t.id, field:"name", value: ev.target.value})}/>
                    </div>
                    <div style={{marginTop: 12}}>
                      <label className="label">What it means for me</label>
                      <textarea className="textarea" rows={2} value={t.meaning || ""} placeholder="One or two sentences, in your own words."
                        onChange={ev => dispatch({type:"UPDATE_TRAIT", id: t.id, field:"meaning", value: ev.target.value})}/>
                    </div>
                    <div style={{marginTop: 12}}>
                      <label className="label">Evidence — where it showed up</label>
                      <div className="stack" style={{gap: 10}}>
                        {(t.evidence || []).map((e, i) => (
                          <div key={i} className="row" style={{gap: 8, alignItems: "flex-start"}}>
                            <input className="input" style={{width: 150, flex: "none"}} value={e.where || ""} placeholder="Company"
                              onChange={ev => dispatch({type:"UPDATE_TRAIT_EVIDENCE", id: t.id, i, field:"where", value: ev.target.value})}/>
                            <textarea className="textarea" rows={2} style={{flex: 1}} value={e.story || ""} placeholder="What happened, and what you did."
                              onChange={ev => dispatch({type:"UPDATE_TRAIT_EVIDENCE", id: t.id, i, field:"story", value: ev.target.value})}/>
                            <button className="btn btn-ghost btn-sm" aria-label="Remove evidence" title="Remove evidence"
                              onClick={() => dispatch({type:"REMOVE_TRAIT_EVIDENCE", id: t.id, i})}>
                              <Icon name="x" size={12}/>
                            </button>
                          </div>
                        ))}
                      </div>
                      <button className="btn btn-ghost btn-sm" style={{marginTop: 8, marginLeft: -8}} onClick={() => dispatch({type:"ADD_TRAIT_EVIDENCE", id: t.id})}>
                        <Icon name="plus" size={10}/> Add evidence
                      </button>
                    </div>
                    <div className="row" style={{justifyContent:"flex-end", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--hairline)"}}>
                      <button className="btn btn-danger btn-sm" onClick={() => { if (confirm(`Remove trait "${t.name || "untitled"}"?`)) dispatch({type:"REMOVE_TRAIT", id: t.id}); }}>Remove trait</button>
                    </div>
                  </div>
                ))}
                {traits.length === 0 && (
                  <div className="card" style={{textAlign:"center", color:"var(--ink-3)", padding: 32}}>
                    No traits yet. Click <b>Add trait</b> to add one.
                  </div>
                )}
              </div>
            );
          })()}

          {section === "playbook" && <PlaybookSection addToast={addToast}/>}

          {section === "notes" && (
            <div className="card">
              <h4>Free-form context</h4>
              <p className="helper" style={{marginTop: -4, marginBottom: 12}}>
                Anything that's hard to capture as a bullet — your priorities, what you'll say no to, what kind of room you're at your best in. Tailor leans on this.
              </p>
              <textarea className="textarea" rows={14} value={p.notes} onChange={e => dispatch({type:"UPDATE_NOTES", value: e.target.value})}/>
              <div className="row between" style={{marginTop: 8}}>
                <span className="foot-meta">{(p.notes || "").length} chars · {p.notes.split(/\s+/).filter(Boolean).length} words</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {corpusOpen && (
        <CorpusSlideOver
          slug={corpusOpen}
          meta={corpusOpen === "_pre" ? null : corpusIndex?.experiences?.[corpusOpen]}
          activeFile={corpusActiveFile}
          content={corpusContent}
          savedState={corpusSavedState}
          onSelectFile={(f) => openCorpus(corpusOpen, f)}
          onChange={onCorpusEdit}
          onClose={() => { setCorpusOpen(null); setCorpusActiveFile(null); setCorpusContent(""); }}
        />
      )}
    </main>
  );
};

// ---- Corpus slide-over ----
const CorpusSlideOver = ({slug, meta, activeFile, content, savedState, onSelectFile, onChange, onClose}) => {
  const isPre = slug === "_pre";
  const files = isPre ? [{name: "pre_inc42.md"}] : (meta?.fileIndex || []);
  const title = isPre ? "Career narrative" : (meta?.company || slug);
  const subtitle = isPre ? "pre_inc42.md" : `${meta?.role || ""} · ${meta?.duration || ""}`;
  const topics = isPre ? [] : (meta?.topics || []);

  // Esc to close
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fsPath = isPre
    ? `data/experience/pre_inc42.md`
    : `data/experience/${slug}/${activeFile}`;

  return (
    <>
      <div onClick={onClose} style={{position:"fixed", inset:0, background:"rgba(20,18,15,0.32)", zIndex: 100}}/>
      <aside style={{
        position:"fixed", top:0, right:0, bottom:0, width: "min(720px, 90vw)",
        background:"var(--surface)", borderLeft:"1px solid var(--hairline-strong)",
        display:"flex", flexDirection:"column", zIndex: 101,
        boxShadow:"-8px 0 24px rgba(0,0,0,0.08)",
      }}>
        <header style={{padding: "14px 20px", borderBottom: "1px solid var(--hairline)"}}>
          <div className="row between" style={{alignItems:"center"}}>
            <div>
              <div style={{fontSize: 11, color:"var(--ink-3)", textTransform:"uppercase", letterSpacing:"0.06em", marginBottom: 2}}>Context bank</div>
              <h3 style={{margin: 0, fontSize: 18}}>{title}</h3>
              <div style={{fontSize: 12, color:"var(--ink-3)", marginTop: 2}}>{subtitle}</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={12}/> Close</button>
          </div>
          {topics.length > 0 && (
            <div className="tag-row" style={{marginTop: 10}}>
              {topics.map(t => <span key={t} className="tag" style={{fontSize: 10}}>{t}</span>)}
            </div>
          )}
        </header>

        {!isPre && (
          <nav style={{padding: "8px 20px 0", borderBottom: "1px solid var(--hairline)", display:"flex", gap: 4, flexWrap: "wrap", overflowX: "auto"}}>
            {files.map(f => (
              <button
                key={f.name}
                className={`btn btn-ghost btn-sm ${activeFile === f.name ? "active" : ""}`}
                onClick={() => onSelectFile(f.name)}
                style={{padding: "6px 10px", borderRadius: 6, borderBottom: activeFile === f.name ? "2px solid var(--accent)" : "2px solid transparent", marginBottom: -1}}
              >
                {f.name.replace(/\.md$/, "")}
              </button>
            ))}
          </nav>
        )}

        <div style={{flex: 1, padding: "16px 20px", overflowY: "auto", display: "flex", flexDirection: "column", gap: 8}}>
          <div className="row between" style={{alignItems:"center"}}>
            <span className="mono" style={{fontSize: 11, color:"var(--ink-3)"}}>{fsPath}</span>
            <span className="foot-meta" style={{
              color: savedState === "error" ? "var(--danger-deep)" :
                     savedState === "saving" ? "var(--ink-3)" :
                     savedState === "saved" ? "var(--success-deep)" : "var(--ink-3)",
            }}>
              {savedState === "saving" ? "saving…" :
               savedState === "saved"  ? "saved ✓" :
               savedState === "error"  ? "save failed" : "clean"}
            </span>
          </div>
          <textarea
            value={content}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            style={{
              flex: 1, minHeight: 360, resize: "vertical",
              fontFamily: "var(--font-mono)", fontSize: 13, lineHeight: "20px",
              padding: 14, color: "var(--ink)", background: "var(--surface-2)",
              border: "1px solid var(--hairline)", borderRadius: 8,
              whiteSpace: "pre", overflowWrap: "normal",
            }}
          />
          <div className="foot-meta">{content.length.toLocaleString()} chars · {content.split(/\s+/).filter(Boolean).length} words</div>
        </div>
      </aside>
    </>
  );
};

// ====== LOGS PAGE ======

const LOG_KIND = {
  edit:     {icon: "edit", label: "Edit"},
  snapshot: {icon: "files", label: "Snapshot"},
  generate: {icon: "sparkle", label: "Generate"},
  create:   {icon: "plus", label: "Create"},
  scrape:   {icon: "link", label: "Scrape"},
  submit:   {icon: "send", label: "Submit"},
  export:   {icon: "download", label: "Export"},
  profile:  {icon: "user", label: "Profile"},
  candidate: {icon: "list", label: "Candidate"},
  fit:      {icon: "check", label: "Fit score"},
  error:    {icon: "x", label: "Error"},
};

const LogsPage = ({state, dispatch, navigate, addToast, params}) => {
  const [filterApp, setFilterApp] = useStateP(params.app || "all");

  // If the filter points at a deleted application (e.g. arrived here via a
  // pre-delete `View change log for this application →` link), fall back to
  // "all" so the user doesn't see an empty page.
  React.useEffect(() => {
    if (filterApp !== "all" && !state.applications.some(a => a.id === filterApp)) {
      setFilterApp("all");
    }
  }, [filterApp, state.applications]);
  const [filterKind, setFilterKind] = useStateP("all");

  // On mount, refetch state so we have the server's canonical logs (with
  // inverse fields) — client logs in this session are transient.
  React.useEffect(() => {
    let cancelled = false;
    loadState().then(s => { if (!cancelled && s) dispatch({type: "HYDRATE", state: s}); }).catch(()=>{});
    return () => { cancelled = true; };
  }, []);

  const filtered = state.logs.filter(l => {
    if (filterApp !== "all" && l.appId !== filterApp) return false;
    if (filterKind !== "all" && l.kind !== filterKind) return false;
    return true;
  }).sort((a, b) => new Date(b.at) - new Date(a.at));

  // Group by day
  const grouped = useMemoP(() => {
    const g = [];
    let curDay = null, bucket = null;
    filtered.forEach(l => {
      const d = fmtDay(l.at);
      if (d !== curDay) { curDay = d; bucket = {day: d, items: []}; g.push(bucket); }
      bucket.items.push(l);
    });
    return g;
  }, [filtered]);

  const restore = async (log) => {
    if (!log.restorable) return;
    try {
      await apiFetch(`/logs/${log.id}/revert`, {method: "POST", body: {}});
      addToast(`Reverted: ${log.title}`);
      // Re-hydrate to pick up the new state and the paired revert log entry.
      const fresh = await loadState();
      if (fresh) dispatch({type: "HYDRATE", state: fresh});
    } catch (e) {
      addToast(`Revert failed: ${e.message || e}`);
    }
  };

  const apps = state.applications;

  return (
    <main className="main wide">
      <div className="row between" style={{marginBottom: 4}}>
        <div>
          <h1 className="page-h1">Change log</h1>
          <p className="page-sub" style={{marginBottom: 0}}>Every edit, snapshot, scrape and submit. Restore any reversible change.</p>
        </div>
        <div className="row" style={{gap: 8}}>
          <span className="docchip"><Icon name="lock" size={11}/> {state.logs.length} entries · stored locally</span>
        </div>
      </div>

      <div style={{height: 24}}/>

      <div className="row" style={{gap: 12, marginBottom: 16}}>
        <div>
          <span className="foot-meta" style={{marginRight: 8}}>Application</span>
          <select className="select" style={{width: "auto", display:"inline-block"}} value={filterApp} onChange={e=>setFilterApp(e.target.value)}>
            <option value="all">All applications</option>
            {apps.map(a => <option key={a.id} value={a.id}>{a.role} · {a.company}</option>)}
          </select>
        </div>
        <div>
          <span className="foot-meta" style={{marginRight: 8}}>Kind</span>
          <select className="select" style={{width: "auto", display:"inline-block"}} value={filterKind} onChange={e=>setFilterKind(e.target.value)}>
            <option value="all">All</option>
            {Object.keys(LOG_KIND).map(k => <option key={k} value={k}>{LOG_KIND[k].label}</option>)}
          </select>
        </div>
      </div>

      <div className="logs-list">
        {grouped.length === 0 && (
          <div className="empty">
            <div className="ico"><Icon name="history" size={20}/></div>
            <p>No entries match the current filters.</p>
          </div>
        )}
        {grouped.map(g => (
          <React.Fragment key={g.day}>
            <div className="log-day">{g.day}</div>
            {g.items.map(l => {
              const k = LOG_KIND[l.kind] || {icon: "file", label: l.kind};
              const app = apps.find(a => a.id === l.appId);
              const cand = !app && l.candidateId ? (state.candidates || []).find(c => c.id === l.candidateId) : null;
              return (
                <div className="log-row" key={l.id}>
                  <div className="lic"><Icon name={k.icon} size={14}/></div>
                  <div className="lwhen">{fmtTime(l.at)}<br/><span style={{color:"var(--ink-4)"}}>{k.label}</span></div>
                  <div className="ltext">
                    <b>{l.title}</b>
                    {l.detail && <div style={{color: "var(--ink-3)", marginTop: 2, fontSize: 12, lineHeight: "18px"}}>{l.detail}</div>}
                  </div>
                  <div className="lmeta">
                    {app ? <a className="tlink" href="#" onClick={(e)=>{e.preventDefault(); navigate(`/app/${app.id}`);}} style={{borderBottom:"none", color:"var(--ink-2)"}}>{app.company}</a>
                      : cand ? <a className="tlink" href="#" onClick={(e)=>{e.preventDefault(); navigate(`/candidates/${cand.id}`);}} style={{borderBottom:"none", color:"var(--ink-2)"}}>{cand.company}</a>
                      : "—"}
                    {l.from && l.to && <div className="foot-meta">{l.from} → {l.to}</div>}
                  </div>
                  <div className="lact">
                    {l.docId && <button className="btn btn-ghost btn-sm" onClick={()=>navigate(`/app/${l.appId}`)}><Icon name="eye" size={11}/> Open</button>}
                    {l.restorable && <button className="btn btn-secondary btn-sm" onClick={()=>restore(l)}><Icon name="rotateLeft" size={11}/> Revert</button>}
                  </div>
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </main>
  );
};

// ====== EXPORT (PDF preview) PAGE ======
const ExportPage = ({state, dispatch, navigate, addToast, params}) => {
  const app = state.applications.find(a => a.id === params.id);
  if (!app) return <main className="main"><p>Application not found.</p></main>;

  const cvDoc = state.documents[app.cv?.docId];
  const clDoc = state.documents[app.coverLetter?.docId];
  const [target, setTarget] = useStateP("both"); // both | cv | cl

  const handleExport = () => {
    const what = target === "both" ? "CV + cover letter" : target === "cv" ? "CV" : "cover letter";
    addToast(`Saved ${what} as PDF — stored locally.`);
    dispatch({type: "ADD_LOG", log: {
      id: "log-" + Date.now(),
      at: new Date().toISOString(),
      kind: "export",
      appId: app.id,
      title: `Exported PDF (${what})`,
      detail: `${app.company.toLowerCase().replace(/\s+/g, "-")}-${target}-v${cvDoc?.versions?.length || 1}.pdf · stored locally.`,
      restorable: false,
    }});
  };

  return (
    <main className="main wide">
      <div className="row between" style={{marginBottom: 4}}>
        <div>
          <button className="btn btn-ghost btn-sm" onClick={()=>navigate(`/app/${app.id}`)} style={{marginLeft: -8, marginBottom: 8}}>
            <Icon name="arrowRight" size={12} style={{transform:"rotate(180deg)"}}/> Back to draft
          </button>
          <h1 className="page-h1 serif" style={{fontSize: 32, lineHeight: "38px"}}>Export — {app.company}</h1>
          <p className="page-sub" style={{marginBottom: 0}}>Generates PDF files and stores them next to the source documents in your local folder.</p>
        </div>
        <div className="row" style={{gap: 8}}>
          <button className="btn btn-secondary" onClick={()=>navigate(`/app/${app.id}`)}>Edit further</button>
          <button className="btn btn-primary" onClick={handleExport}><Icon name="download" size={12}/> Save PDFs</button>
        </div>
      </div>

      <div style={{height: 20}}/>

      <div className="pdf-shell">
        <div className="page-stack">
          {(target === "both" || target === "cl") && clDoc && (
            <div className="pdf-page">
              <div style={{fontFamily:"var(--font-serif)", fontSize: 22, lineHeight: "26px", color: "#1A1714", marginBottom: 4}}>{state.profile.personal.fullName}</div>
              <div style={{fontFamily:"var(--font-mono)", fontSize: 9, color: "#7A746C", marginBottom: 24}}>
                {state.profile.personal.email} · {state.profile.personal.phone} · {state.profile.personal.location}
              </div>
              <div style={{fontSize: 10, color:"#7A746C", marginBottom: 18, fontFamily:"var(--font-mono)"}}>
                {new Date().toLocaleDateString(undefined, {year:"numeric", month:"long", day:"numeric"})} · {clDoc.addressee}
              </div>
              {clDoc.body && clDoc.body.split("\n\n").map((p, i) => (
                <p key={i} style={{margin: i === 0 ? 0 : "8px 0 0", fontSize: 10.5, lineHeight: "16px"}}>{plainText(p)}</p>
              ))}
              <div className="pno">{app.company.toLowerCase().replace(/\s+/g,"-")}-cover-letter.pdf · 1/1</div>
            </div>
          )}
          {(target === "both" || target === "cv") && cvDoc && (
            <div className="pdf-page">
              <div style={{borderBottom:"1px solid #E6E0D5", paddingBottom: 10, marginBottom: 14}}>
                <div style={{fontFamily:"var(--font-serif)", fontSize: 24, lineHeight: "28px", color: "#1A1714"}}>{state.profile.personal.fullName}</div>
                <div style={{fontFamily:"var(--font-mono)", fontSize: 9, color: "#7A746C", marginTop: 2}}>
                  {state.profile.personal.headline} · {state.profile.personal.email} · {state.profile.personal.phone}
                </div>
              </div>
              {cvDoc.sections && cvDoc.sections.length > 0 ? cvDoc.sections.map(sec => (
                <div key={sec.id} style={{marginBottom: 14}}>
                  <div style={{fontSize: 9, textTransform:"uppercase", letterSpacing:"0.08em", color:"#7A746C", paddingBottom: 4, borderBottom:"1px solid #E6E0D5", marginBottom: 8}}>{sec.name}</div>
                  {sec.entries.map((e, i) => {
                    if (e.kvs) {
                      return (
                        <div key={i} style={{display:"grid", gridTemplateColumns: "100px 1fr", gap: "4px 12px", fontSize: 10}}>
                          {e.kvs.map(([k, v], j) => (
                            <React.Fragment key={j}>
                              <div style={{color:"#7A746C", fontFamily:"var(--font-mono)", fontSize: 9}}>{k}</div>
                              <div>{plainText(v)}</div>
                            </React.Fragment>
                          ))}
                        </div>
                      );
                    }
                    return (
                      <div key={i} style={{marginBottom: 10}}>
                        <div style={{display:"flex", justifyContent:"space-between"}}>
                          <div style={{fontSize: 11, fontWeight: 500}}>{plainText(e.role)}</div>
                          <div style={{fontFamily:"var(--font-mono)", fontSize: 9, color:"#7A746C"}}>{e.when}</div>
                        </div>
                        <div style={{fontSize: 10, color:"#4A453E", marginTop: 1}}>{e.org}</div>
                        <ul style={{margin:"4px 0 0 0", paddingLeft: 12, fontSize: 10, lineHeight: "14px"}}>
                          {e.bullets.map((b, j) => <li key={j}>{plainText(b)}</li>)}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )) : (
                <div style={{fontSize: 10, color:"#7A746C"}}>(CV body would render here)</div>
              )}
              <div className="pno">{app.company.toLowerCase().replace(/\s+/g,"-")}-cv.pdf · 1/2</div>
            </div>
          )}
        </div>

        <aside>
          <div className="card aside-card">
            <h4>What to export</h4>
            <div className="stack" style={{gap: 8}}>
              {[
                {k:"both", label:"Both documents", sub:"CV + cover letter"},
                {k:"cv", label:"CV only", sub:cvDoc ? `${cvDoc.versions?.[0]?.word || "—"} words · ${cvDoc.versions?.[0]?.label || "v1"}` : "—"},
                {k:"cl", label:"Cover letter only", sub:clDoc ? `${clDoc.versions?.[0]?.word || "—"} words · ${clDoc.versions?.[0]?.label || "v1"}` : "—"},
              ].map(o => (
                <label key={o.k} style={{display:"flex", gap: 10, padding: 10, borderRadius: 6, background: target === o.k ? "var(--accent-soft)" : "var(--paper-2)", cursor:"pointer"}}>
                  <input type="radio" name="target" checked={target === o.k} onChange={()=>setTarget(o.k)} style={{accentColor:"var(--accent)"}}/>
                  <div>
                    <div style={{fontSize: 13, fontWeight: 500, color: target === o.k ? "var(--accent-deep)" : "var(--ink)"}}>{o.label}</div>
                    <div style={{fontSize: 11, color:"var(--ink-3)", marginTop: 2}}>{o.sub}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="card aside-card">
            <h4>File names</h4>
            <ul className="aside-list" style={{padding: 0, listStyle:"none", margin: 0, fontSize: 12}}>
              {(target === "both" || target === "cv") && <li className="row"><Icon name="file" size={13}/><span className="mono">{app.company.toLowerCase().replace(/\s+/g,"-")}-cv.pdf</span></li>}
              {(target === "both" || target === "cl") && <li className="row"><Icon name="file" size={13}/><span className="mono">{app.company.toLowerCase().replace(/\s+/g,"-")}-cover-letter.pdf</span></li>}
            </ul>
            <p className="helper" style={{marginTop: 10}}>Saved to <span className="mono">~/customprofile/{app.company.toLowerCase().replace(/\s+/g,"-")}/</span></p>
          </div>

          <div className="card aside-card">
            <h4>Page setup</h4>
            <dl className="kvs" style={{gap: "6px 12px"}}>
              <dt>Page</dt><dd>A4</dd>
              <dt>Margins</dt><dd>0.75 in</dd>
              <dt>Body type</dt><dd>Geist 10.5/15</dd>
              <dt>Headings</dt><dd>Instrument Serif</dd>
            </dl>
          </div>
        </aside>
      </div>
    </main>
  );
};

Object.assign(window, {ProfilePage, LogsPage, ExportPage});
