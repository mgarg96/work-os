// File-based persistence. One file per entity; logs are append-only JSONL.
//
// Layout:
//   data/profile.yml
//   data/applications/{id}.json
//   data/documents/{id}.json
//   data/postings/{appId}.json
//   data/logs.jsonl
//   data/exports/{appId}/{ts}-{cv|cl}.pdf
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile, unlink, rm, copyFile, appendFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import yaml from "js-yaml";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot  = path.resolve(__dirname, "..");
const dataDir   = path.join(repoRoot, "data");
const seedDir   = path.join(repoRoot, "seed");

const paths = {
  profile:        path.join(dataDir, "profile.yml"),
  applicationsDir: path.join(dataDir, "applications"),
  documentsDir:   path.join(dataDir, "documents"),
  postingsDir:    path.join(dataDir, "postings"),
  exportsDir:     path.join(dataDir, "exports"),
  experienceDir:  path.join(dataDir, "experience"),
  logsFile:       path.join(dataDir, "logs.jsonl"),
  filtersFile:    path.join(dataDir, "filters.json"),
  candidatesDir:  path.join(dataDir, "candidates"),
};

// Single-user board-filter state. Persisted so the user's lens choices
// survive both refresh and a server restart.
export const DEFAULT_FILTERS = {
  stage: "all",
  companyStage: [],
  headcountBands: [],
  fitBands: [],
  sources: [],
  salaryBands: [],
  roleTypes: [],
  hqQuery: "",
  remoteOnly: false,
  search: "",
  // Sort preference — same blob as filters, persisted in the same file.
  // sortKey is validated as a string only (we accept any key the client
  // sends so adding new SORT_OPTIONS in the future doesn't require a
  // server change). sortDir is constrained to "asc" | "desc".
  sortKey: "updatedAt",
  sortDir: "desc",
  pinnedFirst: true,
};

export async function ensureLayout() {
  await mkdir(dataDir, { recursive: true });
  for (const dir of [paths.applicationsDir, paths.documentsDir, paths.postingsDir, paths.exportsDir, paths.experienceDir]) {
    await mkdir(dir, { recursive: true });
  }
  if (!existsSync(paths.profile)) {
    const seed = path.join(seedDir, "profile.yml");
    if (existsSync(seed)) {
      await copyFile(seed, paths.profile);
    } else {
      await writeFile(paths.profile, yaml.dump(emptyProfile(), { sortKeys: false }), "utf8");
    }
  }
  if (!existsSync(paths.logsFile)) {
    await writeFile(paths.logsFile, "", "utf8");
  }
  await ensureExperienceLayout();
}

async function ensureExperienceLayout() {
  const seed = path.join(seedDir, "experience");
  const dst = paths.experienceDir;
  // Only seed when manifest is missing; partial copies are left alone.
  if (existsSync(path.join(dst, "manifest.json"))) return;
  if (!existsSync(seed)) return;
  await copyDirRecursive(seed, dst);
}

async function copyDirRecursive(src, dst) {
  const { readdir, lstat, mkdir, copyFile, symlink, readlink } = await import("node:fs/promises");
  await mkdir(dst, { recursive: true });
  for (const entry of await readdir(src)) {
    if (entry === ".DS_Store") continue;
    const sp = path.join(src, entry);
    const dp = path.join(dst, entry);
    const st = await lstat(sp);
    if (st.isDirectory()) await copyDirRecursive(sp, dp);
    else if (st.isSymbolicLink()) await symlink(await readlink(sp), dp);
    else await copyFile(sp, dp);
  }
}

function emptyProfile() {
  return {
    personal: { fullName: "", headline: "", email: "", phone: "", location: "", links: [] },
    experience: [],
    education: [],
    skills: {},
    projects: [],
    notes: "",
    traits: [],   // "Traits & values" cards — cover-letter-only input (see tailor.mjs)
  };
}

// ---- Profile ----
export async function readProfile() {
  const raw = await readFile(paths.profile, "utf8");
  const p = yaml.load(raw) || {};
  // defensive: ensure all keys exist so the reducer never reads undefined
  return { ...emptyProfile(), ...p };
}
export async function writeProfile(profile) {
  await writeFile(paths.profile, yaml.dump(profile, { sortKeys: false, lineWidth: 120 }), "utf8");
}

