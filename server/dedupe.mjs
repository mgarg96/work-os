// Duplicate-application guard. One job posting = one application, at any
// stage (generating, drafting, submitted, …). A new URL is a duplicate if it
// resolves to the same job key as an existing application, or as a scrape
// that is still sitting in the New Application queue.
//
// Job key: LinkedIn URLs collapse to their job id (so /jobs/view/123,
// /jobs/view/some-title-123 and ?currentJobId=123 all match); any other URL
// is keyed on host (minus www) + path, lower-cased, trailing slash dropped —
// query strings are ignored since they're almost always tracking params.
// Local-file "URLs" (file:///…) never match anything.
import * as Jobs from "./jobs.mjs";
import { listApps, listCandidates } from "./store.mjs";
import { linkedInJobId } from "./scrape.mjs";

export function jobKey(url) {
  if (!url || typeof url !== "string") return null;
  const id = linkedInJobId(url.trim());
  if (id) return `linkedin:${id}`;
  try {
    const u = new URL(url.trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    return `url:${u.hostname.replace(/^www\./i, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch { return null; }
}

/** First existing application for the same job, or null. */
export async function findDuplicateApp(url) {
  const key = jobKey(url);
  if (!key) return null;
  const apps = await listApps();
  const hit = apps.find(a => jobKey(a.url) === key);
  if (!hit) return null;
  return {
    id: hit.id, company: hit.company || "", role: hit.role || "", stage: hit.stage || "",
    generating: !!hit.genStatus, genState: hit.genStatus?.state || null,
  };
}

/** A still-visible scrape-queue row for the same job, or null. */
export function findDuplicateScrape(url) {
  const key = jobKey(url);
  if (!key) return null;
  const hit = Jobs.listJobs().find(j => j.kind === "scrape" && !j.consumed && jobKey(j.url) === key);
  return hit ? { id: hit.id, url: hit.url } : null;
}

/** 409 body describing the duplicate, or null if the URL is new. */
export async function duplicateResponse(url, { checkQueue = true } = {}) {
  const app = await findDuplicateApp(url);
  if (app) {
    const where = app.generating
      ? (app.genState === "failed" ? "its generation failed — retry or dismiss it from the progress tray" : "it is still being generated")
      : (app.stage ? `stage: ${app.stage}` : "on your board");
    return {
      error: `You already have an application for this job — ${app.company}${app.role ? `, ${app.role}` : ""} (${where}).`,
      kind: "Duplicate",
      duplicate: { type: "application", ...app },
    };
  }
  if (checkQueue) {
    const key = jobKey(url);
    const cand = key ? (await listCandidates()).find(c => jobKey(c.url) === key) : null;
    if (cand) {
      return {
        error: `This job is already in your Candidates — ${cand.posting?.company || ""}${cand.posting?.title ? `, ${cand.posting.title}` : ""}.`,
        kind: "Duplicate",
        duplicate: { type: "candidate", id: cand.id, url: cand.url },
      };
    }
    const scrape = findDuplicateScrape(url);
    if (scrape) {
      return {
        error: "This job is already in the queue below.",
        kind: "Duplicate",
        duplicate: { type: "scrape", ...scrape },
      };
    }
  }
  return null;
}
