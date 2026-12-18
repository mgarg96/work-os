import * as Jobs from "../jobs.mjs";
import { startScrapeJob, startManualScrapeJob, openBrowserForSignIn } from "../scrape.mjs";
import { extractTextFromFile } from "../jdfile.mjs";
import { duplicateResponse } from "../dedupe.mjs";

export default async function scrapeRoutes(app) {
  app.post("/api/scrape", async (req, reply) => {
    const url = req.body?.url;
    if (!url) { reply.code(400); return { error: "missing url" }; }
    // One posting = one application: refuse a URL that already has an
    // application (any stage) or is already in the scrape queue.
    const dup = await duplicateResponse(url);
    if (dup) { reply.code(409); return dup; }
    const jobId = startScrapeJob({ url });
    return { jobId };
  });

  app.post("/api/scrape/manual", async (req, reply) => {
    const { url, rawText } = req.body || {};
    if (!url || !rawText) { reply.code(400); return { error: "missing url or rawText" }; }
    // Applications only: this path is reached from a failed queue row for the
    // same URL, which may not be marked consumed yet.
    const dup = await duplicateResponse(url, { checkQueue: false });
    if (dup) { reply.code(409); return dup; }
    const jobId = startManualScrapeJob({ url, rawText });
    return { jobId };
  });

  app.post("/api/scrape/file", async (req, reply) => {
    let part;
    try { part = await req.file(); }
    catch (err) { reply.code(400); return { error: err.message || "invalid upload" }; }
    if (!part) { reply.code(400); return { error: "missing file" }; }
    const filename = part.filename || "jd";
    let buf;
    try { buf = await part.toBuffer(); }
    catch (err) {
      const msg = err?.code === "FST_REQ_FILE_TOO_LARGE" ? "file too large (max 10 MB)" : (err.message || "couldn't read upload");
      reply.code(400); return { error: msg };
    }
    let rawText;
    try { rawText = await extractTextFromFile({ filename, buffer: buf }); }
    catch (err) { reply.code(400); return { error: err.message || "couldn't extract file text" }; }
    if (!rawText || rawText.trim().length < 50) {
      reply.code(400); return { error: "couldn't extract enough text from file" };
    }
    const jobId = startManualScrapeJob({ url: `file:///${filename}`, rawText });
    return { jobId };
  });

  app.post("/api/scrape/open-browser", async () => {
    // Returns immediately; the browser stays open until the user closes it.
    const info = await openBrowserForSignIn();
    return { ok: true, ...info };
  });

  app.get("/api/jobs/:id", async (req, reply) => {
    const j = Jobs.getJob(req.params.id);
    if (!j) { reply.code(404); return { error: "no such job" }; }
    return j;
  });

  // ---- Scrape queue (multi-paste) ----
  // Non-consumed scrape jobs, newest first — the wizard polls this to render
  // the queue and to rehydrate it after a refresh.
  app.get("/api/scrapes", async () => {
    const scrapes = Jobs.listJobs()
      .filter(j => j.kind === "scrape" && !j.consumed)
      .map(j => ({
        id:        j.id,
        url:       j.url,
        stage:     j.stage,
        progress:  j.progress,
        error:     j.error || null,
        errorKind: j.errorKind || null,
        title:     j.result?.posting?.title || "",
        company:   j.result?.posting?.company || "",
        briefState: j.brief?.state || null,   // positioning options: running | done | failed
      }));
    return { scrapes };
  });

  // Take a scrape off the queue (drafted or dismissed by the user).
  app.post("/api/scrapes/:id/dismiss", async (req, reply) => {
    const j = Jobs.getJob(req.params.id);
    if (!j) { reply.code(404); return { error: "no such scrape" }; }
    Jobs.markConsumed(req.params.id);
    return { ok: true, id: req.params.id };
  });
}
