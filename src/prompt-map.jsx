// ====== KNOW MORE (#/know) ======
// One page, two views of how an application gets written:
//   Workflow (default)   the steps as a flow with arrows (FLOW below, plain
//                        wording). Picking an LLM step opens its thought process.
//   Thought Process      (?tab=thought&step=id) the steps shrink to a strip in
//                        the header; below it the prompt file behind the step
//                        as a tree (file → ## → ### → bold-led rules) and the
//                        text of the selected node, editable in place.
// Saving a node rewrites only that span of the file through the same
// PUT /api/prompts/:name, so every save is in the Change
// log with Revert and is used from the next LLM call.
// Loaded after debug.jsx: uses its PIPELINE, approxTokens and CopyBtn.
const { useState: useStateM, useEffect: useEffectM, useMemo: useMemoM, useRef: useRefM } = React;

// The steps in my own words. `pipe` = the matching entry in debug.jsx's
// PIPELINE (what it reads / produces), shown behind the info button.
// `num` = the step number shown on the card (the three steps of the
// pipeline; fetching and your own turn have none).
const FLOW = [
  {id: "scrape",  short: "Fetch", pipe: "F", title: "Fetch the job post", does: "Opens the link and pulls the readable text off the page.", prompt: null},
  {id: "read",    num: 1, short: "Read + Fit", pipe: "1", title: "Read + Fit", does: "Reads the job against your experience: the fit score, what the role asks for, where you meet each requirement, the ATS keywords and 3 questions for you. A web lookup adds where the company is heading and anything worth knowing before you apply.", prompt: "job-read"},
  {id: "choose",  short: "You", pipe: "You", title: "You decide and answer", does: "You decide whether to apply, then answer the questions. Answers you mark for every CV become rules in your resume playbook.", prompt: null, you: true},
  {id: "cv",      num: 2, short: "Positioning + CV", pipe: "2", title: "Positioning + CV", does: "Works out the strongest pitch for you from the posting, your answers and your playbook, then writes the CV to it: who you are and why you fit, outcomes, and the keywords a screening system looks for.", prompt: "generate-cv"},
  {id: "review",  num: 3, short: "Screen review", pipe: "3", title: "CV screen review", does: "Reads the CV as a recruiter and a hiring manager, checks it delivers the pitch, fact-checks every claim, counts the keywords and returns corrections. Code accepts them only if no role, date or unverified number changed.", prompt: "review-cv"},
];
// The two smaller calls inside step 1, each with its own prompt file.
const STEP_PARTS = [
  {id: "extract", short: "Read the page", pipe: "1", title: "Step 1 · Read the page", does: "First: turns the fetched text into fields (title, company, requirements, role type) so the candidate appears at once.", prompt: "extract-posting"},
  {id: "lookup",  short: "Web lookup", pipe: "1", title: "Step 1 · Web lookup", does: "Alongside the job read: searches the web for the company, its direction, what this role would change and anything worth knowing. Shown to you only.", prompt: "company-lookup"},
];
const ON_REQUEST = [
  {id: "newq",    short: "New questions", pipe: "2", title: "New questions", does: "Review & draft → New questions, and by itself when you open a candidate whose questions are older than your latest playbook entry. Writes three new questions from the saved job read and your playbook; the job is not read again.", prompt: "refresh-questions"},
  {id: "cl",      short: "Cover letter", pipe: "CL", title: "Cover letter", does: "Editor → Cover letter → Write cover letter. Not written during drafting.", prompt: "generate-cl"},
  {id: "refine",  short: "Refine (Gemini)", title: "Refine with Gemini", does: "Editor → Refine with Gemini, beside each Regenerate button. Google's Gemini refines the positioning and wording of one part. The About gets it by default as the last drafting step (always the tight, high-impact version); a role, a project, skills or the cover letter only when you press the button. It adds no facts: it never sees your experience files, and a new number or skill is rejected.", prompt: "refine-gemini"},
  {id: "section", short: "Section", title: "Rewrite one CV section", does: "Editor → Regenerate summary, experience, project or skills.", prompt: "regenerate-cv-section"},
  {id: "fit",     short: "Re-score fit", pipe: "Fit", title: "Re-score the fit", does: "Editor → Recompute fit. The usual score comes from step 1.", prompt: "evaluate-fit"},
  {id: "email",   short: "Email", title: "Recruiter email", does: "Editor → Email tab.", prompt: "generate-email"},
  {id: "li",      short: "LinkedIn", title: "LinkedIn message", does: "Editor → LinkedIn tab.", prompt: "generate-linkedin-message"},
  {id: "rq",      short: "Referral", title: "Referral answer", does: "Editor → Referral tab.", prompt: "generate-referral-question"},
  {id: "enrich",  short: "Company", title: "Company details", does: "Backfill script only (scripts/enrich-companies.mjs).", prompt: "enrich-company"},
];

