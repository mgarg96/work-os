// Paste-job wizard: URL → confirm scrape → confirm context → generate.
const { useState: useStateW, useEffect: useEffectW, useRef: useRefW } = React;

// Fake "scraped" job — keyed off the URL but mostly canned.
function fakeScrape(url) {
  return {
    title: "Senior Product Engineer",
    company: "Mercury",
    companyMeta: "Series C · Banking for startups",
    location: "Remote (Americas) · or NYC HQ",
    salary: "$200–250k + equity",
    type: "Full-time · Senior",
    posted: "2 days ago",
    source: "LinkedIn",
    url,
    description: `Mercury is looking for a senior product engineer who lives at the design–code boundary. You will own surfaces shoulder-to-shoulder with our product designers, ship into a near-zero-defect bar, and have outsized impact on what banking software feels like for our 200,000 customers.

You will spend most of your time in TypeScript and React, with regular detours into Rails and Postgres. You will write copy. You will run polish weeks. You will care, in writing, about kerning.

What we are looking for:
— 6+ years shipping production frontend code in TypeScript.
— A real portfolio — links to work you have personally shipped.
— Experience inside a design system, not just downstream of one.
— Strong written communication. We are mostly async.

Bonus: prior fintech, prior IC-only career, prior comfort working in a four-time-zone team.`,
    requirements: [
      "6+ years TypeScript / React in production",
      "Hands-on portfolio you can talk through",
      "Design system experience (owned, not just used)",
      "Strong async writing",
    ],
    tags: ["Remote", "Senior", "Fintech", "Series C", "$200k+"],
  };
}