// ---- Applications ----
export async function listApps() {
  const files = (await readdir(paths.applicationsDir)).filter(f => f.endsWith(".json"));
  const apps = await Promise.all(files.map(f => readJson(path.join(paths.applicationsDir, f))));
  return apps.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}
// ---- Candidates: scraped postings waiting to be reviewed and drafted ----
// One file per candidate: {id, url, posting, fetchSource, brief, createdAt}.
// `brief` is {state: "running"|"done"|"failed", brief?, error?, startedAt}.
export async function listCandidates() {
  await mkdir(paths.candidatesDir, { recursive: true });
  const files = (await readdir(paths.candidatesDir)).filter(f => f.endsWith(".json"));
  const all = await Promise.all(files.map(f => readJson(path.join(paths.candidatesDir, f)).catch(() => null)));
  return all.filter(Boolean).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
}
export async function readCandidate(id) {
  if (!/^cand_[\w-]+$/.test(id || "")) return null;
  return readJson(path.join(paths.candidatesDir, `${id}.json`));
}
export async function writeCandidate(c) {
  await writeJson(path.join(paths.candidatesDir, `${c.id}.json`), c);
}
export async function deleteCandidate(id) {
  if (!/^cand_[\w-]+$/.test(id || "")) return;
  await safeUnlink(path.join(paths.candidatesDir, `${id}.json`));
}

export async function readApp(id) {
  return readJson(path.join(paths.applicationsDir, `${id}.json`));
}
export async function writeApp(app) {
  await writeJson(path.join(paths.applicationsDir, `${app.id}.json`), app);
}
export async function deleteApp(id) {
  // Phase 17: full destructive cleanup — application JSON, both docs, cached
  // posting, AND the approved-PDF folder. The user explicitly opted in via the
  // delete-confirm modal whose text spells this out.
  const app = await readApp(id).catch(() => null);
  if (app) {
    if (app.cv?.docId)             await safeUnlink(path.join(paths.documentsDir, `${app.cv.docId}.json`));
    if (app.coverLetter?.docId)    await safeUnlink(path.join(paths.documentsDir, `${app.coverLetter.docId}.json`));
    if (app.email?.docId)          await safeUnlink(path.join(paths.documentsDir, `${app.email.docId}.json`));
    if (app.linkedinMessage?.docId) await safeUnlink(path.join(paths.documentsDir, `${app.linkedinMessage.docId}.json`));
    for (const q of (app.referralQuestions || [])) {
      if (q?.docId) await safeUnlink(path.join(paths.documentsDir, `${q.docId}.json`));
    }
  }
  await safeUnlink(path.join(paths.applicationsDir, `${id}.json`));
  await safeUnlink(path.join(paths.postingsDir, `${id}.json`));
  // Best-effort recursive removal of the per-app exports folder. Missing folder is fine.
  try {
    await rm(path.join(paths.exportsDir, id), { recursive: true, force: true });
  } catch { /* ignore */ }
}

// ---- Documents ----
export async function listDocs() {
  const files = (await readdir(paths.documentsDir)).filter(f => f.endsWith(".json"));
  return Promise.all(files.map(f => readJson(path.join(paths.documentsDir, f))));
}
export async function readDoc(id) {
  return readJson(path.join(paths.documentsDir, `${id}.json`));
}
export async function writeDoc(doc) {
  await writeJson(path.join(paths.documentsDir, `${doc.id}.json`), doc);
}
export async function deleteDoc(id) {
  await safeUnlink(path.join(paths.documentsDir, `${id}.json`));
}
export async function appendVersion(docId, version) {
  const doc = await readDoc(docId);
  if (!doc) throw new Error(`doc ${docId} not found`);
  doc.versions = [version, ...(doc.versions || [])];
  await writeDoc(doc);
  return doc;
}

// ---- Postings ----
export async function readPosting(appId) {
  return readJson(path.join(paths.postingsDir, `${appId}.json`));
}
export async function writePosting(appId, posting) {
  await writeJson(path.join(paths.postingsDir, `${appId}.json`), posting);
}

// ---- Logs (append-only JSONL) ----
// All log writes go through one queue so a merge (which rewrites the last
// line) can't interleave with a concurrent append from a background run.
let logChain = Promise.resolve();
function withLogLock(fn) {
  const run = logChain.then(fn, fn);
  logChain = run.catch(() => {});
  return run;
}

export async function appendLog(entry) {
  return withLogLock(async () => {
    await appendFile(paths.logsFile, JSON.stringify(entry) + "\n", "utf8");
    return entry;
  });
}

