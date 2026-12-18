// Applications page (list view) — entry point of the app.
const { useState: useStateB, useMemo: useMemoB } = React;

const STAGES = [
  {key: "drafting",  name: "Drafting"},
  {key: "submitted", name: "Submitted"},
  {key: "interview", name: "Interview"},
  {key: "closed",    name: "Closed"},
];

// Human label for a company-stage key (mirrors the sidebar's COMPANY_STAGE_BUCKETS).
const COMPANY_STAGE_LABEL = {
  early: "Early",
  growth: "Growth",
  late: "Late",
  enterprise: "Enterprise",
  mnc: "MNC",
};

// Render the company-meta row shown on every card / list row. Only shown when
// at least one structured field is filled — keeps cards clean for old apps
// that pre-date the schema additions.
const CompanyMetaRow = ({app}) => {
  const bits = [];
  if (app.companyStage) {
    bits.push(
      <span key="stage" className={`co-chip co-chip-${app.companyStage}`} title={`Company stage: ${COMPANY_STAGE_LABEL[app.companyStage] || app.companyStage}`}>
        {COMPANY_STAGE_LABEL[app.companyStage] || app.companyStage}
      </span>
    );
  }
  const band = headcountBand(app.companyHeadcount);
  if (band) bits.push(<span key="hc" className="co-chip" title={`~${app.companyHeadcount} employees`}>{band}</span>);
  if (app.companyHQ) bits.push(<span key="hq" className="co-chip co-chip-quiet" title={`HQ: ${app.companyHQ}`}>{app.companyHQ}</span>);
  else if (app.jobCountry) bits.push(<span key="jc" className="co-chip co-chip-quiet">{app.jobCountry}</span>);
  if (app.remoteOk) bits.push(<span key="rem" className="co-chip co-chip-remote" title="Remote-friendly">Remote</span>);
  if (bits.length === 0) return null;
  return <div className="co-meta-row">{bits}</div>;
};

// Single-select role-type pills (Review & draft job details, editor header).
const RoleTypePicker = ({value, onChange, compact = true}) => (
  <div className={`list-filters ${compact ? "compact" : ""}`} role="radiogroup" aria-label="Role type">
    {ROLE_TYPE_OPTIONS.map(o => (
      <button
        key={o.key}
        type="button"
        role="radio"
        aria-checked={value === o.key}
        className={value === o.key ? "active" : ""}
        onClick={() => value !== o.key && onChange(o.key)}
      >
        {o.label}
      </button>
    ))}
  </div>
);

// Short, readable name for where a posting lives: "LinkedIn", "Workday",
// else the bare host ("careers.acme.com" -> "acme.com").
function postingSource(url) {
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
  if (/linkedin\.com$/.test(host)) return "LinkedIn";
  if (/myworkdayjobs\.com$/.test(host)) return "Workday";
  if (/greenhouse\.io$/.test(host)) return "Greenhouse";
  if (/lever\.co$/.test(host)) return "Lever";
  if (/ashbyhq\.com$/.test(host)) return "Ashby";
  const parts = host.split(".");
  return parts.length > 2 ? parts.slice(-2).join(".") : host;
}

const RoleTypeCell = ({app}) => {
  const rt = roleTypeOf(app);
  const o = ROLE_TYPE_OPTIONS.find(x => x.key === rt);
  return <span className={`co-chip co-chip-role-${rt}`} title={o.label}>{o.label}</span>;
};

const ListRow = ({app, onOpen, onStageChange}) => (
  <div className="list-row" onClick={() => onOpen(app.id)}>
    <div className="lr-pin">{app.pinned && <Icon name="pin" size={11}/>}</div>
    <div className="lr-role">
      <div className="role">{app.role}</div>
      <div className="org">
        <span>{app.company}</span>
        {app.location && <><span className="dot"/><span>{app.location}</span></>}
        {app.salary && app.salary !== "—" && <><span className="dot"/><span>{app.salary}</span></>}
      </div>
      <CompanyMetaRow app={app}/>
    </div>
    <div className="lr-stage" onClick={(e)=>e.stopPropagation()}>
      <select
        value={app.stage}
        onChange={(e)=>onStageChange(app.id, e.target.value)}
        className={`stage-pill stage-${app.stage}`}
      >
        {STAGES.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}
      </select>
    </div>
    <div className="lr-roletype"><RoleTypeCell app={app}/></div>
    <div className={`lr-fit ${(app.fit ?? 0) < 80 ? "warn" : ""}`}>{app.fit ?? "—"}/100</div>
    <div className="lr-created">{fmtRelative(app.createdAt)}</div>
    <div className="lr-post" onClick={(e)=>e.stopPropagation()}>
      {app.url && !/^https?:/i.test(app.url)
        ? <span className="foot-meta" title={app.url}>Uploaded file</span>
        : app.url
        ? <a className="post-link" href={app.url} target="_blank" rel="noreferrer" title={app.url}><Icon name="link" size={11}/> {postingSource(app.url) || "Posting"}</a>
        : <span className="foot-meta">—</span>}
    </div>
  </div>
);