// ---- Markdown → tree ----------------------------------------------------
// Nodes are line spans [start, end) of the file. Headings nest by level;
// under a heading, a paragraph or numbered item that opens with **bold** is a
// "rule" leaf, and an {{include: x.md}} line is a link to a shared file.
const RULE_RE = /^(?:\d+\.\s+)?\*\*(.+?)\*\*/;
const INCLUDE_LINE_RE = /^\{\{include:\s*([\w-]+)\.md\s*\}\}\s*$/;
const cleanTitle = (t) => t.replace(/[*`]/g, "").replace(/[.:]\s*$/, "").trim();

function parsePromptTree(content, fileTitle) {
  const lines = (content || "").split("\n");
  const items = [];
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) { fence = !fence; continue; }
    if (fence) continue;
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) { items.push({kind: "h", level: h[1].length, title: cleanTitle(h[2]), start: i}); continue; }
    const inc = l.match(INCLUDE_LINE_RE);
    if (inc) { items.push({kind: "include", level: 9, title: `${inc[1]}.md`, include: inc[1], start: i}); continue; }
    const r = l.match(RULE_RE);
    if (r && (i === 0 || lines[i - 1].trim() === "" || /^\d+\.\s/.test(l))) {
      items.push({kind: "rule", level: 9, title: cleanTitle(r[1]).slice(0, 90), start: i});
    }
  }
  // A node ends where the next item of the same or a higher level starts.
  items.forEach((it, k) => {
    let end = lines.length;
    for (let j = k + 1; j < items.length; j++) {
      if (it.level === 9 || items[j].level <= it.level) { end = items[j].start; break; }
    }
    it.end = it.kind === "include" ? it.start + 1 : end;
  });
  const root = {kind: "file", level: 0, title: fileTitle, start: 0, end: lines.length, children: []};
  const firstStart = items.length ? items[0].start : lines.length;
  if (lines.slice(0, firstStart).join("").trim()) {
    root.children.push({kind: "intro", level: 9, title: "Opening text", start: 0, end: firstStart, children: []});
  }
  const stack = [root];
  for (const it of items) {
    const node = {...it, children: []};
    while (stack.length > 1 && stack[stack.length - 1].level >= node.level) stack.pop();
    stack[stack.length - 1].children.push(node);
    if (node.kind === "h") stack.push(node);
  }
  // One H1 that wraps everything is the file itself, not a level.
  const tops = root.children.filter(c => c.kind === "h");
  if (tops.length === 1 && tops[0].level === 1) {
    const h1 = tops[0];
    root.title = h1.title;
    root.children = [...root.children.filter(c => c !== h1), ...h1.children];
  }
  const tag = (n, path) => { n.path = path; n.children.forEach((c, i) => tag(c, `${path}/${i}:${c.title}`)); };
  tag(root, "root");
  return {root, lines};
}
const findNode = (n, path) => n.path === path ? n : n.children.reduce((f, c) => f || findNode(c, path), null);
const wordsIn = (lines, n) => lines.slice(n.start, n.end).join(" ").split(/\s+/).filter(Boolean).length;

// ---- Layer 1: the flow --------------------------------------------------
const StepInfo = ({step, meta, onClose, navigate}) => {
  const ref = useRefM(null);
  useEffectM(() => {
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, []);
  const pipe = step.pipe ? PIPELINE.find(p => p.n === step.pipe) : null;
  return (
    <div className="lm-info" ref={ref} role="dialog" aria-label={`About: ${step.title}`}>
      <div className="lm-info-title">{step.title}</div>
      {pipe && <>
        <div className="dbg-map-label">What it reads</div>
        <ul className="dbg-map-list">{pipe.inputs.map(i => <li key={i}>{i}</li>)}</ul>
        <div className="dbg-map-label">What it produces</div>
        <div className="lm-info-text">{pipe.output}</div>
      </>}
      {meta?.use && <>
        <div className="dbg-map-label">When it runs</div>
        <div className="lm-info-text">{meta.use.when}</div>
        <div className="dbg-map-label">Where in the code</div>
        <div className="foot-meta">{meta.use.code}</div>
      </>}
      {meta && <>
        <div className="dbg-map-label">Prompt size</div>
        <div className="foot-meta">{meta.file} · ≈{approxTokens(meta.chars).toLocaleString()} tokens with shared rules{meta.includes.length ? ` (${meta.includes.map(i => i + ".md").join(", ")})` : ""}</div>
      </>}
      {!meta && <div className="lm-info-text lm-quiet">No prompt: this step is {step.you ? "your decision" : "done in code"}.</div>}
      <button type="button" className="btn btn-ghost btn-sm lm-info-link" onClick={() => navigate("/runs")}>See real runs of this step <Icon name="arrowRight" size={11}/></button>
    </div>
  );
};

const StepNode = ({step, index, meta, active, onPick, navigate, small}) => {
  const [info, setInfo] = useStateM(false);
  const kind = step.you ? "you" : step.prompt ? "llm" : "code";
  return (
    <div className={`lm-step ${kind} ${active ? "active" : ""} ${small ? "small" : ""}`}>
      <button type="button" className="lm-step-main" disabled={!step.prompt} onClick={() => onPick(step)}
        aria-pressed={active} title={step.prompt ? `Open the thought process (${step.prompt}.md)` : "No prompt behind this step"}>
        <span className="lm-step-top">
          {index != null && <span className="lm-step-n">{index}</span>}
          <span className="lm-step-kind">{kind === "llm" ? "LLM" : kind === "you" ? "You" : "Code"}</span>
        </span>
        <span className="lm-step-title">{step.title}</span>
        <span className="lm-step-does">{step.does}</span>
        {step.prompt && !small && <span className="lm-step-open">Thought process <Icon name="arrowRight" size={10}/></span>}
      </button>
      <button type="button" className="lm-step-i" aria-label={`About: ${step.title}`} aria-expanded={info} onClick={() => setInfo(v => !v)}>
        <Icon name="info" size={13}/>
      </button>
      {info && <StepInfo step={step} meta={meta} onClose={() => setInfo(false)} navigate={navigate}/>}
    </div>
  );
};

const Arrow = () => (
  <svg className="lm-arrow" width="28" height="16" viewBox="0 0 28 16" aria-hidden="true">
    <path d="M1 8h23M19 3l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

// ---- Layer 2: the tree --------------------------------------------------
const KIND_TAG = {file: "file", h: null, rule: "rule", intro: "text", include: "shared"};
const TreeNode = ({node, lines, selected, onSelect, onOpenFile, collapsed, toggle, dirtyPath}) => {
  const isOpen = !collapsed.has(node.path);
  const hasKids = node.children.length > 0;
  const tag = node.kind === "h" ? `H${node.level}` : KIND_TAG[node.kind];
  return (
    <li className={`lm-node k-${node.kind}`}>
      <div className={`lm-node-row ${selected === node.path ? "active" : ""}`}>
        {hasKids
          ? <button type="button" className="lm-twist" aria-label={isOpen ? "Collapse" : "Expand"} aria-expanded={isOpen} onClick={() => toggle(node.path)}><Icon name={isOpen ? "chevronDown" : "chevronRight"} size={11}/></button>
          : <span className="lm-twist lm-dot" aria-hidden="true"/>}
        <button type="button" className="lm-node-btn" onClick={() => node.kind === "include" ? onOpenFile(node.include) : onSelect(node.path)}
          aria-current={selected === node.path ? "true" : undefined}>
          <span className={`lm-tag t-${node.kind}`}>{tag}</span>
          <span className="lm-node-title">{node.title}{dirtyPath === node.path ? " •" : ""}</span>
          {node.kind === "include"
            ? <span className="lm-node-meta">open <Icon name="arrowRight" size={10}/></span>
            : <span className="lm-node-meta">{wordsIn(lines, node).toLocaleString()} w</span>}
        </button>
      </div>
      {hasKids && isOpen && (
        <ul className="lm-tree">
          {node.children.map(c => <TreeNode key={c.path} node={c} lines={lines} selected={selected} onSelect={onSelect} onOpenFile={onOpenFile} collapsed={collapsed} toggle={toggle} dirtyPath={dirtyPath}/>)}
        </ul>
      )}
    </li>
  );
};

// ---- Friendly editor ------------------------------------------------------
// Shows a piece of a prompt as formatted blocks (headings, paragraphs, lists,
// tables, code) instead of raw markdown. Clicking a block edits only that
// block; every other block keeps its exact source text, so a save never
// reformats what you did not touch. `value` / `onChange` carry the markdown.
const LIST_RE = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const isTableLine = (l) => /^\s*\|/.test(l);

function splitBlocks(text) {
  const lines = text.split("\n");
  const blocks = [];
  let i = 0;
  const push = (type, start, end, extra = {}) => blocks.push({type, start, end, src: lines.slice(start, end).join("\n"), ...extra});
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (/^```/.test(l)) { let j = i + 1; while (j < lines.length && !/^```/.test(lines[j])) j++; push("code", i, Math.min(j + 1, lines.length)); i = j + 1; continue; }
    if (/^<!--/.test(l)) { let j = i; while (j < lines.length && !/-->/.test(lines[j])) j++; push("comment", i, Math.min(j + 1, lines.length)); i = j + 1; continue; }
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) { push("heading", i, i + 1, {level: h[1].length}); i++; continue; }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { push("rule", i, i + 1); i++; continue; }
    const inc = l.match(INCLUDE_LINE_RE);
    if (inc) { push("include", i, i + 1, {include: inc[1]}); i++; continue; }
    if (isTableLine(l)) { let j = i; while (j < lines.length && isTableLine(lines[j])) j++; push("table", i, j); i = j; continue; }
    if (LIST_RE.test(l)) {
      let j = i + 1;
      while (j < lines.length) {
        const x = lines[j];
        if (!x.trim()) { const y = lines[j + 1] ?? ""; if (LIST_RE.test(y) || /^\s{2,}\S/.test(y)) { j++; continue; } break; }
        if (LIST_RE.test(x) || /^\s+\S/.test(x)) { j++; continue; }
        if (/^(#{1,6}\s|```|<!--|\{\{include:)/.test(x) || isTableLine(x)) break;
        j++;   // a lazy continuation line
      }
      push("list", i, j); i = j; continue;
    }
    let j = i + 1;
    while (j < lines.length && lines[j].trim() && !/^(#{1,6}\s|```|<!--|\{\{include:)/.test(lines[j]) && !isTableLine(lines[j]) && !LIST_RE.test(lines[j])) j++;
    push(/^>\s?/.test(l) ? "quote" : "para", i, j); i = j;
  }
  return {lines, blocks};
}

// **bold**, *italic*, `code` → React nodes (never innerHTML).
function mdInline(text, key = "") {
  const out = [];
  const re = /(`[^`]+`|\*\*[^*]+?\*\*|(?<![*\w])\*[^*\s][^*]*?\*(?![*\w]))/g;
  let last = 0, m, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t[0] === "`") out.push(<code key={key + k++} className="fe-code">{t.slice(1, -1)}</code>);
    else if (t.startsWith("**")) out.push(<strong key={key + k++}>{mdInline(t.slice(2, -2), key + k + "b")}</strong>);
    else out.push(<em key={key + k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
const unwrap = (src) => src.split("\n").map(x => x.trim()).join(" ");
const tableRows = (src) => src.split("\n").map(r => r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim()));
const isSepRow = (cells) => cells.every(c => /^:?-{2,}:?$/.test(c));

function listItems(src) {
  const items = [];
  for (const l of src.split("\n")) {
    const m = l.match(LIST_RE);
    if (m) items.push({indent: Math.floor(m[1].length / 2), marker: /\d/.test(m[2]) ? m[2] : "•", parts: [m[3]]});
    else if (items.length) { if (!l.trim()) items[items.length - 1].parts.push("\n"); else items[items.length - 1].parts.push(l.trim()); }
  }
  return items.map(it => ({...it, paras: it.parts.join(" ").split(/\s*\n\s*/).filter(Boolean)}));
}

const AutoText = ({value, onChange, onDone, onCancel, mono, label}) => {
  const ref = useRefM(null);
  useEffectM(() => { const el = ref.current; if (!el) return; el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; }, [value]);
  useEffectM(() => { const el = ref.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, []);
  return <textarea ref={ref} className={`fe-input ${mono ? "mono" : ""}`} value={value} spellCheck={!mono} aria-label={label}
    onChange={e => onChange(e.target.value)} onBlur={onDone}
    onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); onCancel(); } }}/>;
};