// With `candidateId` (route #/candidates/:id) the page skips the paste queue:
// it loads that saved candidate into the review step, and drafting it turns it
// into an application and returns to the Candidate list.
const WizardPage = ({state, dispatch, navigate, params, candidateId = null, addToast}) => {
  const initialUrl = params.url || "";
  const [step, setStep] = useStateW(1);                     // 1 = scrape queue; 2 = review & draft (one screen)
  const [pasteUrl, setPasteUrl] = useStateW("");            // the queue paste-box input
  const [dupNotice, setDupNotice] = useStateW(null);        // {url, message, duplicate} — server refused a duplicate job
  const [queueError, setQueueError] = useStateW(null);      // {url, message} — paste never reached the server (e.g. server down)
  const [scrapes, setScrapes] = useStateW([]);              // queue items from GET /api/scrapes
  const [reviewingScrapeId, setReviewingScrapeId] = useStateW(null); // dismissed once drafted
  const [url, setUrl] = useStateW("");                      // url of the posting under review
  const [scraping, setScraping] = useStateW(false);
  const [scrapeStage, setScrapeStage] = useStateW("");      // "scraping" | "extracting" (manual extract)
  const [scrapeError, setScrapeError] = useStateW(null);    // {message, kind, field?, rawTextHead?}
  const [errorPhase, setErrorPhase] = useStateW(null);      // "scrape" | "generate" | null
  const [needsManual, setNeedsManual] = useStateW(false);
  const [manualText, setManualText] = useStateW("");
  const [job, setJob] = useStateW(null);
  const [fetchSource, setFetchSource] = useStateW("playwright");
  const [context, setContext] = useStateW({
    experience: state.profile.experience.map(e => e.id),
    education: state.profile.education.map(e => e.id),
    projects: state.profile.projects.map(p => p.id),
    skills: Object.keys(state.profile.skills),
    notes: true,
  });
  // The page can mount before the saved profile has loaded (a refresh on this
  // screen): the defaults above would then hold placeholder ids and silently
  // leave real employers or projects out. Reset to "everything" whenever the
  // profile's own ids change.
  const profileSig = [state.profile.experience, state.profile.education, state.profile.projects].map(l => l.map(x => x.id).join(",")).join("|") + "|" + Object.keys(state.profile.skills).join(",");
  const profileSigRef = useRefW(profileSig);
  useEffectW(() => {
    if (profileSigRef.current === profileSig) return;
    profileSigRef.current = profileSig;
    setContext(c => ({
      ...c,
      experience: state.profile.experience.map(e => e.id),
      education: state.profile.education.map(e => e.id),
      projects: state.profile.projects.map(p => p.id),
      skills: Object.keys(state.profile.skills),
    }));
    // eslint-disable-next-line
  }, [profileSig]);

  // Which positioning options the user picked: an array of indices. Several
  // angles can be combined; the drafter blends them. [] = none chosen yet /
  // use my own (positioningNotes).
  const [angles, setAngles] = useStateW([]);
  const toggleAngle = (i) => setAngles(a => a.includes(i) ? a.filter(x => x !== i) : [...a, i]);
  const [positioningNotes, setPositioningNotes] = useStateW("");
  // Positioning brief (Auto): built server-side right after the scrape and
  // attached to that scrape job (server/brief.mjs). {state, brief?, error?}
  const [brief, setBrief] = useStateW({ state: "idle" });
  const [briefJobId, setBriefJobId] = useStateW(null);
  const [skipCvTailoring, setSkipCvTailoring] = useStateW(false);
  const [generating, setGenerating] = useStateW(false);
  const fileInputRef = useRefW(null);

  // If a URL was pre-filled by the board's paste bar, drop it into the queue.
  useEffectW(() => {
    if (initialUrl && !candidateId) addToQueue(initialUrl);
    // eslint-disable-next-line
  }, []);

  // Candidate mode: load the saved posting + positioning options.
  const [candidateMissing, setCandidateMissing] = useStateW(false);
  useEffectW(() => {
    if (!candidateId) return;
    apiFetch(`/candidates/${candidateId}`).then(c => {
      setJob(c.posting);
      setFetchSource(c.fetchSource || "playwright");
      setBrief(c.brief || { state: "running", startedAt: Date.now() });
      setBriefJobId(null);
      // Positioning options are built on first open (not at scrape time):
      // ask the server to make sure they exist and are current. The poll
      // below picks them up when ready.
      apiFetch(`/candidates/${candidateId}/ensure-brief`, {method: "POST"})
        .then(r => { if (r.brief) setBrief(r.brief); })
        .catch(() => setBrief(b => (b.state === "running" && !c.brief) ? { state: "idle" } : b));
      setAngles([]); setPositioningNotes("");
      setUrl(c.url);
      setStep(2);
    }).catch(() => setCandidateMissing(true));
    // eslint-disable-next-line
  }, [candidateId]);
  const backToList = () => (candidateId ? navigate("/candidates") : setStep(1));

  // While the queue screen is up, poll the server for the live scrape list.
  // This also rehydrates the queue after a browser refresh (the jobs keep
  // running server-side). Generation, not this, owns the post-draft tray.
  const refreshScrapes = async () => {
    try { const { scrapes } = await apiFetch("/scrapes"); setScrapes(scrapes || []); } catch {}
  };
  useEffectW(() => {
    if (step !== 1 || candidateId) return;
    refreshScrapes();
    const t = setInterval(refreshScrapes, 700);
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [step]);

  // Fire a scrape and let it run in the background; the poller renders progress.
  const addToQueue = async (u) => {
    const clean = (u || "").trim();
    if (!clean) return;
    setPasteUrl("");
    setDupNotice(null);
    setQueueError(null);
    try {
      await apiFetch("/scrape", { method: "POST", body: { url: clean } });
      refreshScrapes();
    } catch (e) {
      // 409 = this job already has an application (any stage) or a queue row.
      // Blocked outright; tell the user where the existing one lives.
      if (e.status === 409 && e.serverError?.duplicate) {
        setDupNotice({ url: clean, message: e.serverError.error, duplicate: e.serverError.duplicate });
      } else {
        // No job was created, so nothing will show up in the queue: say so
        // instead of failing silently (typically the server isn't running).
        setQueueError({ url: clean, message: e.serverError?.error || "Couldn't reach the app server. Is it running (npm run dev)?" });
      }
    }
  };

  const addFileToQueue = async (file) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiFetch("/scrape/file", { method: "POST", body: fd });
      refreshScrapes();
    } catch (e) { /* ignore — file errors are rare and synchronous */ }
    finally { if (fileInputRef.current) fileInputRef.current.value = ""; }
  };

  const dismissScrape = async (id) => {
    setScrapes(s => s.filter(x => x.id !== id));   // optimistic
    try { await apiFetch(`/scrapes/${id}/dismiss`, { method: "POST" }); } catch {}
    refreshScrapes();
  };

  // Open a completed scrape in the confirm → context → draft flow.
  const reviewScrape = async (item) => {
    try {
      const j = await apiFetch(`/jobs/${item.id}`);
      setJob(j.result.posting);
      setFetchSource(j.result.fetchSource || "playwright");
      setBrief(j.brief || { state: "idle" });
      setBriefJobId(item.id);
      setAngles([]); setPositioningNotes("");
      setUrl(item.url);
      setReviewingScrapeId(item.id);
      setScrapeError(null); setErrorPhase(null); setNeedsManual(false);
      setStep(2);
    } catch (e) { /* item likely gone; the poll will reconcile */ }
  };

  const retryScrape = async (item) => {
    await dismissScrape(item.id);
    addToQueue(item.url);
  };

  // Failed item → drop it and continue via manual paste for the same URL.
  const pasteJdForScrape = (item) => {
    dismissScrape(item.id);
    setUrl(item.url);
    setJob(null);
    setBrief({ state: "idle" }); setBriefJobId(null); setAngles([]); setPositioningNotes("");
    setReviewingScrapeId(null);
    setNeedsManual(true);
    setScrapeError({ message: "Paste the JD below.", kind: "InsufficientContent" });
    setErrorPhase(null);
    setStep(2);
  };

  const pollJob = async (jobId) => {
    while (true) {
      await new Promise(r => setTimeout(r, 600));
      let j; try { j = await apiFetch(`/jobs/${jobId}`); } catch (e) { throw e; }
      if (j.stage === "scraping" || j.stage === "extracting") {
        setScrapeStage(j.stage);
        continue;
      }
      if (j.stage === "complete")  return j;
      if (j.stage === "failed") {
        const err = new Error(j.error || "scrape failed");
        err.kind = j.errorKind || "Error";
        err.fetched = j.fetched;
        throw err;
      }
    }
  };

  // Manual paste (and the failed-item "Paste JD" path): one quick extraction,
  // blocking with a spinner on step 2. On success drops into the confirm flow.
  const doManualScrape = async () => {
    if (!manualText.trim() || !url) return;
    setScraping(true); setScrapeError(null); setScrapeStage("extracting");
    try {
      const { jobId } = await apiFetch("/scrape/manual", {method: "POST", body: {url, rawText: manualText}});
      const done = await pollJob(jobId);
      // Finished postings are saved as candidates: continue there.
      if (done.result.candidateId) { navigate(`/candidates/${done.result.candidateId}`); return; }
      setJob(done.result.posting); setFetchSource(done.result.fetchSource || "manual-paste");
      setBrief(done.brief || { state: "idle" }); setBriefJobId(jobId); setAngles([]);
      setNeedsManual(false);
    } catch (err) {
      setScrapeError({message: err.serverError?.error || err.message || String(err), kind: err.serverError?.kind || err.kind || "Error"});
    } finally {
      setScraping(false);
    }
  };

  // The brief finishes in the background after the scrape: poll its job
  // while the user is on the review screen.
  useEffectW(() => {
    if (brief.state !== "running" || !candidateId || briefJobId || step !== 2) return;
    const t = setInterval(async () => {
      try { const c = await apiFetch(`/candidates/${candidateId}`); if (c.brief && c.brief.state !== "running") setBrief(c.brief); }
      catch { setBrief({ state: "idle" }); }
    }, 2000);
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [brief.state, candidateId, briefJobId, step]);
  useEffectW(() => {
    if (brief.state !== "running" || !briefJobId || step !== 2) return;
    const t = setInterval(async () => {
      try { const j = await apiFetch(`/jobs/${briefJobId}`); if (j.brief && j.brief.state !== "running") setBrief(j.brief); }
      catch { setBrief({ state: "idle" }); }   // job gone (server restart): the server builds one at draft time
    }, 2000);
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [brief.state, briefJobId, step]);

  // "Re-read JD": rebuild from the posting as edited on step 2 and the
  // employers currently checked.
  const rereadBrief = async (postingOverride) => {
    setBriefJobId(null);
    setAngles([]);
    setBrief({ state: "running", startedAt: Date.now() });
    try {
      const res = await apiFetch(candidateId ? `/candidates/${candidateId}/brief` : "/brief", { method: "POST", body: { posting: postingOverride || job, experience: context.experience } });
      setBrief({ state: "done", brief: res.brief });
    } catch (e) {
      setBrief({ state: "failed", error: e.serverError?.error || e.message || String(e) });
    }
  };

  const startGenerate = async () => {
    setScrapeError(null);
    setErrorPhase(null);
    setGenerating(true);
    try {
      // The server persists a placeholder application + empty docs synchronously
      // and runs the LLM pipeline in the background. We do NOT poll here — the
      // App-root poller owns progress now, so the run survives navigation.
      const res = await apiFetch("/generate", {
        method: "POST",
        body: {
          posting: job,
          contextMask: {
            ...context,
            positioning: "brief",
            positioningNotes: positioningNotes.trim() || undefined,
            // Not ready yet (own instructions only)? The server builds one.
            brief: brief.state === "done" ? { ...brief.brief, selected: anglesToSelected(angles) } : undefined,
            skipCvTailoring,
          },
          fetchSource,
          candidateId: candidateId || undefined,
        },
      });
      // Drop the placeholder into the progress tray and head back to the board
      // so the user can immediately start another application.
      dispatch({type: "START_GEN", app: res.app});
      // This posting has become an application — take it off the scrape queue.
      if (reviewingScrapeId) { apiFetch(`/scrapes/${reviewingScrapeId}/dismiss`, {method: "POST"}).catch(() => {}); }
      // From the Candidate page: back to the list for the next one.
      if (candidateId) { dispatch({type: "REMOVE_CANDIDATE", id: candidateId}); navigate("/candidates"); }
      else navigate("/board");
    } catch (err) {
      setGenerating(false);
      const serverMsg = err.serverError?.error || err.message || String(err);
      setScrapeError({
        message: serverMsg,
        kind: err.kind || "Error",
        field: err.serverError?.field,
      });
      setErrorPhase("generate");
      setStep(2);
    }
  };

  // Delete from the review screen (same as the card's Delete; restorable).
  const deleteCandidate = async () => {
    try {
      await apiFetch(`/candidates/${candidateId}`, {method: "DELETE"});
      dispatch({type: "REMOVE_CANDIDATE", id: candidateId});
      addToast?.(`Deleted ${job?.company ? job.company + ": " : ""}${job?.title || "candidate"}. Restore it from the Change log.`);
      navigate("/candidates");
    } catch (e) { addToast?.(`Couldn't delete: ${e.message || e}`); }
  };

  // Candidate mode, before the candidate has loaded (or if it's gone).
  if (candidateId && step === 1) {
    return (
      <div className="wizard-shell">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate("/candidates")} style={{marginBottom:24, marginLeft: -8}}>
          <Icon name="arrowRight" size={12} style={{transform:"rotate(180deg)"}}/> Back to candidates
        </button>
        <div className="card" style={{padding: 32, textAlign: "center"}}>
          <div className="muted">{candidateMissing ? "This candidate no longer exists: it was drafted or dismissed." : "Loading…"}</div>
        </div>
      </div>
    );
  }

  // ---- STEP 1: Scrape queue (paste many; each scrapes in the background) ----
  if (step === 1) {
    const stageLabel = (st) => st === "queued" ? "Queued…" : st === "extracting" ? "Extracting posting fields…" : "Scraping posting…";
    const shortUrl = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/$/, ""); } catch { return u || ""; } };
    return (
      <div className="wizard-shell">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate("/board")} style={{marginBottom:24, marginLeft: -8}}>
          <Icon name="arrowRight" size={12} style={{transform:"rotate(180deg)"}}/> Back to board
        </button>
        <h1 className="page-h1 serif" style={{fontSize: 36, lineHeight: "42px"}}>Start applications.</h1>
        <p className="page-sub">Paste a job link — it scrapes in the background while you paste the next. Review and draft each one when it's ready.</p>

        <div className="url-bar">
          <Icon name="link" size={16}/>
          <input
            autoFocus
            placeholder="https://www.linkedin.com/jobs/view/…"
            value={pasteUrl}
            onChange={(e)=>setPasteUrl(e.target.value)}
            onKeyDown={(e)=>{ if (e.key === "Enter" && pasteUrl.trim()) addToQueue(pasteUrl); }}
          />
          <button className="btn btn-primary" disabled={!pasteUrl.trim()} onClick={()=>addToQueue(pasteUrl)}>
            <Icon name="plus" size={12}/> Add to queue
          </button>
        </div>
        {queueError && (
          <div className="card" role="alert" style={{padding: "12px 16px", marginTop: 12, borderColor: "var(--danger-soft)", display: "flex", alignItems: "center", gap: 12}}>
            <div style={{flex: 1, minWidth: 0}}>
              <div style={{color: "var(--danger-deep)", fontWeight: 500}}>Not added</div>
              <div className="muted" style={{fontSize: 13}}>{queueError.message}</div>
              <div className="muted" style={{fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>{queueError.url}</div>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => addToQueue(queueError.url)}>Retry</button>
            <button className="btn btn-ghost btn-sm" aria-label="Dismiss" onClick={() => setQueueError(null)}>
              <Icon name="x" size={12}/>
            </button>
          </div>
        )}
        {dupNotice && (
          <div className="card" role="alert" style={{padding: "12px 16px", marginTop: 12, borderColor: "var(--warning-soft)", display: "flex", alignItems: "center", gap: 12}}>
            <div style={{flex: 1, minWidth: 0}}>
              <div style={{color: "var(--warning-deep)", fontWeight: 500}}>Duplicate — not added</div>
              <div className="muted" style={{fontSize: 13}}>{dupNotice.message}</div>
              <div className="muted" style={{fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>{dupNotice.url}</div>
            </div>
            {dupNotice.duplicate.type === "application" && !dupNotice.duplicate.generating && (
              <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/app/${dupNotice.duplicate.id}`)}>Open it</button>
            )}
            <button className="btn btn-ghost btn-sm" aria-label="Dismiss" onClick={() => setDupNotice(null)}>
              <Icon name="x" size={12}/>
            </button>
          </div>
        )}
        <div className="url-or-file">
          <span className="muted">Or add a local JD file…</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.markdown,.pdf,.docx"
            style={{display:"none"}}
            onChange={(e)=>{ const f = e.target.files?.[0]; if (f) addFileToQueue(f); }}
          />
          <button className="btn btn-secondary btn-sm" onClick={()=>fileInputRef.current?.click()}>
            <Icon name="file" size={12}/> Choose file
          </button>
          <span className="foot-meta">.txt · .md · .pdf · .docx</span>
        </div>

        {(state.candidates || []).length > 0 && (
          <div className="card" style={{padding: "12px 16px", marginTop: 16, display: "flex", alignItems: "center", gap: 12}}>
            <Icon name="checkCircle" size={14}/>
            <div style={{flex: 1, fontSize: 13}}>
              <b>{state.candidates.length}</b> scraped {state.candidates.length === 1 ? "posting is" : "postings are"} ready to review in Candidates. Finished scrapes move there automatically.
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => navigate("/candidates")}>Open Candidates <Icon name="arrowRight" size={11}/></button>
          </div>
        )}

        {scrapes.length > 0 ? (
          <div className="scrape-queue">
            {scrapes.map(item => {
              const failed = item.stage === "failed";
              const done = item.stage === "complete";
              return (
                <div key={item.id} className={`scrape-row ${failed ? "failed" : ""} ${done ? "done" : ""}`}>
                  <div className="scrape-row-main">
                    {done ? (
                      <>
                        <div className="scrape-row-title"><Icon name="checkCircle" size={13}/> {item.title || "Untitled role"}</div>
                        <div className="scrape-row-sub">{[item.company, shortUrl(item.url)].filter(Boolean).join(" · ")}</div>
                        {item.briefState === "running" && <div className="scrape-row-brief"><Icon name="refresh" size={11} className="spin"/> Preparing positioning options…</div>}
                        {item.briefState === "done" && <div className="scrape-row-brief ready"><Icon name="checkCircle" size={11}/> Positioning options ready</div>}
                        {item.briefState === "failed" && <div className="scrape-row-brief failed">Positioning options failed: re-read on the next step</div>}
                      </>
                    ) : failed ? (
                      <>
                        <div className="scrape-row-title err"><Icon name="x" size={13}/> Couldn't read the page</div>
                        <div className="scrape-row-sub">{shortUrl(item.url)}</div>
                      </>
                    ) : (
                      <>
                        <div className="scrape-row-sub mono">{shortUrl(item.url)}</div>
                        <div className="scrape-row-title muted">{stageLabel(item.stage)}</div>
                        <div className="scrape-bar"><div className="scrape-bar-fill"/></div>
                      </>
                    )}
                  </div>
                  <div className="scrape-row-actions">
                    {done && <button className="btn btn-primary btn-sm" onClick={()=>reviewScrape(item)}>Review &amp; draft <Icon name="arrowRight" size={11}/></button>}
                    {failed && <button className="btn btn-secondary btn-sm" onClick={()=>retryScrape(item)}><Icon name="refresh" size={11}/> Retry</button>}
                    {failed && <button className="btn btn-secondary btn-sm" onClick={()=>pasteJdForScrape(item)}>Paste JD</button>}
                    {(done || failed) && <button className="btn btn-ghost btn-sm" title="Remove" onClick={()=>dismissScrape(item.id)}><Icon name="x" size={12}/></button>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card" style={{marginTop: 32, background: "var(--paper-2)", boxShadow:"none"}}>
            <h4>Don't have a URL handy?</h4>
            <p style={{fontSize: 13, color:"var(--ink-2)", margin: 0, lineHeight:"20px"}}>
              Try it with a sample posting:&nbsp;
              <a className="tlink" onClick={(e)=>{e.preventDefault(); addToQueue("https://www.linkedin.com/jobs/view/3993441208");}} href="#">
                Mercury — Senior Product Engineer
              </a>
            </p>
          </div>
        )}

        <p className="helper" style={{marginTop:14}}>
          Up to 3 scrape at once; the rest queue. Postings are fetched and stored locally — nothing is uploaded.
        </p>
      </div>
    );
  }

  // ---- STEP 2: Confirm scraped job ----
  // ---- STEP 2: Review & draft (one screen) ----
  if (step === 2) {
    if (!scraping && job) {
      return <ReviewDraftScreen
        url={url} job={job} setJob={setJob} state={state}
        context={context} setContext={setContext}
        angles={angles} setAngles={setAngles} toggleAngle={toggleAngle}
        positioningNotes={positioningNotes} setPositioningNotes={setPositioningNotes}
        brief={brief} onRereadBrief={rereadBrief}
        skipCvTailoring={skipCvTailoring} setSkipCvTailoring={setSkipCvTailoring}
        startGenerate={startGenerate} generating={generating}
        error={errorPhase === "generate" ? scrapeError : null}
        clearError={() => { setScrapeError(null); setErrorPhase(null); }}
        onBack={backToList} backLabel={candidateId ? "Back to candidates" : "Back to queue"}
        onDelete={candidateId ? deleteCandidate : null}
      />;
    }
    // No posting yet: the page could not be read, so the JD is pasted here.
    return (
      <div className="wizard-shell">
        <button className="btn btn-ghost btn-sm" onClick={backToList} style={{marginBottom:24, marginLeft: -8}}>
          <Icon name="arrowRight" size={12} style={{transform:"rotate(180deg)"}}/> {candidateId ? "Back to candidates" : "Back to queue"}
        </button>
        <h1 className="page-h1 serif" style={{fontSize: 32, lineHeight: "38px"}}>Add the job description</h1>
        <p className="page-sub">For <span className="mono" style={{color:"var(--ink-2)"}}>{url}</span>.</p>

        {scraping && (
          <div className="card" style={{textAlign: "center", padding: 48}}>
            <div className="mono" style={{color: "var(--ink-3)", marginBottom: 12, fontSize: 12}}>
              {scrapeStage === "extracting" ? "Extracting posting fields…" : "Scraping posting…"}
            </div>
            <div style={{height: 4, background: "var(--paper-2)", borderRadius: 2, overflow: "hidden", maxWidth: 280, margin: "0 auto"}}>
              <div style={{height: "100%", background: "var(--accent)", width: "60%", animation: "scrape 1.4s var(--ease-out) infinite"}}/>
            </div>
            <style>{`@keyframes scrape { 0% {transform:translateX(-100%);width:30%} 100% {transform:translateX(280%);width:30%} }`}</style>
          </div>
        )}

        {!scraping && scrapeError && errorPhase !== "generate" && !job && (
          <div className="card" style={{padding: 24, borderColor: "var(--danger-soft)"}}>
            <h4 style={{margin: 0, color: "var(--danger-deep)"}}>
              {needsManual ? "Couldn't read the page" : "Scrape failed"}
            </h4>
            <p style={{fontSize: 13, color: "var(--ink-2)", marginTop: 8, marginBottom: 0}}>
              {needsManual
                ? "LinkedIn / the portal blocked us, or the page didn't have enough content. Paste the JD here and we'll continue from there."
                : scrapeError.message}
            </p>
            {needsManual && (
              <>
                <textarea
                  value={manualText}
                  onChange={(e)=>setManualText(e.target.value)}
                  placeholder="Paste the full job description here…"
                  style={{
                    width: "100%", marginTop: 14, minHeight: 220,
                    padding: 12, fontFamily: "var(--font-sans)", fontSize: 13, lineHeight: "20px",
                    background: "var(--surface-2)", border: "1px solid var(--hairline)",
                    borderRadius: 6, color: "var(--ink)", resize: "vertical",
                  }}
                />
                <div className="row" style={{marginTop: 14, justifyContent: "flex-end", gap: 8}}>
                  <button className="btn btn-secondary" onClick={() => { setNeedsManual(false); setScrapeError(null); setStep(1); }}>
                    Back to queue
                  </button>
                  <button className="btn btn-primary" disabled={!manualText.trim()} onClick={doManualScrape}>
                    Continue with pasted text <Icon name="arrowRight" size={12}/>
                  </button>
                </div>
              </>
            )}
            {!needsManual && (
              <div className="row" style={{marginTop: 14, justifyContent: "flex-end", gap: 8}}>
                <button className="btn btn-secondary" onClick={() => setStep(1)}>Back to queue</button>
                <button className="btn btn-secondary" onClick={() => { setNeedsManual(true); setScrapeError({...scrapeError, message: "Paste the JD below."}); }}>
                  Paste JD instead
                </button>
                <button className="btn btn-primary" onClick={() => { addToQueue(url); setStep(1); }}>Retry scrape</button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
  return null;
};

// ---- Review & draft: one screen ------------------------------------------
// Opened from a candidate (or a finished row in the paste queue). Everything
// needed to draft is on one page: the fit score and what the role asks for on
// the left, the positioning options on the right, and a bar that stays at the
// bottom with the Draft button. Job details and "what is sent" are optional
// and start collapsed. Keys: 1-4 pick an option, Cmd/Ctrl+Enter drafts.
const FIT_DIMS = [
  ["cv_match", "Skills and experience"],
  ["north_star", "Kind of role"],
  ["cultural", "Culture, stage, location"],
  ["red_flags", "Red flags"],
];
const fitToneW = (v) => v === "Strong" || v === "Good" ? "good" : v === "Decent" ? "mid" : "low";

const FitSummary = ({fit}) => {
  const [open, setOpen] = useStateW(false);
  if (!fit || typeof fit.global !== "number") return null;
  const dims = FIT_DIMS.filter(([k]) => fit.dimensions?.[k]);
  return (
    <div className="rd-fit">
      <div className="rd-fit-top">
        <span className={`rd-fit-score ${fitToneW(fit.verdict)}`} aria-label={`Fit score ${fit.global} out of 100`}>{fit.global}</span>
        <div className="rd-fit-text">
          <div className="rd-fit-verdict">{fit.verdict} fit</div>
          {fit.summary && <div className="rd-fit-why">{fit.summary}</div>}
        </div>
      </div>
      {dims.length > 0 && (
        <button type="button" className="rd-link" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          {open ? "Hide the breakdown" : "See the breakdown"}
        </button>
      )}
      {open && (
        <dl className="rd-fit-dims">
          {dims.map(([k, label]) => {
            const d = fit.dimensions[k];
            return (
              <React.Fragment key={k}>
                <dt>{label}<span className="rd-fit-dim-score">{k === "red_flags" ? (d.score ? `${d.score} of 2` : "none") : `${d.score} / 5`}</span></dt>
                <dd>{d.rationale}</dd>
              </React.Fragment>
            );
          })}
        </dl>
      )}
    </div>
  );
};

// Short names for the signal list (server/prompts/product-signals.md).
const SIGNAL_TITLES = {
  outcome: "Outcomes, not output", judgment: "Judgment on what to build", customer: "First-hand customer contact",
  ai: "AI fluency with heft", builder: "Builder and technical depth", systems: "Systems thinking, core value",
  speed: "Speed and adaptation", leadership: "Leading without authority",
};

// What the company does, what the role asks for, the must-haves and the
// signals with the candidate's proof. Read-only.
const BriefAsk = ({b, excluded = () => false}) => (
  <div className="rd-ask">
    <div className="rd-block">
      <div className="label">What the company does</div>
      <div className="rd-text">{b.company.what}</div>
      {b.company.source === "jd+general" && <div className="rd-small">Partly from general knowledge, not the JD: worth a quick check.</div>}
    </div>
    <div className="rd-block">
      <div className="label">What the role asks for</div>
      <div className="rd-text strong">{b.ask.summary}</div>
      {b.ask.mandateQuote && <div className="rd-small rd-quote">"{b.ask.mandateQuote}"</div>}
      <div className="rd-tags">
        {[b.ask.domain, b.ask.userType, b.ask.stage].filter(Boolean).map(t => <span key={t} className="tag">{t}</span>)}
      </div>
    </div>
    <div className="rd-block">
      <div className="label">What decides the screen</div>
      <ol className="rd-list">
        {b.ask.mustHaves.map((m, i) => <li key={i}>{m.need}</li>)}
      </ol>
    </div>
    {(b.ask.signals || []).length > 0 && (
      <div className="rd-block">
        <div className="label">What this reader looks for, and what you can prove</div>
        <ul className="rd-signals">
          {b.ask.signals.map((g, i) => (
            <li key={i}>
              <div className="rd-signal-head">
                <span className="rd-signal-name">{SIGNAL_TITLES[g.id] || g.id}</span>
                <span className={`rd-strength ${g.strength}`}>{g.strength === "gap" ? "gap: no proof yet" : g.strength}</span>
              </div>
              {g.proof
                ? <div className="rd-small">{g.proof.story} · {g.proof.company || g.proof.slug}{excluded(g.proof.slug) ? " (employer unchecked)" : ""}</div>
                : <div className="rd-small">{g.why}</div>}
              {(g.provenAt || []).length > 1 && (
                <div className="rd-signal-span">
                  <span className="rd-span-label">Across</span>
                  {g.provenAt.map(p => (
                    <span key={p.slug} className={`rd-span-chip${excluded(p.slug) ? " off" : ""}`} title={excluded(p.slug) ? "Employer unchecked below" : ""}>{p.company || p.slug}</span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="rd-small">The CV puts the strong ones in the top third and leaves gaps out. To close a gap, add the real story to that employer's context files.</div>
      </div>
    )}
  </div>
);

// Progress / failure line for the fit + positioning call.
// brief: {state: "idle"|"running"|"done"|"failed", brief?, error?, startedAt?}
const BriefStatus = ({brief, anyChosen}) => {
  const running = brief.state === "running";
  const b = brief.state === "done" ? brief.brief : null;
  // Elapsed-time counter while the options are being built (one LLM call;
  // there are no real stages to report, so show time).
  const startRef = useRefW(Date.now());
  const [now, setNow] = useStateW(Date.now());
  useEffectW(() => {
    if (!running) return;
    if (!brief.startedAt) startRef.current = Date.now();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [running]);
  const elapsed = Math.max(0, Math.round((now - (brief.startedAt || startRef.current)) / 1000));

  // "Ready" confirmation when the options arrive while the user is watching;
  // stays until they pick something.
  const wasRunning = useRefW(running);
  const [justReady, setJustReady] = useStateW(false);
  useEffectW(() => {
    if (wasRunning.current && brief.state === "done") setJustReady(true);
    if (running) setJustReady(false);
    wasRunning.current = running;
  }, [brief.state]);

  if (running) return (
    <div className="pos-loading rd-status" role="status" aria-live="polite">
      <div className="pos-status">
        <Icon name="refresh" size={13} className="spin"/>
        Reading the JD, scoring the fit and drafting 4 positioning options…
        <span className="elapsed">{elapsed}s · usually about a minute</span>
      </div>
      <div className="scrape-bar"><div className="scrape-bar-fill"/></div>
      <div className="pos-skel" aria-hidden="true">
        {[0, 1, 2].map(i => (
          <React.Fragment key={i}>
            <div className="pos-skel-label"/>
            <div className="pos-skel-line rd-skel-a"/>
            <div className="pos-skel-line rd-skel-b"/>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
  if (brief.state === "failed") return (
    <div className="rd-status rd-status-failed" role="status">Couldn't build the options ({brief.error}). Re-read the JD, or write your own positioning below.</div>
  );
  if (!b) return <div className="rd-status rd-small" role="status">Not read yet. Click Re-read JD, or write your own positioning below.</div>;
  if (justReady && !anyChosen) return (
    <div className="rd-status" role="status" aria-live="polite">
      <div className="pos-status ready"><Icon name="checkCircle" size={13}/> Positioning options ready: pick one below, or write your own.</div>
    </div>
  );
  return null;
};

// The 4 options as cards. The whole card is the target; the number on each
// card is also its keyboard shortcut on the Review & draft screen.
// Selection on the wire: [] -> null (own only); one -> the index (unchanged
// for older apps); many -> a sorted array the drafter blends.
const anglesToSelected = (a) => (a.length === 0 ? null : a.length === 1 ? a[0] : a.slice().sort((x, y) => x - y));

// The options, concise: a broad direction (title + one-line pitch) and a
// compact row of which must-haves it covers. Multi-select — `selected` is an
// array of indices, `onToggle(i)` flips one, and the drafter combines them.
// The full option (lead story, emphasis, tradeoff) rides along via the index;
// those specifics are the model's to apply at draft time.
const PositioningOptions = ({b, selected, onToggle}) => {
  const total = b.ask?.mustHaves?.length || 0;
  const key = (i) => (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(i); } };
  return (
    <div className="rd-opts" role="group" aria-label="Positioning angles — choose one or more">
      {b.options.map((o, i) => {
        const on = selected.includes(i);
        const covers = new Set((o.covers || []).filter(n => b.ask?.mustHaves?.[n]));
        return (
          <div key={i} className={`rd-opt ${on ? "on" : ""}`} role="checkbox" aria-checked={on} tabIndex={0} onClick={() => onToggle(i)} onKeyDown={key(i)}>
            <span className="rd-opt-num" aria-hidden="true">{on ? <Icon name="check" size={12} stroke={2.4}/> : i + 1}</span>
            <div className="rd-opt-body">
              <div className="rd-opt-title">{o.title}</div>
              <div className="rd-opt-pitch">{o.pitch}</div>
              {total > 0 && (
                <div className="rd-covers" aria-label={`Covers must-haves ${[...covers].map(n => n + 1).join(", ") || "none"} of ${total}`}>
                  <span>Covers</span>
                  {Array.from({length: total}, (_, n) => <span key={n} className={`rd-cover ${covers.has(n) ? "on" : ""}`}>{n + 1}</span>)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const PositioningNotes = ({anyChosen, notes, setNotes}) => (
  <div className="rd-notes">
    <div className="label">
      {anyChosen ? "Your instructions on top of the chosen angles (optional)"
        : "Your own positioning (or pick one or more angles above)"}
    </div>
    <textarea
      className="textarea rd-textarea"
      value={notes}
      onChange={e => setNotes(e.target.value)}
      rows={3}
      placeholder={anyChosen
        ? "e.g., keep these angles but don't mention Viacom18; open with the 30Cr GMV number"
        : "e.g., pitch me as a payments PM: lead with the Jeet11 cash-in rails, then the Inc42 pricing work"}
    />
  </div>
);

// Positioning in one column: used by the editor's Regenerate dialog (exported
// on window below). The Review & draft screen lays the same parts out itself.
const PositioningPicker = ({brief, selected, onToggle, notes, setNotes, onReread, excluded = () => false}) => {
  const b = brief.state === "done" ? brief.brief : null;
  return (
    <div className="rd-picker">
      <div className="rd-sec-head">
        <div>
          <h4>Positioning</h4>
          <p className="rd-small">Read the ask, then choose how to pitch yourself for this role.</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onReread} disabled={brief.state === "running"}>
          <Icon name="refresh" size={12}/> Re-read JD
        </button>
      </div>
      <BriefStatus brief={brief} anyChosen={selected.length > 0}/>
      {b && <>
        <div className="rd-picker-ask">
          <FitSummary fit={b.fit}/>
          <BriefAsk b={b} excluded={excluded}/>
        </div>
        <PositioningOptions b={b} selected={selected} onToggle={onToggle}/>
      </>}
      <PositioningNotes anyChosen={selected.length > 0} notes={notes} setNotes={setNotes}/>
    </div>
  );
};

// Optional: which employers, projects and notes are sent. Collapsed by default.
const ContextSection = ({state, context, setContext, skipCvTailoring, setSkipCvTailoring}) => {
  const [open, setOpen] = useStateW(false);
  const exp = state.profile.experience, proj = state.profile.projects;
  const toggle = (key, id) => setContext(c => ({...c, [key]: c[key].includes(id) ? c[key].filter(x => x !== id) : [...c[key], id]}));
  const everything = context.experience.length === exp.length && context.projects.length === proj.length && context.notes && !skipCvTailoring;
  const summary = everything ? "Everything in your profile" : [
    `${context.experience.length} of ${exp.length} employers`,
    `${context.projects.length} of ${proj.length} projects`,
    context.notes ? null : "notes left out",
    skipCvTailoring ? "CV not tailored" : null,
  ].filter(Boolean).join(" · ");
  return (
    <div className="card rd-collapse">
      <button type="button" className="rd-collapse-head" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className="rd-collapse-title">What the CV is written from</span>
        <span className="rd-collapse-sum">{summary}</span>
        <span className="rd-collapse-act">{open ? "Hide" : "Change"}</span>
      </button>
      {open && (
        <div className="rd-collapse-body">
          <div className="label">Employers</div>
          {exp.map(e => (
            <label key={e.id} className="rd-check">
              <input type="checkbox" checked={context.experience.includes(e.id)} onChange={() => toggle("experience", e.id)}/>
              <span className="rd-check-main">{e.role} · {e.org}</span>
              <span className="rd-check-sub">{e.from} — {e.to}</span>
            </label>
          ))}
          {proj.length > 0 && <div className="label rd-gap">Projects</div>}
          {proj.map(p => (
            <label key={p.id} className="rd-check">
              <input type="checkbox" checked={context.projects.includes(p.id)} onChange={() => toggle("projects", p.id)}/>
              <span className="rd-check-main">{p.name}</span>
            </label>
          ))}
          <div className="label rd-gap">Other</div>
          <label className="rd-check">
            <input type="checkbox" checked={context.notes} onChange={e => setContext(c => ({...c, notes: e.target.checked}))}/>
            <span className="rd-check-main">Use my free-form notes</span>
          </label>
          <label className="rd-check">
            <input type="checkbox" checked={skipCvTailoring} onChange={e => setSkipCvTailoring(e.target.checked)}/>
            <span className="rd-check-main">Skip CV tailoring: use my profile as-is</span>
            <span className="rd-check-sub">No rewriting and no screen review</span>
          </label>
        </div>
      )}
    </div>
  );
};

// The posting's fields, editable. Shown on demand from the Review & draft
// screen; changing the role type rebuilds the fit score and the options.
const JobDetailsForm = ({job, setJob, invalid, onRoleType}) => (
            <div className="card rd-details">
              <div className="row" style={{gap: 16, alignItems:"flex-start"}}>
                <div style={{width: 40, height: 40, borderRadius: 8, background: "var(--accent-soft)", color:"var(--accent-deep)", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"var(--font-serif)", fontStyle:"italic", fontSize: 22, flex:"none"}}>{(job.company || "?")[0]}</div>
                <div style={{flex: 1, display:"flex", flexDirection:"column", gap: 6}}>
                  <input
                    className="input"
                    value={job.title || ""}
                    placeholder="Role title (required)"
                    onChange={e => setJob(j => ({...j, title: e.target.value}))}
                    style={{fontSize: 18, fontWeight: 500, color:"var(--ink)", borderColor: !job.title && invalid ? "var(--danger-soft)" : undefined}}
                  />
                  <div className="row" style={{gap: 8}}>
                    <input
                      className="input"
                      value={job.company || ""}
                      placeholder="Company (required)"
                      onChange={e => setJob(j => ({...j, company: e.target.value}))}
                      style={{flex: 1, fontSize: 13, borderColor: !job.company && invalid ? "var(--danger-soft)" : undefined}}
                    />
                    <input
                      className="input"
                      value={job.companyMeta || ""}
                      placeholder="Stage / sector"
                      onChange={e => setJob(j => ({...j, companyMeta: e.target.value}))}
                      style={{flex: 1, fontSize: 13}}
                    />
                  </div>
                </div>
                <span className="docchip"><Icon name="link" size={11}/> {job.source || "manual"}</span>
              </div>

              <div style={{marginTop: 20}}>
                <div className="label">Role type</div>
                <RoleTypePicker
                  value={roleTypeOf(job)}
                  onChange={(k) => {
                    // The positioning options are written for one role type:
                    // rebuild them for the new one.
                    const next = {...job, roleType: k};
                    onRoleType(next);
                  }}
                />
                <div className="foot-meta" style={{marginTop: 6}}>
                  {roleTypeOf(job) === "product"
                    ? "Written as a product application."
                    : `Written for a ${ROLE_TYPE_OPTIONS.find(o => o.key === roleTypeOf(job)).label} reader: positioning options, CV, cover letter and fit score all use this lens.`}
                </div>
              </div>

              <div style={{marginTop: 20, display:"grid", gridTemplateColumns:"120px 1fr", rowGap: 10, columnGap: 14, alignItems:"center"}}>
                <div className="label" style={{margin:0}}>Location</div>
                <input className="input" value={job.location || ""} onChange={e => setJob(j => ({...j, location: e.target.value}))}/>
                <div className="label" style={{margin:0}}>Compensation</div>
                <input className="input" value={job.salary || ""} onChange={e => setJob(j => ({...j, salary: e.target.value}))}/>
                <div className="label" style={{margin:0}}>Type</div>
                <input className="input" value={job.type || ""} onChange={e => setJob(j => ({...j, type: e.target.value}))}/>
                <div className="label" style={{margin:0}}>Posted</div>
                <input className="input" value={job.posted || ""} onChange={e => setJob(j => ({...j, posted: e.target.value}))}/>
                <div className="label" style={{margin:0}}>Source</div>
                <input className="input" value={job.source || ""} onChange={e => setJob(j => ({...j, source: e.target.value}))}/>
              </div>

              <div style={{marginTop: 20}}>
                <div className="label">Tags</div>
                <div className="tag-row">{(job.tags || []).map(t => <span key={t} className="tag">{t}</span>)}</div>
              </div>

              <div style={{marginTop: 20}}>
                <div className="label">Requirements (extracted)</div>
                {(job.requirements || []).map((r, i) => (
                  <div key={i} className="row" style={{gap: 6, marginBottom: 6, alignItems:"center"}}>
                    <span style={{fontFamily:"var(--font-mono)", fontSize:12, color:"var(--ink-3)", width: 16}}>—</span>
                    <input
                      className="input"
                      value={r}
                      onChange={e => setJob(j => ({...j, requirements: j.requirements.map((x, ix) => ix === i ? e.target.value : x)}))}
                      style={{flex: 1, fontSize: 13}}
                    />
                    <button
                      className="btn btn-ghost btn-sm"
                      title="Remove"
                      onClick={() => setJob(j => ({...j, requirements: j.requirements.filter((_, ix) => ix !== i)}))}
                    >
                      <Icon name="trash" size={11}/>
                    </button>
                  </div>
                ))}
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setJob(j => ({...j, requirements: [...(j.requirements || []), ""]}))}
                  style={{marginTop: 4}}
                >
                  <Icon name="plus" size={11}/> Add requirement
                </button>
              </div>

              <div style={{marginTop: 20}}>
                <div className="label">Description</div>
                <textarea
                  value={job.description || ""}
                  onChange={e => setJob(j => ({...j, description: e.target.value}))}
                  rows={10}
                  style={{
                    width: "100%", padding: 12, fontFamily:"var(--font-sans)", fontSize: 13, lineHeight:"22px",
                    background:"var(--paper-2)", border:"1px solid var(--hairline)", borderRadius: 6, color:"var(--ink-2)",
                    resize:"vertical",
                  }}
                />
              </div>
            </div>
);

const ReviewDraftScreen = ({url, job, setJob, state, context, setContext, angles, setAngles, toggleAngle, positioningNotes, setPositioningNotes, brief, onRereadBrief, skipCvTailoring, setSkipCvTailoring, startGenerate, generating, error, clearError, onBack, backLabel, onDelete}) => {
  const b = brief.state === "done" ? brief.brief : null;
  const missing = !job.title || !job.company;
  const [detailsOpen, setDetailsOpen] = useStateW(missing);
  useEffectW(() => { if (missing || error?.field) setDetailsOpen(true); }, [missing, error]);

  const hasAngle = angles.length > 0 || positioningNotes.trim().length > 0;
  const canDraft = hasAngle && !missing && !generating;
  const excluded = (slug) => !context.experience.includes(slug);
  const rt = roleTypeOf(job);
  const rto = ROLE_TYPE_OPTIONS.find(o => o.key === rt);
  const isLink = /^https?:\/\//i.test(url || "");

  // Keys: 1-4 pick an option (not while typing), Cmd/Ctrl+Enter drafts.
  const live = useRefW({});
  live.current = {canDraft, startGenerate, count: b?.options?.length || 0, toggleAngle};
  useEffectW(() => {
    const onKey = (e) => {
      const s = live.current;
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { if (s.canDraft) { e.preventDefault(); s.startGenerate(); } return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= s.count) { e.preventDefault(); s.toggleAngle(n - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const chosenTitles = b ? angles.map(i => b.options[i]?.title).filter(Boolean) : [];
  const barText =
    error ? `Couldn't draft: ${error.message}`
    : missing ? "Add the role title and company to draft."
    : chosenTitles.length ? <>Angle{chosenTitles.length > 1 ? "s" : ""}: <b>{chosenTitles.join(" + ")}</b>{positioningNotes.trim() ? " + your instructions" : ""}</>
    : positioningNotes.trim() ? <>Angle: <b>your own positioning</b></>
    : brief.state === "running" ? "Reading the JD. Wait for the options, or write your own positioning."
    : b ? "Pick one or more angles to draft."
    : "Write your own positioning, or re-read the JD for options.";

  return (
    <div className="rd-shell">
      <div className="rd-top">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>
          <Icon name="arrowRight" size={12} style={{transform: "rotate(180deg)"}}/> {backLabel}
        </button>
        <div className="rd-top-actions">
          {isLink && <a className="btn btn-ghost btn-sm" href={url} target="_blank" rel="noreferrer"><Icon name="link" size={12}/> Open posting</a>}
          <button className="btn btn-ghost btn-sm" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(o => !o)}>
            <Icon name="edit" size={12}/> {detailsOpen ? "Hide job details" : "Edit job details"}
          </button>
          {onDelete && (
            <button className="btn btn-danger btn-sm" title="Delete this candidate (you can restore it from the Change log)" onClick={onDelete}>
              <Icon name="trash" size={12}/> Delete
            </button>
          )}
        </div>
      </div>

      <header className="rd-head">
        <div className="rd-logo" aria-hidden="true">{(job.company || "?")[0]}</div>
        <div className="rd-head-main">
          <h1 className="rd-title">{job.title || "Untitled role"}</h1>
          <div className="rd-sub">{[job.company, job.companyMeta, job.location, job.type, job.posted && `posted ${job.posted}`].filter(Boolean).join(" · ") || "Company not set"}</div>
          <div className="co-meta-row">
            <button type="button" className={`co-chip co-chip-role-${rt} rd-chip-btn`} title="Role type: click to change" onClick={() => setDetailsOpen(true)}>{rto.label}</button>
            {job.salary && job.salary !== "—" && <span className="co-chip co-chip-quiet">{job.salary}</span>}
            {job.source && <span className="co-chip co-chip-quiet">{job.source}</span>}
          </div>
        </div>
      </header>

      {error && (
        <div className="card rd-error" role="alert">
          <div>
            <div className="rd-error-title">Couldn't draft the application</div>
            <div className="rd-text">{error.message}{error.field && <> Fix the <b>{error.field}</b> field under job details and draft again.</>}</div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={clearError}>Dismiss</button>
        </div>
      )}

      {detailsOpen && (
        <JobDetailsForm job={job} setJob={setJob} invalid={!!error || missing}
          onRoleType={(next) => { setJob(next); onRereadBrief(next); }}/>
      )}

      {b && (
        <section className="card rd-detail" aria-label="Fit, company and role">
          <FitSummary fit={b.fit}/>
          <div className="rd-detail-body">
            <BriefAsk b={b} excluded={excluded}/>
          </div>
        </section>
      )}

      <section className="rd-angle" aria-label="Choose your angle">
        <div className="rd-sec-head">
          <div>
            <h2 className="rd-h2">Choose your angle</h2>
            <p className="rd-small">Pick one or more directions — combine a few if you like. The specifics (which stories lead, what to play up) are worked out when the CV is drafted.</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => onRereadBrief()} disabled={brief.state === "running"}
            title="Reads the JD again and rebuilds the fit score and the options (one more model call)">
            <Icon name="refresh" size={12}/> Re-read JD
          </button>
        </div>
        <BriefStatus brief={brief} anyChosen={angles.length > 0}/>
        {b && <PositioningOptions b={b} selected={angles} onToggle={toggleAngle}/>}
        <PositioningNotes anyChosen={angles.length > 0} notes={positioningNotes} setNotes={setPositioningNotes}/>
      </section>

      <ContextSection state={state} context={context} setContext={setContext}
        skipCvTailoring={skipCvTailoring} setSkipCvTailoring={setSkipCvTailoring}/>

      <div className="rd-bar">
        <div className={`rd-bar-text ${error ? "failed" : ""}`} role="status" aria-live="polite">{barText}</div>
        <div className="rd-bar-keys" aria-hidden="true">
          {b && <><span className="kbd">1</span>–<span className="kbd">{b.options.length}</span> pick</>}
          <span className="kbd">⌘↵</span> draft
        </div>
        <button className="btn btn-primary" disabled={!canDraft} onClick={startGenerate}>
          <Icon name="sparkle" size={12}/> {generating ? "Starting…" : "Draft CV"}
        </button>
      </div>
    </div>
  );
};


Object.assign(window, {WizardPage, PositioningPicker});