// Coalesce bursts of the same edit (autosave fires every pause in typing).
// If the newest line on disk carries the same `mergeKey` and is younger than
// `windowMs`, it is replaced by `merge(previous, entry)` instead of adding a
// line. Only entries written with a mergeKey can ever be merged, so log lines
// from before this existed are never touched.
export async function appendOrMergeLog(entry, { windowMs = 10 * 60 * 1000, merge } = {}) {
  return withLogLock(async () => {
    let raw = "";
    try { raw = await readFile(paths.logsFile, "utf8"); } catch (e) { if (e.code !== "ENOENT") throw e; }
    const body = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
    const cut = body.lastIndexOf("\n");
    const lastLine = body.slice(cut + 1);
    let last = null;
    try { last = lastLine ? JSON.parse(lastLine) : null; } catch {}
    const fresh = last && entry.mergeKey && last.mergeKey === entry.mergeKey
      && (Date.parse(entry.at) - Date.parse(last.at)) < windowMs;
    if (!fresh) {
      await appendFile(paths.logsFile, JSON.stringify(entry) + "\n", "utf8");
      return entry;
    }
    const merged = merge ? merge(last, entry) : { ...entry, id: last.id, inverse: last.inverse };
    const head = cut >= 0 ? body.slice(0, cut + 1) : "";
    await writeFile(paths.logsFile, head + JSON.stringify(merged) + "\n", "utf8");
    return merged;
  });
}
export async function readAllLogs() {
  const raw = await readFile(paths.logsFile, "utf8");
  if (!raw.trim()) return [];
  // newest-first to match the frontend reducer's prepend convention
  return raw.split("\n").filter(Boolean).map(line => JSON.parse(line)).reverse();
}
export async function findLogById(id) {
  const all = await readAllLogs();
  return all.find(l => l.id === id) || null;
}

// ---- Filters ----
// Single JSON blob — small and entirely overwritten on each PUT.
export async function readFilters() {
  const raw = await readJson(paths.filtersFile);
  if (!raw) return { ...DEFAULT_FILTERS };
  // Merge with defaults so older files don't lose newly-added keys.
  return { ...DEFAULT_FILTERS, ...raw };
}
export async function writeFilters(filters) {
  // Whitelist known keys + coerce types so we never persist random junk from
  // a misbehaving client.
  const safe = { ...DEFAULT_FILTERS };
  if (filters && typeof filters === "object") {
    if (typeof filters.stage === "string")      safe.stage = filters.stage;
    if (Array.isArray(filters.companyStage))    safe.companyStage = filters.companyStage.filter(s => typeof s === "string");
    if (Array.isArray(filters.headcountBands))  safe.headcountBands = filters.headcountBands.filter(s => typeof s === "string");
    if (Array.isArray(filters.fitBands))        safe.fitBands = filters.fitBands.filter(s => typeof s === "string");
    if (Array.isArray(filters.sources))         safe.sources = filters.sources.filter(s => typeof s === "string");
    if (Array.isArray(filters.salaryBands))     safe.salaryBands = filters.salaryBands.filter(s => typeof s === "string");
    if (Array.isArray(filters.roleTypes))       safe.roleTypes = filters.roleTypes.filter(s => typeof s === "string");
    if (typeof filters.hqQuery === "string")    safe.hqQuery = filters.hqQuery;
    if (typeof filters.remoteOnly === "boolean") safe.remoteOnly = filters.remoteOnly;
    if (typeof filters.search === "string")     safe.search = filters.search;
    // Sort keys. sortKey is left open (any string) so adding new SORT_OPTIONS
    // in the future doesn't require touching this whitelist.
    if (typeof filters.sortKey === "string")    safe.sortKey = filters.sortKey;
    if (filters.sortDir === "asc" || filters.sortDir === "desc") safe.sortDir = filters.sortDir;
    if (typeof filters.pinnedFirst === "boolean") safe.pinnedFirst = filters.pinnedFirst;
  }
  await writeJson(paths.filtersFile, safe);
  return safe;
}

// ---- Experience corpus ----
export async function readExperienceManifest() {
  const file = path.join(paths.experienceDir, "manifest.json");
  if (!existsSync(file)) return null;
  return JSON.parse(await readFile(file, "utf8"));
}

export async function listExperienceSlugs() {
  const manifest = await readExperienceManifest();
  if (!manifest?.experiences) return [];
  return Object.keys(manifest.experiences);
}