// Clickable list-view column header. Click cycles per the same logic as the
// SortMenu rows: same key → flip dir; different key → switch + use the
// option's default dir. Caret on the right shows the active state.
const SortableHeader = ({className, label, sortKey, filters, dispatch}) => {
  const active = (filters?.sortKey || "updatedAt") === sortKey;
  const dir = filters?.sortDir || "desc";
  const opt = SORT_OPTIONS.find(o => o.key === sortKey);
  const handle = () => {
    if (active) {
      dispatch({type: "SET_FILTER", key: "sortDir", value: dir === "asc" ? "desc" : "asc"});
    } else {
      dispatch({type: "SET_FILTER", key: "sortKey", value: sortKey});
      dispatch({type: "SET_FILTER", key: "sortDir", value: opt?.defaultDir || "desc"});
    }
  };
  return (
    <button
      type="button"
      className={`${className} sortable-header ${active ? `sortable-active sortable-${dir}` : ""}`}
      onClick={handle}
      title={`Sort by ${label.toLowerCase()}`}
    >
      <span>{label}</span>
      <span className="sortable-caret" aria-hidden>
        {active ? (dir === "asc" ? "▲" : "▼") : "↕"}
      </span>
    </button>
  );
};

const BoardPage = ({state, dispatch, navigate}) => {
  const filters = state.filters || DEFAULT_FILTERS();

  // In-flight / failed generations live in the progress tray, not on the board.
  const boardScope = useMemoB(() => state.applications.filter(a => !isActiveGen(a)), [state.applications]);

  // Compose every filter predicate into a single visibleApps list.
  const predicates = useMemoB(() => makePredicates(filters), [filters]);
  const visibleApps = useMemoB(() => {
    return boardScope.filter(a => {
      for (const k of Object.keys(predicates)) if (!predicates[k](a)) return false;
      return true;
    });
  }, [boardScope, predicates]);

  // Sort preference lives on `state.filters`; sortApps() handles pinned-first,
  // null/empty value sentinels, and the stable `updatedAt desc` tie-breaker.
  const sortOpts = useMemoB(() => ({
    sortKey:    filters.sortKey    || "updatedAt",
    sortDir:    filters.sortDir    || "desc",
    pinnedFirst: filters.pinnedFirst !== false,  // default true
  }), [filters.sortKey, filters.sortDir, filters.pinnedFirst]);

  const flat = useMemoB(() => sortApps(visibleApps, sortOpts), [visibleApps, sortOpts]);


  // Counts across the full (un-filtered) board scope — these stay stable so
  // the "in flight / submitted / interviewing" summary keeps making sense
  // regardless of which filter is on.
  const allGrouped = useMemoB(() => {
    const g = {drafting: 0, submitted: 0, interview: 0, closed: 0};
    for (const a of boardScope) g[a.stage] = (g[a.stage] || 0) + 1;
    return g;
  }, [boardScope]);
  const totals = {
    drafting: allGrouped.drafting,
    submitted: allGrouped.submitted + allGrouped.interview + allGrouped.closed,
    interviewing: allGrouped.interview,
  };

  return (
    <main className="main wide board-page">
      {/* One compact toolbar: search + filter menus, totals, sort (the topbar
          breadcrumb already names the page). Each filter button's label
          shows its selection, so there is no separate chip row. */}
      <div className="board-toolbar">
        <BoardFilterBar state={state} dispatch={dispatch}/>
        <span className="board-toolbar-spacer"/>
        <span className="foot-meta board-totals" title={`${totals.drafting} in flight · ${totals.submitted} submitted · ${totals.interviewing} in interview`}>{totals.drafting} in flight · {totals.submitted} submitted · {totals.interviewing} in interview</span>
        <SortMenu filters={filters} dispatch={dispatch}/>
      </div>

      <div className="list-table" role="table">
          <div className="list-head" role="row">
            <div className="lr-pin"/>
            <SortableHeader className="lr-role"  label="Role / Company" sortKey="company"   filters={filters} dispatch={dispatch}/>
            <SortableHeader className="lr-stage" label="Stage"          sortKey="stage"     filters={filters} dispatch={dispatch}/>
            <SortableHeader className="lr-roletype" label="Role type"   sortKey="roleType"  filters={filters} dispatch={dispatch}/>
            <SortableHeader className="lr-fit"   label="Fit"            sortKey="fit"       filters={filters} dispatch={dispatch}/>
            <SortableHeader className="lr-created" label="Created"      sortKey="createdAt" filters={filters} dispatch={dispatch}/>
            <div className="lr-post">Posting</div>
          </div>
          {flat.map(a => (
            <ListRow
              key={a.id}
              app={a}
              onOpen={(id) => navigate(`/app/${id}`)}
              onStageChange={(id, stage) => dispatch({type: "MOVE_STAGE", id, stage})}
            />
          ))}
          {flat.length === 0 && (
            <div className="list-empty">
              {boardScope.length === 0 ? "No applications yet. Start one from New application." : "No applications match the current filters."}
            </div>
          )}
        </div>

      <hr className="divider"/>
      <div className="row between">
        <span className="foot-meta">last sync {fmtTime(state.settings.lastSync)} · {state.applications.length} applications · stored locally</span>
        <a className="foot-meta" href="#" onClick={(e)=>{e.preventDefault(); navigate("/logs");}} style={{color:"var(--accent-deep)", textDecoration:"none"}}>View change log →</a>
      </div>
    </main>
  );
};

Object.assign(window, {BoardPage, STAGES, COMPANY_STAGE_LABEL, CompanyMetaRow, RoleTypePicker});
