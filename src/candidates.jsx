// Candidate page: scraped postings waiting to be reviewed and drafted
// (server/routes/candidates.mjs). The list lives on `state.candidates`, polled
// by the App root. "Review & draft" opens #/candidates/:id, which runs the
// Review & draft screen for that candidate (wizard.jsx).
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

// Role buckets (finer than roleType): the five the user tracks.
const ROLE_BUCKETS = [
  {key:"pm",   label:"Product Manager"},
  {key:"spm",  label:"Senior PM"},
  {key:"aipm", label:"AI PM"},
  {key:"ds",   label:"Deployment Strategist"},
  {key:"fde",  label:"Forward Deployed Engineer"},
];
function candBucket(c){
  const rt = roleTypeOf(c), t = (c.title || "").toLowerCase();
  if (rt === "ds"  || /deployment strateg/.test(t)) return "ds";
  if (rt === "fde" || /forward deployed/.test(t))   return "fde";
  if (/\b(ai|ml|machine learning|gen ?ai|llm|genai)\b/.test(t)) return "aipm";
  if (/\b(senior|sr\.?|lead|principal|staff|head|director|group|vp|chief)\b/.test(t)) return "spm";
  return "pm";
}
const candCity = (loc) => ((loc || "").split("·")[0].split(",")[0] || "").trim();
const candHQ   = (hq)  => (hq || "").trim();
function postedDays(p){
  const s = (p || "").toLowerCase();
  const m = s.match(/(\d+)\s*(hour|day|week|month|yr|year)/);
  if (m){ const n=+m[1], u=m[2]; return u[0]==="h"?0:u[0]==="d"?n:u[0]==="w"?n*7:u[0]==="m"?n*30:n*365; }
  if (/today|just now|hour|minute/.test(s)) return 0;
  if (/yesterday/.test(s)) return 1;
  return null;
}
const POSTED_BUCKETS=[{key:"d1",label:"Past 24h",max:1},{key:"d7",label:"Past week",max:7},{key:"d30",label:"Past month",max:30},{key:"old",label:"Older",max:1e9}];
function postedBucket(p){ const d=postedDays(p); if(d==null)return null; for(const b of POSTED_BUCKETS){ if(d<=b.max) return b.key; } return "old"; }
const FOUNDED_BUCKETS=[{key:"2020s",label:"2020+",lo:2020},{key:"2010s",label:"2010s",lo:2010},{key:"2000s",label:"2000s",lo:2000},{key:"pre2000",label:"Before 2000",lo:0}];
function foundedBucket(y){ if(!y)return null; for(const b of FOUNDED_BUCKETS){ if(y>=b.lo) return b.key; } return "pre2000"; }

const FilterSelect = ({label, value, onChange, options}) => (
  <label className={`cand-fchip ${value!=="all"?"on":""}`} title={label}>
    <span className="cand-fchip-l">{label}</span>
    <select value={value} onChange={e=>onChange(e.target.value)} disabled={!options.length} aria-label={label}>
      <option value="all">{options.length ? "All" : "—"}</option>
      {options.map(o => <option key={o.key} value={o.key}>{o.label}{o.count!=null?` (${o.count})`:""}</option>)}
    </select>
  </label>
);