const TableEditor = ({src, onChange}) => {
  const rows = tableRows(src);
  const sepAt = rows.findIndex(isSepRow);
  const setCell = (r, c, v) => {
    // Only the edited row is rewritten; every other row keeps its source text.
    const cells = rows[r].slice();
    cells[c] = v.replace(/\n/g, " ").replace(/\|/g, "/");
    onChange(src.split("\n").map((line, k) => k === r ? `| ${cells.join(" | ")} |` : line).join("\n"));
  };
  return (
    <div className="fe-table-wrap">
      <table className="fe-table">
        <tbody>
          {rows.map((cells, r) => r === sepAt ? null : (
            <tr key={r} className={sepAt > 0 && r < sepAt ? "head" : ""}>
              {cells.map((c, ci) => (
                <td key={ci}><textarea className="fe-cell" value={c} rows={Math.max(1, Math.ceil(c.length / 34))} aria-label={`Row ${r + 1}, column ${ci + 1}`} onChange={e => setCell(r, ci, e.target.value)}/></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const BlockView = ({b}) => {
  if (b.type === "heading") { const t = b.src.replace(/^#+\s+/, ""); return <div className={`fe-h fe-h${Math.min(b.level, 4)}`}>{mdInline(t)}</div>; }
  if (b.type === "para") return <p className="fe-p">{mdInline(unwrap(b.src))}</p>;
  if (b.type === "quote") return <blockquote className="fe-quote">{mdInline(unwrap(b.src.replace(/^>\s?/gm, "")))}</blockquote>;
  if (b.type === "rule") return <hr className="fe-hr"/>;
  if (b.type === "code") return <pre className="fe-pre">{b.src.replace(/^```.*\n?/, "").replace(/\n?```\s*$/, "")}</pre>;
  if (b.type === "comment") return <div className="fe-note"><span>Note to maintainers (the LLM also sees it)</span>{unwrap(b.src.replace(/^<!--\s*/, "").replace(/\s*-->\s*$/, ""))}</div>;
  if (b.type === "list") return (
    <div className="fe-list">{listItems(b.src).map((it, i) => (
      <div key={i} className="fe-li" style={{marginLeft: it.indent * 20}}>
        <span className="fe-marker">{it.marker}</span>
        <div>{it.paras.map((p, k) => <p key={k} className="fe-p">{mdInline(p, `l${i}${k}`)}</p>)}</div>
      </div>
    ))}</div>
  );
  if (b.type === "table") {
    const rows = tableRows(b.src); const sepAt = rows.findIndex(isSepRow);
    return (
      <div className="fe-table-wrap"><table className="fe-table"><tbody>
        {rows.map((cells, r) => r === sepAt ? null : <tr key={r} className={sepAt > 0 && r < sepAt ? "head" : ""}>{cells.map((c, ci) => <td key={ci}>{mdInline(c, `t${r}${ci}`)}</td>)}</tr>)}
      </tbody></table></div>
    );
  }
  return null;
};

const EDIT_HINT = {para: "Plain text. **two stars** make bold, `backticks` make code.", list: "One item per line, starting with - or 1. Indent a line to continue the item above.", code: "Shown to the LLM exactly as typed.", heading: "Keep the # marks: they set the heading level.", comment: "Keep the <!-- and --> around it.", quote: "Each line starts with >."};

const FriendlyEditor = ({value, onChange, onOpenFile}) => {
  const {lines, blocks} = useMemoM(() => splitBlocks(value), [value]);
  const [editing, setEditing] = useStateM(null);     // {index, before} while a block is open
  useEffectM(() => { if (editing && !blocks[editing.index]) setEditing(null); }, [blocks.length]);
  const replace = (b, text) => onChange([...lines.slice(0, b.start), ...text.split("\n"), ...lines.slice(b.end)].join("\n"));
  const open = (i) => {
    const b = blocks[i];
    // Paragraphs are stored hard-wrapped; edit them as one flowing line.
    if (b.type === "para") { const flat = unwrap(b.src); if (flat !== b.src) replace(b, flat); }
    setEditing({index: i, before: b.src});
  };
  // Closing a paragraph you opened but did not change puts its original line
  // breaks back, so just looking at a block never counts as an edit.
  const done = () => {
    const b = editing && blocks[editing.index];
    if (b && editing.before != null && b.type === "para" && b.src === unwrap(editing.before) && b.src !== editing.before) replace(b, editing.before);
    setEditing(null);
  };
  const add = () => { onChange(value.replace(/\s*$/, "") + "\n\nNew text\n"); setEditing({index: blocks.length, before: null}); };

  return (
    <div className="fe">
      {blocks.map((b, i) => {
        const on = editing?.index === i;
        if (b.type === "include") return (
          <button key={i} type="button" className="fe-include" onClick={() => onOpenFile(b.include)}>
            <span className="lm-tag t-include">shared</span> The rules in <b>{b.include}.md</b> are inserted here <Icon name="arrowRight" size={11}/>
          </button>
        );
        if (b.type === "rule") return <BlockView key={i} b={b}/>;
        if (on) return (
          <div key={i} className="fe-block editing">
            {b.type === "table"
              ? <TableEditor src={b.src} onChange={t => replace(b, t)}/>
              : <AutoText value={b.src} mono={b.type === "code"} label={`Edit ${b.type}`}
                  onChange={t => replace(b, t)} onDone={done}
                  onCancel={() => { if (editing.before != null) replace(b, editing.before); setEditing(null); }}/>}
            <div className="fe-hint">
              {b.type === "table" ? "Type in any cell." : EDIT_HINT[b.type]} {b.type !== "table" && "Esc undoes this block."}
              <button type="button" className="btn btn-ghost btn-sm" onMouseDown={e => e.preventDefault()} onClick={done}>Done</button>
            </div>
          </div>
        );
        return (
          <div key={i} className={`fe-block t-${b.type}`} role="button" tabIndex={0} aria-label={`Edit this ${b.type}`}
            onClick={() => open(i)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(i); } }}>
            <BlockView b={b}/>
          </div>
        );
      })}
      {blocks.length === 0 && <div className="dbg-empty">Nothing here yet.</div>}
      <button type="button" className="btn btn-ghost btn-sm fe-add" onClick={add}><Icon name="plus" size={11}/> Add text</button>
    </div>
  );
};

// ---- Thought Process: compact step strip + tree + editor -----------------
const StepStrip = ({step, byName, onPick, navigate}) => {
  const [info, setInfo] = useStateM(false);
  const pill = (s, n) => (
    <button key={s.id} type="button" className={`lm-pill ${s.you ? "you" : s.prompt ? "llm" : "code"} ${s.id === step.id ? "active" : ""}`}
      disabled={!s.prompt} onClick={() => onPick(s)} aria-pressed={s.id === step.id}
      title={s.prompt ? `${s.title}: ${s.does}` : `${s.title}: no prompt behind this step`}>
      {n != null && <span className="lm-pill-n">{n}</span>}{s.short}
    </button>
  );
  return (
    <div className="lm-strip" aria-label="Steps">
      <div className="lm-strip-row">
        {FLOW.map((s, i) => <React.Fragment key={s.id}>{i > 0 && <Icon name="chevronRight" size={10}/>}{pill(s, s.num ?? null)}</React.Fragment>)}
        <span className="lm-strip-sep" aria-hidden="true"/>
        <span className="lm-strip-label">Inside step 1</span>
        {STEP_PARTS.map(s => pill(s))}
        <span className="lm-strip-sep" aria-hidden="true"/>
        <span className="lm-strip-label">On request</span>
        {ON_REQUEST.map(s => pill(s))}
      </div>
      <div className="lm-strip-now">
        <b>{step.title}</b><span>{step.does}</span>
        <span className="lm-strip-i">
          <button type="button" className="lm-step-i" aria-label={`About: ${step.title}`} aria-expanded={info} onClick={() => setInfo(v => !v)}><Icon name="info" size={13}/></button>
          {info && <StepInfo step={step} meta={byName[step.prompt]} onClose={() => setInfo(false)} navigate={navigate}/>}
        </span>
      </div>
    </div>
  );
};

const ThoughtProcess = ({step, prompts, reload, navigate, addToast, guard}) => {
  const [file, setFile] = useStateM(null);          // prompt name shown in the tree (null = the step's own)
  const [trail, setTrail] = useStateM([]);          // files we came from (via "shared" links)
  const [sel, setSel] = useStateM("root");
  const [draft, setDraft] = useStateM(null);        // null = no unsaved edit
  const [saving, setSaving] = useStateM(false);
  const [collapsed, setCollapsed] = useStateM(new Set());
  const [raw, setRaw] = useStateM(() => { try { return localStorage.getItem("workos.promptView") === "raw"; } catch { return false; } });
  const setView = (r) => { setRaw(r); try { localStorage.setItem("workos.promptView", r ? "raw" : "friendly"); } catch {} };
  useEffectM(() => { setFile(null); setTrail([]); setSel("root"); setDraft(null); setCollapsed(new Set()); }, [step.id]);

  const byName = useMemoM(() => Object.fromEntries(prompts.map(p => [p.name, p])), [prompts]);
  const current = byName[file || step.prompt];
  const tree = useMemoM(() => current ? parsePromptTree(current.content, `${current.name}.md`) : null, [current?.content, current?.name]);
  const node = tree ? (findNode(tree.root, sel) || tree.root) : null;
  const original = node ? tree.lines.slice(node.start, node.end).join("\n") : "";
  const dirty = draft != null && draft !== original;
  guard.current = () => !dirty || window.confirm("Discard your unsaved changes?");
  const leave = guard.current;

  const openFile = (name) => { if (!leave()) return; setTrail(t => [...t, file]); setFile(name); setSel("root"); setDraft(null); setCollapsed(new Set()); };
  const back = () => { if (!leave()) return; const t = trail.slice(); const prev = t.pop(); setTrail(t); setFile(prev); setSel("root"); setDraft(null); };
  const select = (path) => { if (path === sel) return; if (!leave()) return; setSel(path); setDraft(null); };
  const toggle = (path) => setCollapsed(c => { const n = new Set(c); n.has(path) ? n.delete(path) : n.add(path); return n; });

  const save = async () => {
    if (!dirty || saving || !current || !node) return;
    const next = [...tree.lines.slice(0, node.start), draft, ...tree.lines.slice(node.end)].join("\n");
    if (!next.trim()) { addToast?.("A prompt can't be empty."); return; }
    setSaving(true);
    try {
      await apiFetch(`/prompts/${current.name}`, {method: "PUT", body: {content: next}});
      await reload();
      setDraft(null);
      addToast?.(`Saved ${current.name}.md: used from the next LLM call. Revert it from the Change log.`);
    } catch (e) { addToast?.(`Save failed: ${e.message || e}`); }
    finally { setSaving(false); }
  };
  useEffectM(() => {
    if (draft == null) return;
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffectM(() => {
    if (!dirty) return;
    const onBefore = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, [dirty]);

  if (!current || !tree || !node) return <div className="dbg-empty">This step has no prompt file. Pick a step marked LLM.</div>;
  const crumbs = node.path.split("/").slice(1).map(s => s.replace(/^\d+:/, ""));
  const sharedBy = current.includedBy || [];
  return (
    <section className="lm-work">
      <div className="lm-tree-col">
        <div className="lm-layer-label">The instructions <span>{current.name}.md, by heading</span></div>
        {trail.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm lm-back" onClick={back}>
            <Icon name="arrowRight" size={11} style={{transform: "rotate(180deg)"}}/> Back to {trail[trail.length - 1] || step.prompt}.md
          </button>
        )}
        {sharedBy.length > 0 && (
          <div className="lm-shared-note">Shared rules: a change here also changes {sharedBy.map(x => `${x}.md`).join(", ")}.</div>
        )}
        <ul className="lm-tree lm-tree-root">
          <TreeNode node={tree.root} lines={tree.lines} selected={node.path} onSelect={select} onOpenFile={openFile} collapsed={collapsed} toggle={toggle} dirtyPath={dirty ? node.path : null}/>
        </ul>
      </div>
      <div className="lm-edit-col">
        <div className="lm-layer-label">The text <span>Edit and save; the next LLM call uses it.</span></div>
        <div className="lm-edit-head">
          <div className="lm-crumbs">
            <b>{current.name}.md</b>
            {crumbs.map((c, i) => <React.Fragment key={i}><Icon name="chevronRight" size={10}/><span>{c}</span></React.Fragment>)}
          </div>
          <div className="row" style={{gap: 8, flex: "none"}}>
            <span className="foot-meta">{dirty ? "Unsaved changes" : `${wordsIn(tree.lines, node).toLocaleString()} words · lines ${node.start + 1}-${node.end}`}</span>
            <div className="list-filters compact fe-toggle" role="tablist" aria-label="How to show the text">
              <button type="button" role="tab" aria-selected={!raw} className={!raw ? "active" : ""} onClick={() => setView(false)}>Formatted</button>
              <button type="button" role="tab" aria-selected={raw} className={raw ? "active" : ""} onClick={() => setView(true)}>Markdown</button>
            </div>
            <CopyBtn text={draft ?? original}/>
            {dirty && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}>Discard</button>}
            <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || saving} onClick={save}><Icon name="check" size={11}/> {saving ? "Saving…" : "Save"}</button>
          </div>
        </div>
        {raw
          ? <textarea className="dbg-pre dbg-editor lm-editor" spellCheck={false} value={draft ?? original}
              onChange={e => setDraft(e.target.value)} aria-label={`Edit ${crumbs[crumbs.length - 1] || current.name + ".md"}`}/>
          : <FriendlyEditor key={current.name + node.path} value={draft ?? original} onChange={setDraft} onOpenFile={openFile}/>}
        <div className="dbg-foot">
          {raw ? "" : "Click any block to edit it. "}You are editing {node.kind === "file" ? "the whole file" : "this part and everything nested under it"}. Each save is in the Change log with Revert. ⌘S / Ctrl+S saves.
        </div>
      </div>
    </section>
  );
};

// ---- Workflow: the full flow --------------------------------------------
const Workflow = ({byName, onPick, navigate}) => (
  <section className="lm-flow-wrap" aria-label="Steps">
    <div className="lm-layer-label">From a job link to a reviewed CV in three steps <span>Pick an LLM step to see and edit its thought process. The <Icon name="info" size={11}/> shows what a step reads and produces.</span></div>
    <div className="lm-flow">
      {FLOW.map((s, i) => (
        <React.Fragment key={s.id}>
          {i > 0 && <Arrow/>}
          <StepNode step={s} index={s.num ?? null} meta={byName[s.prompt]} active={false} onPick={onPick} navigate={navigate}/>
        </React.Fragment>
      ))}
    </div>
    <div className="lm-layer-label lm-sub">Inside step 1: two smaller calls with their own prompts</div>
    <div className="lm-flow lm-flow-side">
      {STEP_PARTS.map(s => <StepNode key={s.id} step={s} meta={byName[s.prompt]} active={false} onPick={onPick} navigate={navigate} small/>)}
    </div>
    <div className="lm-layer-label lm-sub">Only when you ask, from the editor</div>
    <div className="lm-flow lm-flow-side">
      {ON_REQUEST.map(s => <StepNode key={s.id} step={s} meta={byName[s.prompt]} active={false} onPick={onPick} navigate={navigate} small/>)}
    </div>
  </section>
);

// ---- The page -----------------------------------------------------------
const KnowMorePage = ({navigate, params, addToast}) => {
  const [prompts, setPrompts] = useStateM(null);
  const reload = () => apiFetch("/prompts").then(r => setPrompts(r.prompts)).catch(() => setPrompts([]));
  useEffectM(() => { reload(); }, []);
  const guard = useRefM(() => true);                 // "ok to leave unsaved edits?"

  const all = [...FLOW, ...STEP_PARTS, ...ON_REQUEST];
  // Old links: ?tab=prompts&prompt=name opens the step that uses that prompt.
  const fromPrompt = params.prompt ? all.find(s => s.prompt === params.prompt) : null;
  const tab = (params.tab === "thought" || fromPrompt) ? "thought" : "workflow";
  const step = all.find(s => s.id === params.step && s.prompt) || fromPrompt || FLOW.find(x => x.id === "cv");
  const byName = useMemoM(() => Object.fromEntries((prompts || []).map(p => [p.name, p])), [prompts]);

  const go = (to) => { if (!guard.current()) return; guard.current = () => true; navigate(to); };
  const pickStep = (s) => { if (s.prompt) go(`/know?tab=thought&step=${s.id}`); };

  return (
    <main className="main wide">
      <div className={`dbg-page-head ${tab === "thought" ? "lm-head-compact" : ""}`}>
        <div>
          <h1 className="page-h1">Know More</h1>
          {tab === "workflow" && <p className="page-sub">How an application gets written, step by step. Open a step to see and change the thinking behind it.</p>}
        </div>
        <div className="list-filters compact" role="tablist" aria-label="Know More view">
          <button type="button" role="tab" aria-selected={tab === "workflow"} className={tab === "workflow" ? "active" : ""} onClick={() => go("/know")}>Workflow</button>
          <button type="button" role="tab" aria-selected={tab === "thought"} className={tab === "thought" ? "active" : ""} onClick={() => go(`/know?tab=thought&step=${step.id}`)}>Thought Process</button>
        </div>
      </div>
      {!prompts ? <div className="dbg-empty">Loading…</div> : (
        <div className="lm">
          {tab === "workflow" && <Workflow byName={byName} onPick={pickStep} navigate={navigate}/>}
          {tab === "thought" && <>
            <StepStrip step={step} byName={byName} onPick={pickStep} navigate={navigate}/>
            <ThoughtProcess step={step} prompts={prompts} reload={reload} navigate={navigate} addToast={addToast} guard={guard}/>
          </>}
        </div>
      )}
    </main>
  );
};

Object.assign(window, {KnowMorePage});
