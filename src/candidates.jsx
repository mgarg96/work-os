// Candidate page: scraped postings waiting to be reviewed and drafted
// (server/routes/candidates.mjs). The list lives on `state.candidates`, polled
// by the App root. "Review & draft" opens #/candidates/:id, which runs the
// wizard's confirm → positioning/context → draft steps for that candidate.
const { useState: useStateK, useMemo: useMemoK } = React;

const candShortUrl = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/$/, ""); } catch { return u || ""; } };

// "today, 10:42" / "yesterday, 18:05" / "14 Dec, 09:30", plus "(3h ago)".
function candAddedAt(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const time = d.toLocaleTimeString("en-GB", {hour: "2-digit", minute: "2-digit"});
  const day0 = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((day0(new Date()) - day0(d)) / 86400000);
  const day = diffDays === 0 ? "today" : diffDays === 1 ? "yesterday"
    : d.toLocaleDateString("en-GB", {day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? {year: "numeric"} : {})});
  const recent = Date.now() - d.getTime() < 7 * 86400000;
  return `${day}, ${time}${recent ? ` (${fmtRelative(iso)})` : ""}`;
}

const CandidatesPage = ({state, dispatch, navigate, addToast}) => {
  const all = state.candidates || [];
  const [query, setQuery] = useStateK("");
  const [roleType, setRoleType] = useStateK("all");

  const searched = useMemoK(() => {
    const q = query.trim().toLowerCase();
    return q ? all.filter(c => `${c.title} ${c.company} ${c.location}`.toLowerCase().includes(q)) : all;
  }, [all, query]);
  const counts = useMemoK(() => {
    const m = {all: searched.length};
    for (const c of searched) { const k = roleTypeOf(c); m[k] = (m[k] || 0) + 1; }
    return m;
  }, [searched]);
  const [sort, setSort] = useStateK(() => { try { return localStorage.getItem("workos.candSort") || "new"; } catch { return "new"; } });
  const pickSort = (v) => { setSort(v); try { localStorage.setItem("workos.candSort", v); } catch {} };
  const filtered = roleType === "all" ? searched : searched.filter(c => roleTypeOf(c) === roleType);
  // "Best fit": scored candidates first, highest score on top; unscored keep their order below.
  const visible = sort === "fit"
    ? filtered.slice().sort((a, b) => (b.fit ?? -1) - (a.fit ?? -1))
    : filtered;
  const fitTone = (v) => v === "Strong" || v === "Good" ? "good" : v === "Decent" ? "mid" : "low";

  const dismiss = async (c) => {
    dispatch({type: "REMOVE_CANDIDATE", id: c.id});   // optimistic; the poll re-syncs
    try {
      await apiFetch(`/candidates/${c.id}`, {method: "DELETE"});
      addToast?.(`Deleted ${c.company ? c.company + " — " : ""}${c.title || "candidate"}. Restore it from the Change log.`);
    } catch (e) { addToast?.(`Couldn't delete: ${e.message || e}`); }
  };

  return (
    <main className="main wide board-page">
      <div className="row" style={{gap: 12, margin: "0 0 var(--s-4)", flexWrap: "wrap", alignItems: "center"}}>
        <div className="filter-search-wrap" style={{margin: 0, minWidth: 260}}>
          <Icon name="search" size={12}/>
          <input type="search" className="filter-search" placeholder="Search role / company / location" value={query} onChange={e => setQuery(e.target.value)}/>
        </div>
        <div className="list-filters compact" role="tablist" aria-label="Candidate role type">
          {[{key: "all", label: "All roles"}, ...ROLE_TYPE_OPTIONS].map(o => (
            <button key={o.key} role="tab" aria-selected={roleType === o.key} className={roleType === o.key ? "active" : ""} onClick={() => setRoleType(o.key)}>
              {o.label}<span className="count">{counts[o.key] || 0}</span>
            </button>
          ))}
        </div>
        <div className="list-filters compact" role="tablist" aria-label="Sort candidates" style={{marginLeft: "auto"}}>
          <button role="tab" aria-selected={sort === "new"} className={sort === "new" ? "active" : ""} onClick={() => pickSort("new")}>Newest</button>
          <button role="tab" aria-selected={sort === "fit"} className={sort === "fit" ? "active" : ""} onClick={() => pickSort("fit")}>Best fit</button>
        </div>
      </div>

      {visible.length > 0 ? (
        <div className="scrape-queue" style={{marginTop: 0}}>
          {visible.map(c => {
            const rt = roleTypeOf(c);
            const rto = ROLE_TYPE_OPTIONS.find(o => o.key === rt);
            return (
              <div key={c.id} className="scrape-row done" style={{cursor: "pointer"}} onClick={() => navigate(`/candidates/${c.id}`)}>
                <div className="scrape-row-main">
                  <div className="scrape-row-title">{c.title || "Untitled role"}</div>
                  <div className="scrape-row-sub">{[c.company, c.location, c.salary, c.posted && `posted ${c.posted}`].filter(Boolean).join(" · ")}</div>
                  {c.createdAt && (
                    <div className="cand-added" title={new Date(c.createdAt).toLocaleString()}>
                      <Icon name="history" size={11}/> Added {candAddedAt(c.createdAt)}
                    </div>
                  )}
                  <div className="co-meta-row">
                    <span className={`co-chip co-chip-role-${rt}`} title={`Role type: ${rto.label}`}>{rto.label}</span>
                    {c.companyStage && <span className={`co-chip co-chip-${c.companyStage}`}>{COMPANY_STAGE_LABEL[c.companyStage] || c.companyStage}</span>}
                    {c.remoteOk && <span className="co-chip co-chip-remote">Remote</span>}
                    <span className="co-chip co-chip-quiet" title={c.url}>{candShortUrl(c.url)}</span>
                  </div>
                  {c.briefState === "running" && <div className="scrape-row-brief"><Icon name="refresh" size={11} className="spin"/> Scoring fit and preparing positioning options…</div>}
                  {c.briefState === "done" && typeof c.fit === "number" && (
                    <div className="cand-fit" title={c.fitSummary || ""}>
                      <span className={`cand-fit-score ${fitTone(c.fitVerdict)}`}>Fit {c.fit}</span>
                      <span className="cand-fit-verdict">{c.fitVerdict}</span>
                      {c.fitSummary && <span className="cand-fit-why">{c.fitSummary}</span>}
                    </div>
                  )}
                  {c.briefState === "failed" && <div className="scrape-row-brief failed">Fit score and positioning options failed: re-read on the next step</div>}
                  {!c.briefState && <div className="scrape-row-brief">Not scored yet: open it to score fit and prepare positioning options</div>}
                </div>
                <div className="scrape-row-actions" onClick={e => e.stopPropagation()}>
                  <button className="btn btn-primary btn-sm" onClick={() => navigate(`/candidates/${c.id}`)}>Review &amp; draft <Icon name="arrowRight" size={11}/></button>
                  <button className="btn btn-danger btn-sm" title="Delete this candidate (you can restore it from the Change log)" aria-label={`Delete ${c.title || "candidate"}`} onClick={() => dismiss(c)}>
                    <Icon name="trash" size={12}/> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card" style={{padding: 32, textAlign: "center", background: "var(--paper-2)", boxShadow: "none"}}>
          <div className="muted">
            {all.length === 0
              ? "No candidates. Paste job links on New application; finished scrapes land here."
              : "No candidates match this search."}
          </div>
        </div>
      )}
    </main>
  );
};

Object.assign(window, {CandidatesPage});