const FILES_FOR_EMPLOYER = [
  "overview.md", "case-study.md", "skills.md", "metrics.md",
  "projects.md", "team-and-scope.md", "challenges.md", "tools-and-stack.md",
];

export async function listExperienceFiles(slug) {
  const dir = path.join(paths.experienceDir, slug);
  if (!existsSync(dir)) return [];
  // Use the canonical file order (matches the manifest), filtered to existing files.
  const files = [];
  for (const name of FILES_FOR_EMPLOYER) {
    const fp = path.join(dir, name);
    if (existsSync(fp)) {
      const { size, mtime } = await import("node:fs").then(m => new Promise((res, rej) => m.stat(fp, (e, s) => e ? rej(e) : res(s))));
      files.push({ name, size, mtime: mtime?.toISOString?.() });
    }
  }
  return files;
}

export async function readExperienceFile(slug, filename) {
  if (!isSafeFilename(filename)) throw new Error("invalid filename");
  if (!isSafeFilename(slug))     throw new Error("invalid slug");
  const fp = path.join(paths.experienceDir, slug, filename);
  if (!existsSync(fp)) return null;
  const content = await readFile(fp, "utf8");
  return { content, frontmatter: parseFrontmatter(content) };
}

export async function writeExperienceFile(slug, filename, content) {
  if (!isSafeFilename(filename)) throw new Error("invalid filename");
  if (!isSafeFilename(slug))     throw new Error("invalid slug");
  const dir = path.join(paths.experienceDir, slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), content, "utf8");
}

export async function readPreInc42() {
  const fp = path.join(paths.experienceDir, "pre_inc42.md");
  if (!existsSync(fp)) return null;
  return readFile(fp, "utf8");
}

export async function writePreInc42(content) {
  const fp = path.join(paths.experienceDir, "pre_inc42.md");
  await mkdir(paths.experienceDir, { recursive: true });
  await writeFile(fp, content, "utf8");
}

function isSafeFilename(name) {
  return typeof name === "string" && name.length > 0 && !name.includes("/") && !name.includes("\\") && !name.includes("..");
}

function parseFrontmatter(content) {
  if (!content.startsWith("---\n")) return null;
  const end = content.indexOf("\n---", 4);
  if (end < 0) return null;
  try { return yaml.load(content.slice(4, end)) || null; } catch { return null; }
}

// ---- Generation reconciliation ----
// Called once on server boot. Any application whose genStatus is still
// queued/running was being generated by a process that no longer exists (the
// server just restarted, killing its claude child). Mark those failed so the
// progress tray offers a one-click retry from the saved inputs.
export async function reconcileOrphanedGenerations() {
  const apps = await listApps();
  let n = 0;
  for (const a of apps) {
    const st = a.genStatus?.state;
    if (st === "queued" || st === "running") {
      a.genStatus = {
        ...a.genStatus,
        state: "failed",
        stage: "failed",
        progress: 1,
        error: "Interrupted by server restart",
      };
      a.updatedAt = new Date().toISOString();
      await writeApp(a);
      await appendLog({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, at: a.updatedAt, kind: "error", appId: a.id,
        title: `Draft interrupted — ${a.company || a.id}`,
        detail: `${a.role ? a.role + " · " : ""}The server restarted mid-draft. Retry it from the progress tray.`,
        restorable: false,
      });
      n++;
    }
  }
  return n;
}

// ---- Reset ----
export async function wipeAll() {
  await rm(dataDir, { recursive: true, force: true });
  await ensureLayout();
}

// ---- Assemble full state for the frontend reducer ----
export async function assembleState() {
  const [profile, applications, docs, logs, filters] = await Promise.all([
    readProfile(),
    listApps(),
    listDocs(),
    readAllLogs(),
    readFilters(),
  ]);

  const documents = {};
  for (const d of docs) documents[d.id] = d;

  return {
    profile,
    applications,
    documents,
    logs,
    filters,
    settings: { density: "comfortable", lastSync: new Date().toISOString() },
  };
}

// ---- helpers ----
async function readJson(p) {
  try { return JSON.parse(await readFile(p, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return null; throw e; }
}
async function writeJson(p, obj) {
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, JSON.stringify(obj, null, 2), "utf8");
}
async function safeUnlink(p) {
  try { await unlink(p); } catch (e) { if (e.code !== "ENOENT") throw e; }
}

export const STORE_PATHS = paths;
