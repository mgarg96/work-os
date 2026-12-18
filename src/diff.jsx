// Diff renderer — interactive diff highlights with accept/reject.
// Source body uses the convention `[+ tailored phrase +]`.
// On accept → strips the markers, leaves plain text.
// On reject → drops the inserted phrase entirely (we keep a hint of what's gone in this prototype: strikethrough).

const { useState, useRef, useEffect } = React;

// Parse [+ ... +] segments. Returns array of {type:"text"|"diff", value, idx}.
function parseDiff(body) {
  const segs = [];
  let i = 0;
  let last = 0;
  let idx = 0;
  while (i < body.length) {
    const a = body.indexOf("[+", i);
    if (a === -1) break;
    const b = body.indexOf("+]", a + 2);
    if (b === -1) break;
    if (a > last) segs.push({type: "text", value: body.slice(last, a)});
    segs.push({type: "diff", value: body.slice(a + 2, b), idx: idx++});
    last = b + 2;
    i = last;
  }
  if (last < body.length) segs.push({type: "text", value: body.slice(last)});
  return segs;
}

// Render a paragraph with diff highlights.
const DiffParagraph = ({text, decisions, setDecision}) => {
  const segs = parseDiff(text);
  const [openIdx, setOpenIdx] = useState(null);

  return (
    <p>
      {segs.map((s, i) => {
        if (s.type === "text") return <span key={i}>{s.value}</span>;
        const d = decisions[s.idx]; // undefined | "accepted" | "rejected"
        const cls = `diff-add ${d || ""}`;
        return (
          <span key={i} className={cls} onClick={(e) => { e.stopPropagation(); setOpenIdx(openIdx === s.idx ? null : s.idx); }} style={{position:"relative"}}>
            {s.value}
            {openIdx === s.idx && (
              <span className="diff-popover" onClick={(e)=>e.stopPropagation()}>
                <span className="src">tailored ↑</span>
                <button className="btn btn-primary btn-sm" onClick={() => { setDecision(s.idx, "accepted"); setOpenIdx(null); }}>
                  <Icon name="check" size={12} stroke={2.2} /> Accept
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => { setDecision(s.idx, "rejected"); setOpenIdx(null); }}>
                  <Icon name="x" size={12} stroke={2.2} /> Reject
                </button>
              </span>
            )}
          </span>
        );
      })}
    </p>
  );
};

// Render a body of text with paragraphs.
const DiffBody = ({body, decisions, setDecision}) => {
  // Close popovers on outside click.
  useEffect(() => {
    const close = () => {
      // dispatch a custom event the popovers can listen to (simpler: rely on stopPropagation in popover above)
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  return (
    <>
      {body.split("\n\n").map((p, i) => (
        <DiffParagraph key={i} text={p} decisions={decisions} setDecision={setDecision} />
      ))}
    </>
  );
};

// Render with [+ +] markers stripped (for plain export / preview).
function plainText(body, decisions = {}) {
  const segs = parseDiff(body);
  return segs.map((s, i) => {
    if (s.type === "text") return s.value;
    const d = decisions[s.idx];
    if (d === "rejected") return "";
    return s.value;
  }).join("");
}

// Count diffs / decisions
function diffStats(body, decisions = {}) {
  const segs = parseDiff(body);
  const total = segs.filter(s => s.type === "diff").length;
  const accepted = Object.values(decisions).filter(v => v === "accepted").length;
  const rejected = Object.values(decisions).filter(v => v === "rejected").length;
  const pending = total - accepted - rejected;
  return {total, accepted, rejected, pending};
}

Object.assign(window, {parseDiff, DiffBody, DiffParagraph, plainText, diffStats});
