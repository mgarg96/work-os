import { appendLog, readAllLogs, findLogById, readApp, writeApp, readDoc, writeDoc, writeProfile, writeExperienceFile, writePreInc42, readCandidate, writeCandidate } from "../store.mjs";
import { newLogId } from "../ids.mjs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const PROMPTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "prompts");

export default async function logsRoutes(app) {
  app.get("/api/logs", async (req) => {
    const { app: appId, kind, limit } = req.query || {};
    let logs = await readAllLogs();
    if (appId) logs = logs.filter(l => l.appId === appId);
    if (kind)  logs = logs.filter(l => l.kind === kind);
    if (limit) logs = logs.slice(0, Number(limit));
    return logs;
  });

  app.post("/api/logs", async (req) => {
    const entry = {
      id: req.body?.id || newLogId(),
      at: req.body?.at || new Date().toISOString(),
      ...(req.body || {}),
    };
    await appendLog(entry);
    return entry;
  });

  app.post("/api/logs/:id/revert", async (req, reply) => {
    const log = await findLogById(req.params.id);
    if (!log) { reply.code(404); return { error: "no such log" }; }
    if (!log.restorable) { reply.code(400); return { error: "log not restorable" }; }
    if (!log.inverse) { reply.code(400); return { error: "log has no inverse" }; }

    const at = new Date().toISOString();
    const inv = log.inverse;
    let revertSummary = "Reverted: " + log.title;

    try {
      if (inv.kind === "profile-replace") {
        await writeProfile(inv.payload.profile);
      } else if (inv.kind === "stage-move") {
        const a = await readApp(inv.payload.appId);
        if (a) {
          a.stage = inv.payload.fromStage;
          a.updatedAt = at;
          // Don't unset submittedAt — that's an irreversible record
          await writeApp(a);
        }
      } else if (inv.kind === "doc-restore") {
        // Legacy revert path — used by older log entries before Phase 14.
        const doc = await readDoc(inv.payload.docId);
        if (doc) {
          const src = (doc.versions || []).find(v => v.id === inv.payload.versionId);
          if (src && src.content) {
            const merged = { ...doc, approvedAt: null, approvedVersionId: null };
            if (doc.type === "cv") merged.sections = src.content.sections || [];
            else merged.body = src.content.body || "";
            await writeDoc(merged);
          }
        }
      } else if (inv.kind === "doc-content-replace") {
        const doc = await readDoc(inv.payload.docId);
        if (doc) {
          const before = inv.payload.before || {};
          const merged = { ...doc, approvedAt: null, approvedVersionId: null };
          for (const k of ["body", "sections", "title", "subject", "addressee", "question"]) {
            if (before[k] !== undefined) merged[k] = before[k];
          }
          await writeDoc(merged);
        }
      } else if (inv.kind === "company-meta-edit") {
        // Re-apply the snapshot of company fields captured before the edit.
        const a = await readApp(inv.payload.appId);
        if (a) {
          const before = inv.payload.before || {};
          const merged = { ...a, ...before, updatedAt: at };
          await writeApp(merged);
        }
      } else if (inv.kind === "prompt-replace") {
        const name = inv.payload?.name || "";
        if (!/^[\w-]+$/.test(name)) throw new Error("bad prompt name");
        await writeFile(path.join(PROMPTS_DIR, `${name}.md`), inv.payload.content, "utf8");
      } else if (inv.kind === "candidate-restore") {
        // A dismissed candidate: put it back unless it was re-added since.
        const c = inv.payload.candidate;
        if (c?.id && !(await readCandidate(c.id))) await writeCandidate(c);
        revertSummary = `Restored candidate — ${c?.posting?.company || ""}`;
      } else if (inv.kind === "experience-replace") {
        if (inv.payload.slug === "_pre") await writePreInc42(inv.payload.content);
        else await writeExperienceFile(inv.payload.slug, inv.payload.file, inv.payload.content);
      } else {
        reply.code(400); return { error: `unknown inverse kind: ${inv.kind}` };
      }
    } catch (e) {
      reply.code(500); return { error: e.message };
    }

    const revertLog = {
      id: newLogId(), at,
      kind: "edit",
      appId: log.appId,
      title: revertSummary,
      detail: log.detail || "",
      restorable: false,
    };
    await appendLog(revertLog);
    return { ok: true, revertLog };
  });
}