const CandidatesPage = ({state, dispatch, navigate, addToast}) => {
  const all = state.candidates || [];
  const [query, setQuery] = useStateK("");
  const [bucket, setBucket] = useStateK("all");
  const CLEAR = {location:"all", posted:"all", size:"all", hq:"all", founded:"all"};
  const [fx, setFx] = useStateK(CLEAR);
  const setF = (k,v) => setFx(p => ({...p, [k]: v}));
  const [sort, setSort] = useStateK(() => { try { return localStorage.getItem("workos.candSort") || "new"; } catch { return "new"; } });
  const pickSort = (v) => { setSort(v); try { localStorage.setItem("workos.candSort", v); } catch {} };

  const searched = useMemoK(() => {
    const q = query.trim().toLowerCase();
    return q ? all.filter(c => `${c.title} ${c.company} ${c.location} ${c.companyHQ||""}`.toLowerCase().includes(q)) : all;
  }, [all, query]);

  const opts = useMemoK(() => {
    const tally = (fn) => { const m=new Map(); for(const c of searched){ const k=fn(c); if(k) m.set(k,(m.get(k)||0)+1);} return [...m.entries()].sort((a,b)=>b[1]-a[1]); };
    const fromBuckets = (defs, fn) => { const t=tally(fn); return defs.filter(b=>t.some(([k])=>k===b.key)).map(b=>({key:b.key,label:b.label,count:(t.find(([k])=>k===b.key)||[])[1]})); };
    return {
      loc: tally(c=>candCity(c.location)).map(([k,n])=>({key:k,label:k,count:n})),
      hq:  tally(c=>candHQ(c.companyHQ)).map(([k,n])=>({key:k,label:k,count:n})),
      sz:  tally(c=>headcountBand(c.companyHeadcount)).map(([k,n])=>({key:k,label:k,count:n})),
      posted:  fromBuckets(POSTED_BUCKETS, c=>postedBucket(c.posted)),
      founded: fromBuckets(FOUNDED_BUCKETS, c=>foundedBucket(c.companyFounded)),
    };
  }, [searched]);

  const matchFx = (c) =>
    (fx.location==="all" || candCity(c.location)===fx.location) &&
    (fx.hq==="all"       || candHQ(c.companyHQ)===fx.hq) &&
    (fx.size==="all"     || headcountBand(c.companyHeadcount)===fx.size) &&
    (fx.posted==="all"   || postedBucket(c.posted)===fx.posted) &&
    (fx.founded==="all"  || foundedBucket(c.companyFounded)===fx.founded);
  const afterFx = useMemoK(() => searched.filter(matchFx), [searched, fx]);
  const counts = useMemoK(() => { const m={all:afterFx.length}; for(const c of afterFx){ const k=candBucket(c); m[k]=(m[k]||0)+1; } return m; }, [afterFx]);
  const filtered = bucket==="all" ? afterFx : afterFx.filter(c => candBucket(c)===bucket);
  // A candidate counts as "scored" for sorting only when the card shows a fit
  // chip (a current brief with a fit). Everything else — unscored, stale or
  // failed — sorts to the bottom, so "Best fit" stays sane.
  const scoreRank = (x) => (x.briefState === "done" && typeof x.fit === "number") ? x.fit : -1;
  const visible = sort==="fit" ? filtered.slice().sort((a,b)=>scoreRank(b)-scoreRank(a)) : filtered;
  const activeFx = Object.values(fx).filter(v=>v!=="all").length;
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
      <div className="row cand-head-top">
        <div className="filter-search-wrap cand-search">
          <Icon name="search" size={12}/>
          <input type="search" className="filter-search" placeholder="Search role / company / location" value={query} onChange={e => setQuery(e.target.value)}/>
        </div>
        <div className="list-filters compact" role="tablist" aria-label="Role">
          <button role="tab" aria-selected={bucket==="all"} className={bucket==="all"?"active":""} onClick={()=>setBucket("all")}>All roles<span className="count">{counts.all||0}</span></button>
          {ROLE_BUCKETS.map(o => (
            <button key={o.key} role="tab" aria-selected={bucket===o.key} className={bucket===o.key?"active":""} onClick={()=>setBucket(o.key)}>
              {o.label}<span className="count">{counts[o.key]||0}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="row cand-filters-row">
        <div className="cand-filters">
          <FilterSelect label="Location" value={fx.location} onChange={v=>setF("location",v)} options={opts.loc}/>
          <FilterSelect label="Posted"   value={fx.posted}   onChange={v=>setF("posted",v)}   options={opts.posted}/>
          <FilterSelect label="Size"     value={fx.size}     onChange={v=>setF("size",v)}     options={opts.sz}/>
          <FilterSelect label="HQ"       value={fx.hq}       onChange={v=>setF("hq",v)}       options={opts.hq}/>
          <FilterSelect label="Founded"  value={fx.founded}  onChange={v=>setF("founded",v)}  options={opts.founded}/>
          {activeFx>0 && <button className="btn btn-ghost btn-sm cand-clear" onClick={()=>setFx(CLEAR)}>Clear ({activeFx})</button>}
        </div>
        <div className="list-filters compact cand-sort" role="tablist" aria-label="Sort candidates">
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
                    {headcountBand(c.companyHeadcount) && <span className="co-chip co-chip-quiet" title={`~${c.companyHeadcount} employees`}>{headcountBand(c.companyHeadcount)}</span>}
                    {c.companyFounded && <span className="co-chip co-chip-quiet" title="Year founded">est. {c.companyFounded}</span>}
                    {c.remoteOk && <span className="co-chip co-chip-remote">Remote</span>}
                    <span className="co-chip co-chip-quiet" title={c.url}>{candShortUrl(c.url)}</span>
                  </div>
                  {c.briefState === "running" && <div className="scrape-row-brief"><Icon name="refresh" size={11} className="spin"/> Reading the job and scoring fit…</div>}
                  {c.briefState === "done" && typeof c.fit === "number" && (
                    <div className="cand-fit" title={c.fitSummary || ""}>
                      <span className={`cand-fit-score ${fitTone(c.fitVerdict)}`}>Fit {c.fit}</span>
                      <span className="cand-fit-verdict">{c.fitVerdict}</span>
                      {c.fitSummary && <span className="cand-fit-why">{c.fitSummary}</span>}
                    </div>
                  )}
                  {c.briefState === "failed" && <div className="scrape-row-brief failed">The job read failed: re-read on the next step</div>}
                  {!c.briefState && <div className="scrape-row-brief">Not read yet: open it to score the fit</div>}
                  {c.watchCount > 0 && <div className="scrape-row-brief failed" title="From the web lookup: open the candidate to read them">{c.watchCount} thing{c.watchCount === 1 ? "" : "s"} worth knowing about the company</div>}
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
              : "No candidates match these filters."}
          </div>
        </div>
      )}
    </main>
  );
};

Object.assign(window, {CandidatesPage});
