// Main app — reducer, hash router, shell (sidebar + topbar), tweaks panel.
const { useState: useStateA, useEffect: useEffectA, useReducer, useMemo: useMemoA, useCallback } = React;

// ====== Reducer =====================================================
function reducer(state, action) {
  // Helper to attach a log entry
  const log = (entry) => ({...state, logs: [{...entry, id: entry.id || ("log-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5))}, ...state.logs]});
  // Helper to bump app updatedAt
  const touch = (s, appId) => ({
    ...s,
    applications: s.applications.map(a => a.id === appId ? {...a, updatedAt: new Date().toISOString()} : a),
  });

  switch (action.type) {
    case "SET_CANDIDATES": return {...state, candidates: action.candidates};
    case "REMOVE_CANDIDATE": return {...state, candidates: (state.candidates || []).filter(c => c.id !== action.id)};

    case "MOVE_STAGE": {
      const app = state.applications.find(a => a.id === action.id);
      if (!app) return state;
      const next = {
        ...state,
        applications: state.applications.map(a =>
          a.id === action.id ? {
            ...a,
            stage: action.stage,
            updatedAt: new Date().toISOString(),
            submittedAt: action.submittedAt || (action.stage === "submitted" && !a.submittedAt ? new Date().toISOString() : a.submittedAt),
          } : a
        ),
      };
      return {
        ...next,
        logs: [{
          id: "log-" + Date.now(),
          at: new Date().toISOString(),
          kind: action.stage === "submitted" ? "submit" : "edit",
          appId: action.id,
          title: `Moved ${app.company} → ${action.stage[0].toUpperCase()+action.stage.slice(1)}`,
          detail: `${app.role} · ${app.stage} → ${action.stage}.`,
          // The server writes the real (revertable) entry; this local copy
          // has a different id, so no Revert button until the next refresh.
          restorable: false,
        }, ...state.logs],
      };
    }

    case "ADD_APP": {
      const next = {
        ...state,
        applications: [action.app, ...state.applications],
        documents: {
          ...state.documents,
          [action.cvId]: action.cv,
          [action.clId]: action.cl,
        },
      };
      return {
        ...next,
        logs: [
          {id: "log-" + Date.now() + "a", at: new Date().toISOString(), kind: "create", appId: action.app.id, title: `Created application — ${action.app.company}`, detail: `${action.app.role} · ${action.app.location}`, restorable: false},
          {id: "log-" + Date.now() + "b", at: new Date().toISOString(), kind: "scrape", appId: action.app.id, title: `Scraped posting`, detail: `Extracted ${action.app.requirements?.length || 0} requirements.`, restorable: false},
          {id: "log-" + Date.now() + "c", at: new Date().toISOString(), kind: "generate", appId: action.app.id, docId: action.clId, title: `Drafted cover letter`, detail: `Generated v1 — ${action.cl.versions?.[0]?.word || "—"} words.`, restorable: true},
          {id: "log-" + Date.now() + "d", at: new Date().toISOString(), kind: "generate", appId: action.app.id, docId: action.cvId, title: `Tailored CV`, detail: `Generated v1.`, restorable: true},
          ...state.logs,
        ],
      };
    }

    // ---- Background generation (progress tray) ----
    // A placeholder app (genStatus.state queued|running) is inserted the moment
    // generation is kicked off, and updated by the global poller in App. The
    // board hides these (isActiveGen) and the tray shows them. Server is the
    // source of truth; these actions just keep the in-memory mirror fresh.
    case "START_GEN": {
      if (!action.app) return state;
      const others = state.applications.filter(a => a.id !== action.app.id);
      return {...state, applications: [action.app, ...others]};
    }

    case "GEN_PROGRESS": {
      // action.generations: [{appId, state, stage, progress, error, ...}]
      const byId = {};
      for (const g of action.generations || []) byId[g.appId] = g;
      let changed = false;
      const applications = state.applications.map(a => {
        const g = byId[a.id];
        if (!g) return a;
        const prev = a.genStatus || {};
        if (prev.state === g.state && prev.stage === g.stage && prev.progress === g.progress && prev.error === g.error) return a;
        changed = true;
        return {...a, genStatus: {...prev, state: g.state, stage: g.stage, progress: g.progress, error: g.error}};
      });
      return changed ? {...state, applications} : state;
    }

    case "GEN_DONE": {
      // The run finished; swap the placeholder for the real app + insert its
      // docs. No log entries here — the server already appended them; they
      // surface on the next full hydrate.
      if (!action.app) return state;
      const others = state.applications.filter(a => a.id !== action.app.id);
      const documents = {...state.documents};
      if (action.cv) documents[action.cv.id] = action.cv;
      if (action.cl) documents[action.cl.id] = action.cl;
      return {...state, applications: [action.app, ...others], documents};
    }

    case "DISMISS_GEN": {
      const a = state.applications.find(x => x.id === action.id);
      const documents = {...state.documents};
      if (a) {
        if (a.cv?.docId) delete documents[a.cv.docId];
        if (a.coverLetter?.docId) delete documents[a.coverLetter.docId];
      }
      return {...state, applications: state.applications.filter(x => x.id !== action.id), documents};
    }

    case "UPDATE_DOC_BODY": {
      const doc = state.documents[action.docId];
      if (!doc) return state;
      const merged = {...doc, body: action.body, approvedAt: null, approvedVersionId: null};
      return {...state, documents: {...state.documents, [action.docId]: merged}};
    }

    case "UPDATE_DOC_SECTIONS": {
      const doc = state.documents[action.docId];
      if (!doc) return state;
      const merged = {...doc, sections: action.sections, approvedAt: null, approvedVersionId: null};
      return {...state, documents: {...state.documents, [action.docId]: merged}};
    }

    case "UPDATE_DOC_META": {
      const doc = state.documents[action.docId];
      if (!doc) return state;
      const merged = {...doc, ...(action.patch || {}), approvedAt: null, approvedVersionId: null};
      return {...state, documents: {...state.documents, [action.docId]: merged}};
    }

    case "DELETE_APP": {
      const a = state.applications.find(x => x.id === action.id);
      if (!a) return state;
      const cvId = a.cv?.docId, clId = a.coverLetter?.docId;
      const documents = {...state.documents};
      if (cvId) delete documents[cvId];
      if (clId) delete documents[clId];
      return {
        ...state,
        applications: state.applications.filter(x => x.id !== action.id),
        documents,
        logs: [{id: "log-" + Date.now(), at: new Date().toISOString(), kind: "edit", appId: action.id, title: `Deleted application — ${a.company}`, detail: `${a.role}`, restorable: false}, ...state.logs],
      };
    }

    case "UPDATE_REQUIREMENTS": {
      return {
        ...state,
        applications: state.applications.map(a => a.id === action.appId ? {...a, requirements: action.requirements, updatedAt: new Date().toISOString()} : a),
      };
    }

    case "UPDATE_APP_COMPANY": {
      // Merge structured company fields onto the application. The persistence
      // half lives in dispatchAndPersist (debounced PATCH).
      return {
        ...state,
        applications: state.applications.map(a =>
          a.id === action.appId ? {...a, ...(action.patch || {}), updatedAt: new Date().toISOString()} : a
        ),
      };
    }

    case "UPDATE_APP_RECRUITER": {
      // Same mechanism as UPDATE_APP_COMPANY — the caller always sends the
      // full merged recruiter object (never a partial field), so a shallow
      // merge here and a shallow PATCH on the server both stay correct.
      return {
        ...state,
        applications: state.applications.map(a =>
          a.id === action.appId ? {...a, ...(action.patch || {}), updatedAt: new Date().toISOString()} : a
        ),
      };
    }

    case "ADD_GENERATED_DOC": {
      // Local-only — the server already wrote the app + doc to disk
      // synchronously before returning from a single-call generator route
      // (generate-email, generate-linkedin-message, referral-questions, …).
      if (!action.app || !action.doc) return state;
      return {
        ...state,
        applications: state.applications.map(a => a.id === action.app.id ? action.app : a),
        documents: {...state.documents, [action.doc.id]: action.doc},
      };
    }

    case "REMOVE_REFERRAL_QUESTION": {
      // Local-only — the server already deleted the doc file and dropped it
      // from app.referralQuestions before returning the updated app.
      if (!action.app) return state;
      const documents = {...state.documents};
      delete documents[action.docId];
      return {
        ...state,
        applications: state.applications.map(a => a.id === action.app.id ? action.app : a),
        documents,
      };
    }

    case "UPDATE_APP_FIT": {
      return {
        ...state,
        applications: state.applications.map(a =>
          a.id === action.appId ? {...a, fit: action.fit, fitBreakdown: action.fitBreakdown, updatedAt: new Date().toISOString()} : a
        ),
      };
    }

    case "REPLACE_APP": {
      // Local-only: the server already wrote this application (submissions).
      if (!action.app) return state;
      return {...state, applications: state.applications.map(a => a.id === action.app.id ? action.app : a)};
    }
    case "UPDATE_APP_APPROVAL": {
      // Triggered after a server approval — no log here, the export log is
      // server-emitted and arrives via the next hydrate.
      return {
        ...state,
        applications: state.applications.map(a =>
          a.id === action.appId ? {...a, approvals: {...(a.approvals || {}), [action.kind]: action.approval}, updatedAt: new Date().toISOString()} : a
        ),
      };
    }

    case "UPDATE_DOC_APPROVAL": {
      const doc = state.documents[action.docId];
      if (!doc) return state;
      return {...state, documents: {...state.documents, [action.docId]: {...doc, approvedAt: action.approvedAt || null, approvedVersionId: action.approvedVersionId || null}}};
    }

    case "ADD_LOG": return {...state, logs: [action.log, ...state.logs]};

    case "UPDATE_PERSONAL":
      return logProfile({...state, profile: {...state.profile, personal: {...state.profile.personal, [action.field]: action.value}}}, `Updated personal · ${action.field}`);
    case "UPDATE_LINK":
      return {...state, profile: {...state.profile, personal: {...state.profile.personal, links: state.profile.personal.links.map((l, i) => i === action.i ? {...l, [action.field]: action.value} : l)}}};
    case "ADD_LINK":
      return logProfile({...state, profile: {...state.profile, personal: {...state.profile.personal, links: [...state.profile.personal.links, {label: "Link", url: ""}]}}}, "Added link");
    case "REMOVE_LINK":
      return logProfile({...state, profile: {...state.profile, personal: {...state.profile.personal, links: state.profile.personal.links.filter((_, i) => i !== action.i)}}}, "Removed link");

    case "UPDATE_EXPERIENCE":
      return {...state, profile: {...state.profile, experience: state.profile.experience.map(e => e.id === action.id ? {...e, [action.field]: action.value} : e)}};
    case "ADD_EXPERIENCE": {
      const id = "exp-" + Date.now();
      return logProfile({...state, profile: {...state.profile, experience: [{id, role: "Role", org: "Organisation", from: "", to: "", summary: "", bullets: ["…"]}, ...state.profile.experience]}}, "Added work role");
    }
    case "REMOVE_EXPERIENCE":
      return logProfile({...state, profile: {...state.profile, experience: state.profile.experience.filter(e => e.id !== action.id)}}, "Removed work role");
    case "UPDATE_BULLET":
      return {...state, profile: {...state.profile, experience: state.profile.experience.map(e => e.id === action.id ? {...e, bullets: e.bullets.map((b, i) => i === action.i ? action.value : b)} : e)}};
    case "ADD_BULLET":
      return {...state, profile: {...state.profile, experience: state.profile.experience.map(e => e.id === action.id ? {...e, bullets: [...e.bullets, ""]} : e)}};
    case "REMOVE_BULLET":
      return {...state, profile: {...state.profile, experience: state.profile.experience.map(e => e.id === action.id ? {...e, bullets: e.bullets.filter((_, i) => i !== action.i)} : e)}};
    case "MOVE_BULLET":
      return {...state, profile: {...state.profile, experience: state.profile.experience.map(e => {
        if (e.id !== action.id) return e;
        const {fromIdx, toIdx} = action;
        if (fromIdx === toIdx) return e;
        if (toIdx < 0 || toIdx >= e.bullets.length) return e;
        const next = [...e.bullets];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return {...e, bullets: next};
      })}};

    case "UPDATE_EDU":
      return {...state, profile: {...state.profile, education: state.profile.education.map(e => e.id === action.id ? {...e, [action.field]: action.value} : e)}};
    case "ADD_EDU": {
      const id = "edu-" + Date.now();
      return {...state, profile: {...state.profile, education: [{id, school: "School", degree: "Degree", from: "", to: ""}, ...state.profile.education]}};
    }

    case "ADD_SKILL":
      return logProfile({...state, profile: {...state.profile, skills: {...state.profile.skills, [action.group]: [...state.profile.skills[action.group], action.value]}}}, `Added skill — ${action.value}`);
    case "REMOVE_SKILL":
      return logProfile({...state, profile: {...state.profile, skills: {...state.profile.skills, [action.group]: state.profile.skills[action.group].filter((_, i) => i !== action.i)}}}, `Removed skill`);

    case "UPDATE_PROJECT":
      return {...state, profile: {...state.profile, projects: state.profile.projects.map(p => p.id === action.id ? {...p, [action.field]: action.value} : p)}};
    case "ADD_PROJECT": {
      const id = "proj-" + Date.now().toString(36);
      return logProfile({...state, profile: {...state.profile, projects: [...state.profile.projects, {id, name: "New project", url: "", summary: ""}]}}, "Added project");
    }
    case "REMOVE_PROJECT":
      return logProfile({...state, profile: {...state.profile, projects: state.profile.projects.filter(p => p.id !== action.id)}}, "Removed project");

    case "UPDATE_NOTES":
      return {...state, profile: {...state.profile, notes: action.value}};

    // ---- Traits & values (profile.traits) — the cover letter's trait bank ----
    // Card shape: {id, name, meaning, evidence: [{where, story}]}
    case "ADD_TRAIT": {
      const id = "trait-" + Date.now().toString(36);
      return logProfile({...state, profile: {...state.profile, traits: [...(state.profile.traits || []), {id, name: "", meaning: "", evidence: [{where: "", story: ""}]}]}}, "Added trait");
    }
    case "UPDATE_TRAIT":
      return {...state, profile: {...state.profile, traits: (state.profile.traits || []).map(t => t.id === action.id ? {...t, [action.field]: action.value} : t)}};
    case "REMOVE_TRAIT":
      return logProfile({...state, profile: {...state.profile, traits: (state.profile.traits || []).filter(t => t.id !== action.id)}}, "Removed trait");
    case "ADD_TRAIT_EVIDENCE":
      return {...state, profile: {...state.profile, traits: (state.profile.traits || []).map(t => t.id === action.id ? {...t, evidence: [...(t.evidence || []), {where: "", story: ""}]} : t)}};
    case "UPDATE_TRAIT_EVIDENCE":
      return {...state, profile: {...state.profile, traits: (state.profile.traits || []).map(t => t.id === action.id ? {...t, evidence: (t.evidence || []).map((e, i) => i === action.i ? {...e, [action.field]: action.value} : e)} : t)}};
    case "REMOVE_TRAIT_EVIDENCE":
      return {...state, profile: {...state.profile, traits: (state.profile.traits || []).map(t => t.id === action.id ? {...t, evidence: (t.evidence || []).filter((_, i) => i !== action.i)} : t)}};

    case "UPDATE_SETTINGS":
      return {...state, settings: {...state.settings, ...action.value}};

    // ---- Board filters ----
    // Persistent filter state shared by the sidebar filter rail and the board.
    // The server is the source of truth (data/filters.json); these actions
    // just keep the in-memory mirror fresh — dispatchAndPersist debounces the
    // PUT so rapid clicks don't hammer the disk.
    case "SET_FILTER": {
      const cur = state.filters || DEFAULT_FILTERS();
      return {...state, filters: {...cur, [action.key]: action.value}};
    }
    case "CLEAR_FILTERS":
      return {...state, filters: DEFAULT_FILTERS()};

    case "HYDRATE": {
      // Defensive: an older /api/state response may lack `filters`. Seed it
      // from defaults so consumers never have to null-check.
      const next = action.state || state;
      if (!next.filters) next.filters = DEFAULT_FILTERS();
      // Candidates come from their own poller, which may have landed first.
      if (!next.candidates) next.candidates = state.candidates;
      return next;
    }

    default:
      return state;
  }
}

// Helper to log profile changes (debounced-ish — single entry per gesture)
function logProfile(state, title) {
  return {
    ...state,
    logs: [{
      id: "log-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
      at: new Date().toISOString(),
      kind: "profile",
      title: `Profile · ${title}`,
      detail: title,
      restorable: true,
    }, ...state.logs],
  };
}

// ====== Hash Router ===================================================
// Routes:
//  /board (default), /new?url=…, /app/:id, /app/:id/export, /profile/:section?, /logs?app=…,
//  /know (workflow), /know?tab=thought&step=…, /runs/:scope?
function parseRoute() {
  const h = window.location.hash || "#/board";
  const [path, query = ""] = h.replace(/^#/, "").split("?");
  const params = {};
  query.split("&").filter(Boolean).forEach(p => {
    const [k, v] = p.split("=");
    params[k] = decodeURIComponent(v || "");
  });
  const seg = path.split("/").filter(Boolean);
  if (seg.length === 0) return {name: "board", params};
  if (seg[0] === "board") return {name: "board", params};
  if (seg[0] === "new") return {name: "wizard", params};
  if (seg[0] === "candidates" && seg[1]) return {name: "candidate", params: {...params, id: seg[1]}};
  if (seg[0] === "candidates") return {name: "candidates", params};
  if (seg[0] === "app" && seg[2] === "export") return {name: "export", params: {...params, id: seg[1]}};
  if (seg[0] === "app") return {name: "editor", params: {...params, id: seg[1]}};
  if (seg[0] === "profile") return {name: "profile", params: {...params, section: seg[1]}};
  if (seg[0] === "logs") return {name: "logs", params};
  if (seg[0] === "know") return {name: "know", params};
  if (seg[0] === "runs") return {name: "runs", params: {...params, scope: seg[1]}};
  // Old "Pipeline debug" links: runs moved to Run History, the rest to Know More.
  if (seg[0] === "debug") return (seg[1] || !params.tab) ? {name: "runs", params: {...params, scope: seg[1]}} : {name: "know", params: {...params, tab: undefined}};
  if (seg[0] === "settings") return {name: "settings", params};
  return {name: "board", params};
}

function navigate(to) {
  if (to.startsWith("/")) window.location.hash = "#" + to;
  else window.location.hash = "#/" + to;
}

// ====== Sidebar =====================================================
// The sidebar is the spine of the board's filter UI: it owns the Pipeline
// rail (stage-filter) plus collapsible sections for company stage, headcount,
// location/HQ, fit, salary and source. Counts are FACETED — each section's
// counts respect every OTHER active filter, so the user sees how the picker
// will narrow the view in real time.
//
// Filter state lives on `state.filters` (single-user, persisted to disk via
// PUT /api/filters in dispatchAndPersist). Clicking any filter dispatches
// SET_FILTER; the active state is rendered directly off the store.

const COMPANY_STAGE_BUCKETS = [
  {key:"early",      label:"Early (Seed/A)"},
  {key:"growth",     label:"Growth (B/C)"},
  {key:"late",       label:"Late (D+/pre-IPO)"},
  {key:"enterprise", label:"Enterprise"},
  {key:"mnc",        label:"MNC"},
];
const HEADCOUNT_BANDS = ["1-50", "51-200", "201-1000", "1000+"];
const FIT_BANDS = [
  {key:"90+",   label:"90+ (strong)"},
  {key:"80-89", label:"80–89"},
  {key:"<80",   label:"<80 (weak)"},
];
// Salary buckets in INR — keys match what `salaryBand()` in src/data.jsx
// emits. USD-denominated postings are normalized to INR inside that helper at
// a fixed 1 USD = ₹83 conversion, so a "$210k" remote role still slots into
// the right bucket. Tuned for the senior PM / Head-of-Product market in India.
const SALARY_BANDS = [
  {key:"<25L",    label:"< ₹25 LPA"},
  {key:"25-50L", label:"₹25–50 LPA"},
  {key:"50L-1Cr", label:"₹50 LPA – ₹1 Cr"},
  {key:"1Cr+",    label:"₹1 Cr+"},
];

// Predicate per filter dimension. Used in both the sidebar counts and the
// board's `visibleApps`. Each predicate returns true when the app PASSES the
// dimension (or when the dimension is inactive).
function makePredicates(filters) {
  const f = filters || {};
  const search = (f.search || "").trim().toLowerCase();
  const hq = (f.hqQuery || "").trim().toLowerCase();
  return {
    stage:        (a) => !f.stage || f.stage === "all" || a.stage === f.stage,
    roleType:     (a) => !f.roleTypes?.length || f.roleTypes.includes(roleTypeOf(a)),
    companyStage: (a) => !f.companyStage?.length || f.companyStage.includes(a.companyStage),
    headcount:    (a) => !f.headcountBands?.length || f.headcountBands.includes(headcountBand(a.companyHeadcount)),
    fit:          (a) => !f.fitBands?.length || f.fitBands.includes(fitBand(a.fit)),
    source:       (a) => !f.sources?.length || f.sources.includes(a.source || ""),
    salary:       (a) => !f.salaryBands?.length || f.salaryBands.includes(salaryBand(a.salary)),
    hq:           (a) => !hq || (`${a.companyHQ || ""} ${a.jobCountry || ""} ${a.location || ""}`).toLowerCase().includes(hq),
    remote:       (a) => !f.remoteOnly || !!a.remoteOk,
    search:       (a) => !search || (`${a.role || ""} ${a.company || ""}`).toLowerCase().includes(search),
  };
}

// Apply EVERY predicate EXCEPT the named one — used for faceted counts so
// each filter section shows the counts that would result if the user picked
// that option AND kept everything else as-is.
function applyExcept(apps, predicates, except) {
  return apps.filter(a => {
    for (const k of Object.keys(predicates)) {
      if (k === except) continue;
      if (!predicates[k](a)) return false;
    }
    return true;
  });
}

// Single multi-select row inside a filter section.
const FilterRow = ({label, count, active, onToggle, swatch, roleType}) => (
  <button type="button" className={`filter-row ${active ? "active" : ""}`} onClick={onToggle} aria-pressed={active}>
    {swatch && <span className={`stage-swatch stage-swatch-${swatch}`} aria-hidden/>}
    {roleType && <span className={`stage-swatch role-swatch-${roleType}`} aria-hidden/>}
    <span className="filter-row-label">{label}</span>
    <span className="filter-row-count">{count}</span>
  </button>
);

// Small popover shell shared by the list-page filter buttons (same look and
// outside-click / Escape behaviour as the Sort menu).
const FilterMenu = ({label, active, wide, children}) => {
  const [open, setOpen] = useStateA(false);
  const rootRef = React.useRef(null);
  useEffectA(() => {
    if (!open) return;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    const onKey  = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="sort-menu filter-menu" ref={rootRef}>
      <button type="button" className={`sort-menu-toggle ${open ? "open" : ""} ${active ? "has-value" : ""}`}
        onClick={() => setOpen(o => !o)} aria-haspopup="true" aria-expanded={open}>
        <span className="filter-menu-label">{label}</span>
        <Icon name="chevronDown" size={11}/>
      </button>
      {open && <div className={`sort-menu-pop filter-menu-pop ${wide ? "wide" : ""}`}>{children}</div>}
    </div>
  );
};

// The list page's filters: search + Stage + Role type + More filters, in
// one toolbar row. Every option shows a faceted count (what you'd get if you
// picked it while keeping the other filters).
const BoardFilterBar = ({state, dispatch}) => {
  const filters = state.filters || DEFAULT_FILTERS();
  const apps = useMemoA(() => state.applications.filter(a => !isActiveGen(a)), [state.applications]);
  const predicates = useMemoA(() => makePredicates(filters), [filters]);

  const facets = useMemoA(() => {
    const countBy = (key, fn) => {
      const m = {};
      for (const a of applyExcept(apps, predicates, key)) {
        const k = fn(a);
        if (k == null || k === "") continue;
        m[k] = (m[k] || 0) + 1;
      }
      return m;
    };
    return {
      stage:     countBy("stage", a => a.stage),
      company:   countBy("companyStage", a => a.companyStage),
      headcount: countBy("headcount", a => headcountBand(a.companyHeadcount)),
      fit:       countBy("fit", a => fitBand(a.fit)),
      source:    countBy("source", a => a.source),
      salary:    countBy("salary", a => salaryBand(a.salary)),
      roleType:  countBy("roleType", a => roleTypeOf(a)),
    };
  }, [apps, predicates]);

  const sourceOptions = useMemoA(() => {
    const seen = new Set();
    for (const a of state.applications) if (a.source) seen.add(a.source);
    return [...seen].sort();
  }, [state.applications]);

  const setFilter   = (key, value) => dispatch({type: "SET_FILTER", key, value});
  const toggleMulti = (key, value) => {
    const arr = filters[key] || [];
    setFilter(key, arr.includes(value) ? arr.filter(v => v !== value) : [...arr, value]);
  };
  const len = (k) => (filters[k] || []).length;

  const stageName = STAGES.find(s => s.key === filters.stage)?.name;
  const roleSel = filters.roleTypes || [];
  const roleLabel = roleSel.length === 0 ? "Role type"
    : roleSel.length === 1 ? "Role: " + (ROLE_TYPE_OPTIONS.find(x => x.key === roleSel[0])?.label || roleSel[0])
    : "Role: " + roleSel.map(k => { const o = ROLE_TYPE_OPTIONS.find(x => x.key === k); return k === "product" ? "Product" : (o?.short || k); }).join(", ");
  const moreCount = len("companyStage") + len("headcountBands") + len("fitBands") + len("salaryBands") + len("sources")
    + ((filters.hqQuery || "").trim() ? 1 : 0) + (filters.remoteOnly ? 1 : 0);
  const isActive = filters.stage !== "all" || roleSel.length > 0 || moreCount > 0 || (filters.search || "").trim().length > 0;

  const Section = ({title, children}) => (
    <div className="filter-menu-section">
      <div className="filter-section-title">{title}</div>
      {children}
    </div>
  );

  return (
    <>
      <div className="filter-search-wrap board-search">
        <Icon name="search" size={12}/>
        <input type="search" className="filter-search" placeholder="Search role / company"
          value={filters.search || ""} onChange={(e) => setFilter("search", e.target.value)}/>
      </div>

      <FilterMenu label={stageName ? `Stage: ${stageName}` : "Stage"} active={!!stageName}>
        <FilterRow label="All stages" count={Object.values(facets.stage).reduce((x, y) => x + y, 0)}
          active={filters.stage === "all"} onToggle={() => setFilter("stage", "all")}/>
        {STAGES.map(s => (
          <FilterRow key={s.key} label={s.name} swatch={s.key} count={facets.stage[s.key] || 0}
            active={filters.stage === s.key}
            onToggle={() => setFilter("stage", filters.stage === s.key ? "all" : s.key)}/>
        ))}
      </FilterMenu>

      <FilterMenu label={roleLabel} active={roleSel.length > 0}>
        {ROLE_TYPE_OPTIONS.map(o => (
          <FilterRow key={o.key} label={o.label} roleType={o.key} count={facets.roleType[o.key] || 0}
            active={roleSel.includes(o.key)} onToggle={() => toggleMulti("roleTypes", o.key)}/>
        ))}
      </FilterMenu>

      <FilterMenu label={moreCount ? `More filters · ${moreCount}` : "More filters"} active={moreCount > 0} wide>
        <div className="filter-menu-grid">
          <Section title="Company stage">
            {COMPANY_STAGE_BUCKETS.map(b => (
              <FilterRow key={b.key} label={b.label} count={facets.company[b.key] || 0}
                active={(filters.companyStage || []).includes(b.key)} onToggle={() => toggleMulti("companyStage", b.key)}/>
            ))}
          </Section>
          <Section title="Headcount">
            {HEADCOUNT_BANDS.map(k => (
              <FilterRow key={k} label={k} count={facets.headcount[k] || 0}
                active={(filters.headcountBands || []).includes(k)} onToggle={() => toggleMulti("headcountBands", k)}/>
            ))}
          </Section>
          <Section title="Fit score">
            {FIT_BANDS.map(b => (
              <FilterRow key={b.key} label={b.label} count={facets.fit[b.key] || 0}
                active={(filters.fitBands || []).includes(b.key)} onToggle={() => toggleMulti("fitBands", b.key)}/>
            ))}
          </Section>
          <Section title="Location / HQ">
            <input type="text" className="filter-text-input" placeholder="Country, city, or HQ"
              value={filters.hqQuery || ""} onChange={(e) => setFilter("hqQuery", e.target.value)}/>
            <label className="filter-checkbox">
              <input type="checkbox" checked={!!filters.remoteOnly} onChange={(e) => setFilter("remoteOnly", e.target.checked)}/>
              <span>Remote-friendly only</span>
            </label>
          </Section>
          <Section title="Salary">
            {SALARY_BANDS.map(b => (
              <FilterRow key={b.key} label={b.label} count={facets.salary[b.key] || 0}
                active={(filters.salaryBands || []).includes(b.key)} onToggle={() => toggleMulti("salaryBands", b.key)}/>
            ))}
          </Section>
          <Section title="Source">
            {sourceOptions.length === 0 && <div className="filter-empty">No sources yet</div>}
            {sourceOptions.map(src => (
              <FilterRow key={src} label={src} count={facets.source[src] || 0}
                active={(filters.sources || []).includes(src)} onToggle={() => toggleMulti("sources", src)}/>
            ))}
          </Section>
        </div>
      </FilterMenu>

      {isActive && (
        <button type="button" className="filter-clear-all" onClick={() => dispatch({type: "CLEAR_FILTERS"})}>Clear all</button>
      )}
    </>
  );
};

const Sidebar = ({route, state, navigate, dispatch}) => {
  const apps = useMemoA(() => state.applications.filter(a => !isActiveGen(a)), [state.applications]);
  const total = apps.length;
  // Applications expand into one link per pipeline stage (open by default;
  // the choice is remembered). A stage link sets the list's Stage filter.
  const stageCounts = useMemoA(() => {
    const m = {};
    for (const a of apps) m[a.stage] = (m[a.stage] || 0) + 1;
    return m;
  }, [apps]);
  const [stagesOpen, setStagesOpen] = useStateA(() => localStorage.getItem("workos.navStagesOpen") !== "0");
  const toggleStages = () => setStagesOpen(o => { localStorage.setItem("workos.navStagesOpen", o ? "0" : "1"); return !o; });
  const onBoard = route.name === "board";
  const stage = (state.filters || {}).stage || "all";
  const openStage = (key) => {
    dispatch({type: "SET_FILTER", key: "stage", value: key});
    if (!onBoard) navigate("/board");
  };

  // Closed by default: an icon rail that opens over the page on hover (CSS).
  // The arrow pins it open; the pin is remembered. Applied as body[data-nav]
  // so the layout width, the tray and the labels all follow from CSS.
  const [navOpen, setNavOpen] = useStateA(() => localStorage.getItem("workos.navPinned") === "1");
  useEffectA(() => {
    document.body.dataset.nav = navOpen ? "open" : "closed";
    try { localStorage.setItem("workos.navPinned", navOpen ? "1" : "0"); } catch {}
  }, [navOpen]);

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="brand">
        <img src="assets/logo-mark.svg" alt=""/>
        <span className="brand-name">Work <span className="work">OS</span></span>
        <button className="nav-toggle" onClick={() => setNavOpen(o => !o)}
          aria-pressed={navOpen} aria-label={navOpen ? "Close sidebar" : "Keep sidebar open"} title={navOpen ? "Close sidebar (it still opens on hover)" : "Keep sidebar open"}>
          <Icon name="chevronRight" size={13} style={{transform: navOpen ? "rotate(180deg)" : "none"}}/>
        </button>
      </div>

      <button className={`nav-item ${route.name === "wizard" ? "active" : ""}`} onClick={()=>navigate("/new")} title="New application">
        <Icon name="plus" size={14}/> New application
      </button>
      <button className={`nav-item ${route.name === "candidates" || route.name === "candidate" ? "active" : ""}`} onClick={()=>navigate("/candidates")} title="Candidates">
        <Icon name="list" size={14}/> Candidate <span className="badge">{(state.candidates || []).length}</span>
      </button>
      <div className="nav-group">
        <button className={`nav-item ${onBoard && stage === "all" ? "active" : ""}`} onClick={()=>openStage("all")} title="Applications">
          <Icon name="layout" size={14}/> Applications <span className="badge">{total}</span>
          <span
            className="nav-caret" role="button" tabIndex={0}
            aria-label={stagesOpen ? "Collapse stages" : "Expand stages"} aria-expanded={stagesOpen}
            onClick={(e) => { e.stopPropagation(); toggleStages(); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); toggleStages(); } }}
          >
            <Icon name={stagesOpen ? "chevronDown" : "chevronRight"} size={11}/>
          </span>
        </button>
        {stagesOpen && STAGES.map(s => (
          <button key={s.key} className={`nav-item nav-sub ${onBoard && stage === s.key ? "active" : ""}`} onClick={()=>openStage(s.key)}>
            <span className={`stage-swatch stage-swatch-${s.key}`} aria-hidden/> {s.name}
            <span className="badge">{stageCounts[s.key] || 0}</span>
          </button>
        ))}
      </div>

      <button className={`nav-item ${route.name === "profile" ? "active" : ""}`} onClick={()=>navigate("/profile")} title="Your context">
        <Icon name="user" size={14}/> Your context
      </button>

      {/* Pinned to the bottom (the profile card's margin-top:auto pushes both). */}
      <div className="sidebar-bottom">
        <button className={`nav-item ${route.name === "know" ? "active" : ""}`} onClick={()=>navigate("/know")} title="Know More">
          <Icon name="book" size={14}/> Know More
        </button>
        <button className={`nav-item ${route.name === "runs" ? "active" : ""}`} onClick={()=>navigate("/runs")} title="Run History">
          <Icon name="activity" size={14}/> Run History
        </button>
        <button className={`nav-item ${route.name === "logs" ? "active" : ""}`} onClick={()=>navigate("/logs")} title="Change log">
          <Icon name="history" size={14}/> Change log <span className="badge">{state.logs.length}</span>
        </button>
      </div>
      <div className="profile-card">
        <div className="avatar">{(state.profile.personal.fullName || "M")[0]}</div>
        <div style={{flex: 1, minWidth: 0}}>
          <div className="profile-name" style={{whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis"}}>{state.profile.personal.fullName}</div>
          <div className="profile-meta"><HealthChip/></div>
        </div>
      </div>
    </aside>
  );
};

// Exposed so BoardPage can reuse the same predicates / band helpers.
Object.assign(window, {BoardFilterBar, makePredicates, applyExcept, COMPANY_STAGE_BUCKETS, HEADCOUNT_BANDS, FIT_BANDS, SALARY_BANDS});

// ====== Sort menu =====================================================
// Popover in the board toolbar — single source of truth for changing the
// active sort. List-view column-header clicks dispatch the same SET_FILTER
// actions this menu does, so headers + menu always agree.
const SortMenu = ({filters, dispatch}) => {
  const [open, setOpen] = useStateA(false);
  const rootRef = React.useRef(null);

  // Close on outside-click / Escape — standard popover hygiene.
  useEffectA(() => {
    if (!open) return;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    const onKey  = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const sortKey = filters?.sortKey ?? "updatedAt";
  const sortDir = filters?.sortDir ?? "desc";
  const pinnedFirst = filters?.pinnedFirst ?? true;
  const active = SORT_OPTIONS.find(o => o.key === sortKey) || SORT_OPTIONS[0];

  // Click a row: if it's a different key, switch to that key + its default dir.
  // If it's the same key, FLIP direction. This matches Finder / Linear / typical
  // table conventions and also matches list-head click behavior.
  const pickKey = (k) => {
    if (k === sortKey) {
      dispatch({type: "SET_FILTER", key: "sortDir", value: sortDir === "asc" ? "desc" : "asc"});
    } else {
      const opt = SORT_OPTIONS.find(o => o.key === k);
      dispatch({type: "SET_FILTER", key: "sortKey", value: k});
      dispatch({type: "SET_FILTER", key: "sortDir", value: opt?.defaultDir || "desc"});
    }
  };
  const resetSort = () => {
    dispatch({type: "SET_FILTER", key: "sortKey", value: "updatedAt"});
    dispatch({type: "SET_FILTER", key: "sortDir", value: "desc"});
    dispatch({type: "SET_FILTER", key: "pinnedFirst", value: true});
  };

  return (
    <div className="sort-menu" ref={rootRef}>
      <button
        type="button"
        className={`sort-menu-toggle ${open ? "open" : ""}`}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        title="Change sort order"
      >
        <Icon name="arrowUp" size={11}/>
        <span>Sort: {active.label}</span>
        <span className="sort-menu-dir">{sortDir === "asc" ? "↑" : "↓"}</span>
        <Icon name="chevronDown" size={11}/>
      </button>
      {open && (
        <div className="sort-menu-pop" role="menu">
          {SORT_OPTIONS.map(o => (
            <button
              key={o.key}
              type="button"
              role="menuitemradio"
              aria-checked={o.key === sortKey}
              className={`sort-menu-row ${o.key === sortKey ? "active" : ""}`}
              onClick={() => pickKey(o.key)}
            >
              <span className="sort-menu-label">{o.label}</span>
              {o.key === sortKey && (
                <span className="sort-menu-dir-pill">{sortDir === "asc" ? "A → Z" : "Z → A"}</span>
              )}
            </button>
          ))}
          <div className="sort-menu-divider"/>
          <label className="sort-menu-row sort-menu-checkbox">
            <input
              type="checkbox"
              checked={pinnedFirst}
              onChange={(e) => dispatch({type: "SET_FILTER", key: "pinnedFirst", value: e.target.checked})}
            />
            <span>Pinned first</span>
          </label>
          {!isDefaultSort(filters) && (
            <>
              <div className="sort-menu-divider"/>
              <button type="button" className="sort-menu-reset" onClick={() => { resetSort(); setOpen(false); }}>
                Reset to default
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

Object.assign(window, {SortMenu});

// ====== Health chip ====================================================
const HealthChip = () => {
  const [h, setH] = useStateA(null);
  useEffectA(() => {
    let cancelled = false;
    const tick = async () => {
      try { const r = await apiFetch("/health"); if (!cancelled) setH(r); }
      catch { if (!cancelled) setH({ok: false, offline: true}); }
    };
    tick();
    const t = setInterval(tick, 30_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);
  if (!h) return null;
  if (h.offline) return <span className="docchip" style={{background:"var(--danger-soft)", color:"var(--danger-deep)"}}><Icon name="x" size={11}/> server offline</span>;
  if (!h.claudeOnPath) return <span className="docchip" style={{background:"var(--warning-soft)", color:"var(--warning-deep)"}}><Icon name="x" size={11}/> claude not on PATH</span>;
  if (!h.playwrightReady) return <span className="docchip" style={{background:"var(--warning-soft)", color:"var(--warning-deep)"}}><Icon name="x" size={11}/> playwright missing</span>;
  return <span className="docchip" style={{background:"var(--success-soft)", color:"var(--success-deep)"}}><Icon name="checkCircle" size={11}/> ready{h.browserProfileExists ? " · signed in" : ""}</span>;
};

// ====== Topbar ======================================================
const Topbar = ({route, state, navigate}) => {
  const crumbs = (() => {
    if (route.name === "board") return [<b key="b">Applications</b>];
    if (route.name === "candidates") return [<b key="b">Candidates</b>];
    if (route.name === "candidate") return [<a key="0" onClick={()=>navigate("/candidates")}>Candidates</a>, <span key="s" className="sep">/</span>, <b key="b">Review &amp; draft</b>];
    if (route.name === "wizard") return [<a key="0" onClick={()=>navigate("/board")}>Applications</a>, <span key="s" className="sep">/</span>, <b key="b">New application</b>];
    if (route.name === "editor" || route.name === "export") {
      const a = state.applications.find(x => x.id === route.params.id);
      return [
        <a key="0" onClick={()=>navigate("/board")}>Applications</a>,
        <span key="s" className="sep">/</span>,
        route.name === "export"
          ? <React.Fragment key="exp"><a onClick={()=>navigate(`/app/${a.id}`)}>{a?.role}</a><span className="sep">/</span><b>Export</b></React.Fragment>
          : <b key="b">{a?.role} · {a?.company}</b>,
      ];
    }
    if (route.name === "profile") return [<b key="b">Your context</b>];
    if (route.name === "logs") return [<b key="b">Change log</b>];
    if (route.name === "know") return [<b key="b">Know More</b>];
    if (route.name === "runs") return [<b key="b">Run History</b>];
    return [<b key="b">Work OS</b>];
  })();

  return (
    <header className="topbar">
      <div className="crumb">{crumbs}</div>
      <div className="right">
        {route.name !== "wizard" && (
          <button className="btn btn-secondary" onClick={()=>navigate("/new")}>
            <Icon name="plus" size={12} stroke={1.8}/> New application
            <span className="kbd" style={{marginLeft: 4}}>N</span>
          </button>
        )}
      </div>
    </header>
  );
};

// ====== Main App =====================================================
const App = () => {
  const [state, dispatch] = useReducer(reducer, undefined, SEED);
  const [route, setRoute] = useStateA(parseRoute());
  const [toasts, setToasts] = useStateA([]);
  // Applications whose CV just finished drafting: shown as "CV ready" notices
  // with an Open button until opened or dismissed.
  const [readyCvs, setReadyCvs] = useStateA([]);
  const [hydrated, setHydrated] = useStateA(false);

  // Hydrate from server on mount; reducer takes over after that.
  useEffectA(() => {
    let cancelled = false;
    loadState().then(s => {
      if (!cancelled && s) dispatch({type: "HYDRATE", state: s});
      if (!cancelled) setHydrated(true);
    }).catch(() => { if (!cancelled) setHydrated(true); });
    return () => { cancelled = true; };
  }, []);

  // ---- Per-action persistence (Phase 2) ----
  // Wrap dispatch so mutating actions also fire fetch() to the backend.
  // The reducer stays pure; this is a thin side-effect layer.
  const PROFILE_ACTIONS = useMemoA(() => new Set([
    "UPDATE_PERSONAL", "UPDATE_LINK", "ADD_LINK", "REMOVE_LINK",
    "UPDATE_EXPERIENCE", "ADD_EXPERIENCE", "REMOVE_EXPERIENCE",
    "UPDATE_BULLET", "ADD_BULLET", "REMOVE_BULLET", "MOVE_BULLET",
    "UPDATE_EDU", "ADD_EDU",
    "ADD_SKILL", "REMOVE_SKILL",
    "UPDATE_PROJECT", "ADD_PROJECT", "REMOVE_PROJECT", "UPDATE_NOTES",
    "ADD_TRAIT", "UPDATE_TRAIT", "REMOVE_TRAIT",
    "ADD_TRAIT_EVIDENCE", "UPDATE_TRAIT_EVIDENCE", "REMOVE_TRAIT_EVIDENCE",
  ]), []);
  const profilePutTimer = React.useRef(null);
  const profileLatest = React.useRef(null);
  const [profileSave, setProfileSave] = useStateA({status: "idle", at: null, error: null});

  // Per-doc autosave state. docPatchTimers: { [docId]: timeoutId }.
  // docSave: { [docId]: {status, at, error} }.
  const docPatchTimers = React.useRef({});
  const docLatest = React.useRef({});
  const [docSave, setDocSave] = useStateA({}); // docId → {status, at, error}

  // Debounced filter PUT — same pattern as profile/doc autosave. The reducer
  // updates state synchronously; we collapse rapid clicks into one PUT.
  const filtersPutTimer = React.useRef(null);
  const filtersLatest = React.useRef(null);
  const flushFiltersPut = useCallback(async () => {
    if (filtersPutTimer.current) { clearTimeout(filtersPutTimer.current); filtersPutTimer.current = null; }
    if (!filtersLatest.current) return;
    try {
      await apiFetch("/filters", {method: "PUT", body: filtersLatest.current});
    } catch (e) { /* best-effort — UI already updated locally */ }
  }, []);

  // Per-app PATCH for company-meta edits — debounced per app id so consecutive
  // form changes coalesce. Mirrors the doc-patch pattern above.
  const appPatchTimers = React.useRef({});
  const appLatest = React.useRef({});  // appId → {patch object accumulated since last flush}
  const flushAppPatch = useCallback(async (appId) => {
    const t = appPatchTimers.current[appId];
    if (t) { clearTimeout(t); delete appPatchTimers.current[appId]; }
    const patch = appLatest.current[appId];
    if (!patch || Object.keys(patch).length === 0) return;
    appLatest.current[appId] = {};
    try {
      await apiFetch(`/apps/${appId}`, {method: "PATCH", body: patch});
    } catch (e) { /* best-effort */ }
  }, []);

  // Centralized PUT — used by both the debounced path and the "Save now" button.
  const flushProfilePut = useCallback(async () => {
    if (profilePutTimer.current) { clearTimeout(profilePutTimer.current); profilePutTimer.current = null; }
    if (!profileLatest.current) return;
    setProfileSave({status: "saving", at: null, error: null});
    try {
      await apiFetch("/profile", {method: "PUT", body: profileLatest.current});
      setProfileSave({status: "saved", at: Date.now(), error: null});
    } catch (e) {
      setProfileSave({status: "error", at: null, error: e?.message || String(e)});
    }
  }, []);

  const saveProfileNow = useCallback(() => { flushProfilePut(); }, [flushProfilePut]);

  // Per-doc PATCH flush — called from the debounced timer or from Save now.
  const flushDocPatch = useCallback(async (docId) => {
    const t = docPatchTimers.current[docId];
    if (t) { clearTimeout(t); delete docPatchTimers.current[docId]; }
    const doc = docLatest.current[docId];
    if (!doc) return;
    setDocSave(m => ({...m, [docId]: {status: "saving", at: null, error: null}}));
    try {
      const patch = doc.type === "cv"
        ? { sections: doc.sections, title: doc.title }
        : { body: doc.body, title: doc.title, subject: doc.subject, addressee: doc.addressee };
      await apiFetch(`/docs/${docId}`, {method: "PATCH", body: patch});
      setDocSave(m => ({...m, [docId]: {status: "saved", at: Date.now(), error: null}}));
    } catch (e) {
      setDocSave(m => ({...m, [docId]: {status: "error", at: null, error: e?.message || String(e)}}));
    }
  }, []);

  const saveDocNow = useCallback((docId) => { flushDocPatch(docId); }, [flushDocPatch]);

  const DOC_EDIT_ACTIONS = useMemoA(() => new Set([
    "UPDATE_DOC_BODY", "UPDATE_DOC_SECTIONS", "UPDATE_DOC_META",
  ]), []);

  const dispatchAndPersist = useCallback((action) => {
    dispatch(action);
    if (!hydrated) return;
    try {
      if (PROFILE_ACTIONS.has(action.type)) {
        // Mark dirty immediately for instant UX feedback.
        setProfileSave(s => s.status === "saving" ? s : {status: "dirty", at: s.at, error: null});
        if (profilePutTimer.current) clearTimeout(profilePutTimer.current);
        profilePutTimer.current = setTimeout(() => { flushProfilePut(); }, 500);
      } else if (DOC_EDIT_ACTIONS.has(action.type)) {
        const docId = action.docId;
        if (docId) {
          setDocSave(m => {
            const prev = m[docId] || {};
            return prev.status === "saving" ? m : {...m, [docId]: {status: "dirty", at: prev.at, error: null}};
          });
          if (docPatchTimers.current[docId]) clearTimeout(docPatchTimers.current[docId]);
          docPatchTimers.current[docId] = setTimeout(() => { flushDocPatch(docId); }, 800);
        }
      } else if (action.type === "MOVE_STAGE") {
        // The server writes the durable log entry; the reducer's local entry
        // only shows it in this session's Change log until the next hydrate.
        apiFetch(`/apps/${action.id}`, {method: "PATCH", body: {stage: action.stage}}).catch(() => {});
      } else if (action.type === "ADD_LOG") {
        apiFetch("/logs", {method: "POST", body: action.log}).catch(() => {});
      } else if (action.type === "SET_FILTER" || action.type === "CLEAR_FILTERS") {
        // Debounce so rapid sidebar clicks collapse into a single PUT.
        if (filtersPutTimer.current) clearTimeout(filtersPutTimer.current);
        filtersPutTimer.current = setTimeout(() => { flushFiltersPut(); }, 250);
      } else if (action.type === "UPDATE_APP_COMPANY" || action.type === "UPDATE_APP_RECRUITER") {
        // Company-meta and recruiter-contact edits — debounced PATCH per app.
        const appId = action.appId;
        if (appId) {
          appLatest.current[appId] = {...(appLatest.current[appId] || {}), ...(action.patch || {})};
          if (appPatchTimers.current[appId]) clearTimeout(appPatchTimers.current[appId]);
          appPatchTimers.current[appId] = setTimeout(() => { flushAppPatch(appId); }, 700);
        }
      }
    } catch (e) { /* never block the UI */ }
  }, [hydrated, PROFILE_ACTIONS, DOC_EDIT_ACTIONS, flushProfilePut, flushDocPatch, flushFiltersPut, flushAppPatch]);

  // Keep latest refs in sync so debounced PUTs see fresh data.
  useEffectA(() => { profileLatest.current = state.profile; }, [state.profile]);
  useEffectA(() => { docLatest.current = state.documents; }, [state.documents]);
  useEffectA(() => { filtersLatest.current = state.filters; }, [state.filters]);

  // Listen for hash changes
  useEffectA(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Apply density to body
  useEffectA(() => {
    document.body.dataset.density = state.settings.density || "comfortable";
  }, [state.settings.density]);

  // ---- Background generation poller ----
  // Lives at the App root so it survives route changes — the wizard used to own
  // the poll loop and lost the run on navigate. While any run is queued/running
  // it polls /api/generations (durable, survives refresh/restart); on
  // completion it fetches the finished app + docs and swaps the placeholder via
  // GEN_DONE. Failed runs need no polling — they sit in the tray awaiting a
  // user retry/dismiss.
  const genTracked = React.useRef(new Set());
  const activeGenSig = useMemoA(
    () => state.applications
      .filter(a => a.genStatus?.state === "queued" || a.genStatus?.state === "running")
      .map(a => a.id).sort().join(","),
    [state.applications]
  );
  useEffectA(() => {
    if (!hydrated || !activeGenSig) { genTracked.current = new Set(); return; }
    genTracked.current = new Set(activeGenSig.split(","));
    let stopped = false;

    const tick = async () => {
      let gens;
      try { gens = (await apiFetch("/generations")).generations || []; }
      catch { return; }                 // transient — retry next tick
      if (stopped) return;
      dispatch({type: "GEN_PROGRESS", generations: gens});

      const liveIds = new Set(gens.map(g => g.appId));     // queued/running/failed
      const completed = [...genTracked.current].filter(id => !liveIds.has(id));
      genTracked.current = new Set(
        gens.filter(g => g.state === "queued" || g.state === "running").map(g => g.appId)
      );
      for (const appId of completed) {
        try {
          const app = await apiFetch(`/apps/${appId}`);
          const cvId = app.cv?.docId, clId = app.coverLetter?.docId;
          const [cv, cl] = await Promise.all([
            cvId ? apiFetch(`/docs/${cvId}`) : null,
            clId ? apiFetch(`/docs/${clId}`) : null,
          ]);
          if (stopped) return;
          dispatch({type: "GEN_DONE", app, cv, cl});
          // Tell the user the CV can be read now (see the "CV ready" notices).
          setReadyCvs(r => [...r.filter(x => x.id !== app.id), {id: app.id, company: app.company, role: app.role}]);
        } catch {
          genTracked.current.add(appId);  // finalize failed — retry next tick
        }
      }
    };

    const timer = setInterval(tick, 1500);
    tick();   // fire immediately so the tray feels live
    return () => { stopped = true; clearInterval(timer); };
  }, [activeGenSig, hydrated]);

  const addToast = useCallback((msg) => {
    const id = Math.random().toString(36).slice(2);
    setToasts(t => [...t, {id, msg}]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3000);
  }, []);

  // Keyboard: N for new
  useEffectA(() => {
    const onKey = (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key === "n" || e.key === "N") { navigate("/new"); }
      if (e.key === "Escape") {
        // close modals — handled per-component
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Candidates (scraped postings waiting for review) are added in the
  // background by scrapes and automations: poll the list. Cheap: one small
  // JSON file per candidate, summaries only.
  useEffectA(() => {
    let alive = true, last = "";
    const tick = async () => {
      if (document.hidden) return;
      try {
        const { candidates } = await apiFetch("/candidates");
        const sig = JSON.stringify(candidates);
        if (alive && sig !== last) { last = sig; dispatch({type: "SET_CANDIDATES", candidates}); }
      } catch {}
    };
    tick();
    const t = setInterval(tick, 5000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  let page;
  switch (route.name) {
    case "board": page = <BoardPage state={state} dispatch={dispatchAndPersist} navigate={navigate}/>; break;
    case "wizard": page = <WizardPage state={state} dispatch={dispatchAndPersist} navigate={navigate} params={route.params}/>; break;
    case "candidates": page = <CandidatesPage state={state} dispatch={dispatchAndPersist} navigate={navigate} addToast={addToast}/>; break;
    case "candidate": page = <WizardPage key={route.params.id} state={state} dispatch={dispatchAndPersist} navigate={navigate} params={{}} candidateId={route.params.id} addToast={addToast}/>; break;
    case "editor": page = <EditorPage state={state} dispatch={dispatchAndPersist} navigate={navigate} params={route.params} addToast={addToast} docSave={docSave} saveDocNow={saveDocNow}/>; break;
    case "export": page = <ExportPage state={state} dispatch={dispatchAndPersist} navigate={navigate} params={route.params} addToast={addToast}/>; break;
    case "profile": page = <ProfilePage state={state} dispatch={dispatchAndPersist} navigate={navigate} params={route.params} addToast={addToast} profileSave={profileSave} saveProfileNow={saveProfileNow}/>; break;
    case "know": page = <KnowMorePage navigate={navigate} params={route.params} addToast={addToast}/>; break;
    case "runs": page = <RunHistoryPage navigate={navigate} params={route.params} addToast={addToast}/>; break;
    case "logs": page = <LogsPage state={state} dispatch={dispatchAndPersist} navigate={navigate} params={route.params} addToast={addToast}/>; break;
    default: page = <BoardPage state={state} dispatch={dispatchAndPersist} navigate={navigate}/>;
  }

  return (
    <div className="app">
      <Sidebar route={route} state={state} navigate={navigate} dispatch={dispatchAndPersist}/>
      <div>
        <Topbar route={route} state={state} navigate={navigate}/>
        {page}
      </div>
      {readyCvs.filter(r => !(route.name === "editor" && route.params.id === r.id)).length > 0 && (
        <div className="ready-stack" role="status" aria-live="polite">
          {readyCvs.filter(r => !(route.name === "editor" && route.params.id === r.id)).map(r => (
            <div key={r.id} className="ready-card">
              <Icon name="checkCircle" size={14}/>
              <div className="ready-card-text">
                <b>CV ready</b>
                <span>{[r.company, r.role].filter(Boolean).join(" · ")}</span>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => { setReadyCvs(x => x.filter(y => y.id !== r.id)); navigate(`/app/${r.id}`); }}>Open CV</button>
              <button className="btn btn-ghost btn-sm" aria-label="Dismiss" onClick={() => setReadyCvs(x => x.filter(y => y.id !== r.id))}><Icon name="x" size={12}/></button>
            </div>
          ))}
        </div>
      )}
      <ToastRegion toasts={toasts}/>
      <GenerationTray state={state} dispatch={dispatch} navigate={navigate} addToast={addToast}/>
      <CPWTweaks state={state} dispatch={dispatchAndPersist}/>
    </div>
  );
};

// ====== Tweaks ======================================================
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "density": "comfortable"
}/*EDITMODE-END*/;

const CPWTweaks = ({state, dispatch}) => {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);

  // Mirror tweak → state
  useEffectA(() => {
    if (t.density !== state.settings.density) dispatch({type: "UPDATE_SETTINGS", value: {density: t.density}});
  }, [t.density]);

  return (
    <TweaksPanel title="Tweaks">
      <TweakSection title="Density" subtitle="Trades vertical breathing room for screens-per-minute.">
        <TweakRadio value={t.density} onChange={(v) => setTweak("density", v)} options={[
          {value: "comfortable", label: "Comfortable"},
          {value: "compact",     label: "Compact"},
        ]}/>
      </TweakSection>
    </TweaksPanel>
  );
};

// ====== Mount ======================================================
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App/>);
