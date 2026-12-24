// Resume playbook: the candidate's standing rules for every CV, plus facts
// about their experience that are not in the experience files yet. Built up
// from the answers they give before each draft (scope "always" / "fact") and
// editable on the Profile page. Read fresh by every step that uses it: the
// job read (so it stops asking what is already answered), the CV writer and
// the screen review.
//
// data/playbook.json = { rules: [Entry], facts: [Entry] }
// Entry = { id, text, question?, source: "seed" | "answer" | "manual", at }
import { existsSync } from "node:fs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(__dirname, "..", "data", "playbook.json");

const newId = () => `pb_${randomBytes(5).toString("hex")}`;

// What the candidate said when the playbook was introduced (19 Dec 2026).
const SEED_RULES = [
  "Draw most of the CV from Alation and Inc42: my last three years, when the most has changed. Use my founder (ShopClips), ShareChat and Viacom18 experience for specifics only where the overlap with the job's requirements is very high; otherwise use those years to show who I am, through traits and values.",
  "The Summary first says who I am and how I fit the role. Keep it qualitative: clear statements backed by one or two key numbers, never a roster of every metric available.",
  "Experience is outcome-oriented above everything else: what changed because of my work.",
  "The CV has to pass an ATS: cover the JD's keywords wherever they are true of my work, in the JD's own spelling.",
  "Make the best pitch possible for the JD. The fit score is where the honest doubts live; if I apply despite a low score I am seeing something in the role, so the CV argues for me without hedging.",
];

const str = (v) => (typeof v === "string" ? v.trim() : "");
function entry(e, fallbackSource) {
  const text = str(e?.text).slice(0, 1200);
  if (!text) return null;
  return {
    id: str(e?.id) || newId(),
    text,
    ...(str(e?.question) ? { question: str(e.question).slice(0, 400) } : {}),
    source: ["seed", "answer", "manual"].includes(e?.source) ? e.source : fallbackSource,
    at: str(e?.at) || new Date().toISOString(),
  };
}
function normalize(pb, fallbackSource = "manual") {
  const list = (v) => (Array.isArray(v) ? v : []).map(e => entry(e, fallbackSource)).filter(Boolean).slice(0, 80);
  return { rules: list(pb?.rules), facts: list(pb?.facts) };
}

export async function readPlaybook() {
  if (!existsSync(FILE)) {
    const seeded = normalize({ rules: SEED_RULES.map(text => ({ text, source: "seed" })), facts: [] });
    await mkdir(path.dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(seeded, null, 2), "utf8");
    return seeded;
  }
  try { return normalize(JSON.parse(await readFile(FILE, "utf8"))); }
  catch { return { rules: [], facts: [] }; }
}

export async function writePlaybook(pb) {
  const clean = normalize(pb);
  await writeFile(FILE, JSON.stringify(clean, null, 2), "utf8");
  return clean;
}

// Answers given before a draft: [{question, answer, scope}]. "always" becomes
// a rule, "fact" a fact, "job" stays with the application only. An answer to
// a question already in the playbook replaces the older entry.
export async function addFromAnswers(answers) {
  const add = (Array.isArray(answers) ? answers : [])
    .map(a => ({ question: str(a?.question), text: str(a?.answer), scope: a?.scope }))
    .filter(a => a.text && (a.scope === "always" || a.scope === "fact"));
  if (!add.length) return { rules: 0, facts: 0 };
  const pb = await readPlaybook();
  let rules = 0, facts = 0;
  for (const a of add) {
    const key = a.scope === "always" ? "rules" : "facts";
    const same = (e) => (a.question && e.question === a.question) || e.text.toLowerCase() === a.text.toLowerCase();
    pb[key] = pb[key].filter(e => !same(e));
    pb[key].push({ id: newId(), text: a.text, question: a.question, source: "answer", at: new Date().toISOString() });
    if (key === "rules") rules++; else facts++;
  }
  await writePlaybook(pb);
  return { rules, facts };
}

const line = (e) => (e.question ? `- Asked "${e.question}": ${e.text}` : `- ${e.text}`);

export function pushPlaybookBlock(lines, pb) {
  lines.push("## Resume playbook (the candidate's standing rules for every CV, in their own words)");
  if (!pb?.rules?.length && !pb?.facts?.length) { lines.push("(empty)", ""); return; }
  if (pb.rules.length) lines.push("Rules:", ...pb.rules.map(line));
  if (pb.facts.length) lines.push("Facts about my experience that are not in the experience files (treat as evidence, same standing as the corpus):", ...pb.facts.map(line));
  lines.push("");
}

const SCOPE_WORDS = { job: "this application only", always: "standing rule", fact: "fact about my experience" };
export function pushAnswersBlock(lines, answers) {
  const list = (Array.isArray(answers) ? answers : []).filter(a => str(a?.answer));
  if (!list.length) return;
  lines.push("## Your answers for this application (the candidate answered these before drafting: they are decisions, follow them)");
  list.forEach((a, i) => lines.push(`${i + 1}. Q: ${str(a.question)}`, `   A: ${str(a.answer)} (${SCOPE_WORDS[a.scope] || SCOPE_WORDS.job})`));
  lines.push("");
}
