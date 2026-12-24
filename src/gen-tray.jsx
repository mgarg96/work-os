// Generation progress tray — a docked panel (bottom-right) that surfaces every
// background CV/CL generation. Driven entirely by apps carrying a genStatus
// (queued | running | failed); see isActiveGen in data.jsx. The board hides
// these apps until they finish, at which point the App-root poller swaps in the
// real card and the row disappears from here.
const { useState: useStateG } = React;

const GEN_STEP_LABELS = {
  "queued":         "Queued…",
  "positioning":    "Step 1 · Reading the job…",
  "drafting-cl":    "Starting…",
  "drafting-cv":    "Step 2 · Deciding the pitch, writing the CV…",
  "assembling-cv":  "Assembling CV…",
  "reviewing-cv":   "Step 3 · Screen review…",
  "refining-about": "Step 3 · Refining the About with Gemini…",
  "evaluating-fit": "Evaluating fit…",
};

const GenerationTray = ({state, dispatch, addToast, navigate}) => {
  const [collapsed, setCollapsed] = useStateG(false);
  const [busy, setBusy] = useStateG({});   // appId → true while a button is in-flight

  const runs = state.applications.filter(isActiveGen);
  if (runs.length === 0) return null;

  const activeCount = runs.filter(r => r.genStatus?.state !== "failed").length;
  const failedCount = runs.length - activeCount;

  const setBusyFor = (id, v) => setBusy(b => ({...b, [id]: v}));

  const retry = async (appId) => {
    setBusyFor(appId, true);
    try {
      const res = await apiFetch(`/generations/${appId}/retry`, {method: "POST"});
      dispatch({type: "START_GEN", app: res.app});   // flips genStatus → running, restarts poller
    } catch (e) {
      addToast && addToast("Retry failed — " + (e?.serverError?.error || e?.message || "error"));
    } finally {
      setBusyFor(appId, false);
    }
  };

  const dismiss = async (appId) => {
    setBusyFor(appId, true);
    try {
      await apiFetch(`/generations/${appId}/dismiss`, {method: "POST"});
      dispatch({type: "DISMISS_GEN", id: appId});
    } catch (e) {
      addToast && addToast("Dismiss failed — " + (e?.serverError?.error || e?.message || "error"));
      setBusyFor(appId, false);
    }
  };

  return (
    <div className="gen-tray">
      <button className="gen-tray-header" onClick={() => setCollapsed(c => !c)}>
        {activeCount > 0
          ? <Icon name="sparkle" size={13} className="spin"/>
          : <Icon name="x" size={13}/>}
        <span className="gen-tray-title">
          {activeCount > 0 ? `Generating (${activeCount})` : `Generation`}
          {failedCount > 0 && <span className="gen-tray-failed-pill">{failedCount} failed</span>}
        </span>
        <Icon name="chevronDown" size={14} style={{transform: collapsed ? "rotate(180deg)" : "none", marginLeft: "auto"}}/>
      </button>

      {!collapsed && (
        <div className="gen-tray-body">
          {runs.map(r => {
            const gs = r.genStatus || {};
            const failed = gs.state === "failed";
            const pct = Math.round((gs.progress || 0) * 100);
            return (
              <div key={r.id} className={`gen-row ${failed ? "failed" : ""}`}>
                <div className="gen-row-top">
                  <div className="gen-row-id gen-row-open" role="link" tabIndex={0} title="Open the application: the CV appears there as soon as it is ready"
                    onClick={() => navigate && navigate(`/app/${r.id}`)}
                    onKeyDown={(e) => { if (e.key === "Enter") navigate && navigate(`/app/${r.id}`); }}>
                    <span className="gen-row-company">{r.company}</span>
                    <span className="gen-row-role">{r.role}</span>
                  </div>
                  {!failed && <span className="gen-row-pct">{pct}%</span>}
                </div>

                {failed ? (
                  <>
                    <div className="gen-row-error" title={gs.error || ""}>
                      <Icon name="x" size={11}/> {gs.error || "Generation failed"}
                    </div>
                    <div className="gen-row-actions">
                      <button className="btn btn-sm btn-primary" disabled={busy[r.id]} onClick={() => retry(r.id)}>
                        <Icon name="refresh" size={12}/> Retry
                      </button>
                      <button className="btn btn-sm btn-ghost" disabled={busy[r.id]} onClick={() => dismiss(r.id)}>
                        Dismiss
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="gen-progress"><div className="gen-progress-bar" style={{width: pct + "%"}}/></div>
                    <div className="gen-step">{GEN_STEP_LABELS[gs.stage] || "Working…"}</div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
