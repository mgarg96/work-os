// In-memory job queue for async work (scrape + tailor pipelines).
// Disposable: not persisted across restarts.
import { newJobId } from "./ids.mjs";

const STAGES = ["queued", "scraping", "extracting", "positioning", "drafting-cl", "drafting-cv", "assembling-cv", "reviewing-cv", "refining-about", "evaluating-fit", "complete", "failed"];
const STAGE_PROGRESS = {
  "queued":         0.05,
  "scraping":       0.15,
  "extracting":     0.30,
  "positioning":    0.25,
  "drafting-cl":    0.55,
  "drafting-cv":    0.80,
  "assembling-cv":  0.82,
  "reviewing-cv":   0.88,
  "refining-about": 0.91,
  "evaluating-fit": 0.93,
  "complete":       1.00,
  "failed":         1.00,
};

const jobs = new Map();

export function createJob(extra = {}) {
  const id = newJobId();
  // `extra` lets callers tag a job (e.g. {kind:"scrape", url}) so it can be
  // listed/filtered later; back-compatible with the no-arg generation calls.
  jobs.set(id, { id, stage: "queued", progress: STAGE_PROGRESS["queued"], at: Date.now(), ...extra });
  return id;
}

export function setStage(id, stage, extra = {}) {
  const j = jobs.get(id);
  if (!j) return;
  j.stage = stage;
  j.progress = STAGE_PROGRESS[stage] ?? j.progress;
  if (extra.message)    j.message = extra.message;
  if (extra.sufficient !== undefined) j.sufficient = extra.sufficient;
}

export function complete(id, result) {
  const j = jobs.get(id);
  if (!j) return;
  j.stage = "complete";
  j.progress = 1.0;
  j.result = result;
  j.completedAt = Date.now();
}

export function fail(id, error) {
  const j = jobs.get(id);
  if (!j) return;
  j.stage = "failed";
  j.progress = 1.0;
  j.error = (error && error.message) || String(error);
  j.errorKind = error?.kind || "Error";
  if (error && error.fetched) j.fetched = error.fetched;  // surfaced to the wizard
  j.completedAt = Date.now();
}

export function getJob(id) {
  return jobs.get(id) || null;
}

// All jobs, newest first. Callers filter by `kind` (e.g. the scrape queue).
export function listJobs() {
  return [...jobs.values()].sort((a, b) => (b.at || 0) - (a.at || 0));
}

// Mark a job as taken off its queue (e.g. a scrape the user drafted/dismissed).
export function markConsumed(id) {
  const j = jobs.get(id);
  if (j) j.consumed = true;
}

export function _stages() { return [...STAGES]; }
