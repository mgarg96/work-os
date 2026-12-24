// Run History + Know More API: recorded LLM calls (see trace.mjs) + the prompt library.
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listTraceScopes, readTrace, readTracedPrompt, clearTraces, STEP_LABEL } from "../trace.mjs";
import { readApp, readCandidate, appendOrMergeLog, appendLog } from "../store.mjs";
import { newLogId } from "../ids.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROMPTS_DIR = path.join(__dirname, "..", "prompts");
const INCLUDE_RE = /^\{\{include:\s*([\w.-]+\.md)\s*\}\}\s*$/gm;

// Which pipeline step uses which prompt, and where it is called from.
const PROMPT_USE = {
  "extract-posting":           { step: 1, when: "Step 1, first: turns the fetched page / pasted JD / uploaded file into fields", code: "scrape.mjs#extractPosting" },
  "job-read":                  { step: 1, when: "Step 1, in the background right after a posting is scraped: the job read, requirement match, ATS keywords, fit score and the questions you answer before drafting; also Re-read JD", code: "brief.mjs#buildBrief" },
  "refresh-questions":         { step: 2, when: "Step 2, when a candidate is opened and its questions are older than your latest playbook entry, or from the New questions button: three new questions written from the saved job read and the playbook, without reading the job again", code: "brief.mjs#refreshQuestions" },
  "company-lookup":            { step: 1, when: "Step 1, alongside the job read: a web search on the company, its direction, how the role fits and anything worth knowing before applying. Shown to you only, never sent to the CV writer", code: "brief.mjs#buildLookup" },
  "generate-cl":               { step: null, when: "Only when you ask: editor → Cover letter → Write / Regenerate cover letter", code: "tailor.mjs#regenerateCoverLetterDoc" },
  "generate-cv":               { step: 2, when: "Step 2, when you click Draft CV: decides the pitch, then writes the CV to it", code: "tailor.mjs#callTailor" },
  "review-cv":                 { step: 3, when: "Step 3, right after the CV: reads the draft as the hiring side, fact-checks it, returns a corrected CV", code: "tailor.mjs#reviewCv" },
  "evaluate-fit":              { step: null, when: "Editor → Recompute fit; during drafting only when the application has no fit score yet", code: "fit.mjs#evaluateFit" },
  "refine-gemini":             { step: null, when: "Last step of every draft and of Regenerate summary, for the About only; and Editor → Refine with Gemini, beside each Regenerate button: Google's Gemini rewords one part of a finished draft. It gets the job, the pitch and the CV, not your experience files, and a number or skill that was not already there is rejected", code: "gemini.mjs#refineWithGemini" },
  "regenerate-cv-section":     { step: null, when: "Editor → Regenerate summary / experience / project / skills", code: "tailor.mjs#regenerateCv*" },
  "generate-email":            { step: null, when: "Editor → Email tab", code: "tailor.mjs#generateEmail" },
  "generate-linkedin-message": { step: null, when: "Editor → LinkedIn tab", code: "tailor.mjs#generateLinkedinMessage" },
  "generate-referral-question":{ step: null, when: "Editor → Referral tab", code: "tailor.mjs#generateReferralQuestionAnswer" },
  "enrich-company":            { step: null, when: "scripts/enrich-companies.mjs only", code: "scripts/enrich-companies.mjs" },
};

export default async function traceRoutes(app) {
  app.get("/api/traces", async () => {
    const scopes = await listTraceScopes();
    const out = [];
    for (const s of scopes) {
      let title = null, company = null, kind = "other", exists = false;
      if (s.scope.startsWith("app_")) {
        kind = "application";
        const a = await readApp(s.scope).catch(() => null);
        if (a) { exists = true; title = a.role; company = a.company; }
      } else if (s.scope.startsWith("cand_")) {
        kind = "candidate";
        const c = await readCandidate(s.scope).catch(() => null);
        if (c) { exists = true; title = c.posting?.title; company = c.posting?.company; }
      }
      // Deleted since: recover the names from the recorded extraction.
      if (!exists) {
        const calls = await readTrace(s.scope).catch(() => null);
        const ex = (calls || []).find(c => c.prompt === "extract-posting" && c.ok);
        const m = ex?.output?.match(/<<<JSON>>>([\s\S]*?)<<<\/JSON>>>/);
        try { const p = m ? JSON.parse(m[1]) : null; title = p?.title || null; company = p?.company || null; } catch {}
      }
      out.push({ ...s, kind, exists, title, company });
    }
    out.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    return { scopes: out };
  });

  app.get("/api/traces/:scope", async (req, reply) => {
    const calls = await readTrace(req.params.scope);
    if (!calls) { reply.code(404); return { error: "no trace for this scope" }; }
    calls.sort((a, b) => (a.at || "").localeCompare(b.at || ""));
    // The latest screen review of this application's CV (see tailor.mjs#reviewCv):
    // what the LLM said plus what the code then did with it.
    let review = null;
    if (req.params.scope.startsWith("app_")) {
      const a = await readApp(req.params.scope).catch(() => null);
      review = a?.cvReview || null;
    }
    return { scope: req.params.scope, calls, review };
  });

  // Clear Run History: everything, or one application / candidate. Cannot be
  // undone (the Change log records that it happened, not the contents).
  const logCleared = (detail) => appendLog({
    id: newLogId(), at: new Date().toISOString(), kind: "edit",
    title: "Cleared run history", detail, restorable: false,
  }).catch(() => {});
  app.delete("/api/traces", async () => {
    const removed = await clearTraces();
    if (removed) await logCleared(`${removed} record${removed === 1 ? "" : "s"} of LLM calls removed. Applications and documents are unchanged.`);
    return { ok: true, removed };
  });
  app.delete("/api/traces/:scope", async (req) => {
    const removed = await clearTraces(req.params.scope);
    if (removed) await logCleared(`LLM calls for ${req.params.scope} removed. The application or candidate itself is unchanged.`);
    return { ok: true, removed };
  });

  app.get("/api/trace-prompts/:sha", async (req, reply) => {
    const text = await readTracedPrompt(req.params.sha);
    if (text == null) { reply.code(404); return { error: "prompt snapshot not found" }; }
    return { sha: req.params.sha, text };
  });

  // The live prompt files, with includes listed and expanded.
  app.get("/api/prompts", async () => {
    const files = (await readdir(PROMPTS_DIR)).filter(f => f.endsWith(".md")).sort();
    const prompts = [];
    const includedBy = {};
    for (const f of files) {
      const content = await readFile(path.join(PROMPTS_DIR, f), "utf8");
      const name = f.slice(0, -3);
      const includes = [...content.matchAll(INCLUDE_RE)].map(m => m[1].slice(0, -3));
      for (const inc of includes) (includedBy[inc] ||= []).push(name);
      let expanded = content;
      if (includes.length) {
        expanded = content.replace(INCLUDE_RE, (_, inc) => `<!-- ↓ included from ${inc} -->\n` + (files.includes(inc) ? "" : "(missing)"));
        for (const inc of includes) {
          const body = await readFile(path.join(PROMPTS_DIR, `${inc}.md`), "utf8").catch(() => "(missing)");
          expanded = expanded.replace(`<!-- ↓ included from ${inc}.md -->\n`, `<!-- ↓ included from ${inc}.md -->\n${body.trim()}\n<!-- ↑ end of ${inc}.md -->`);
        }
      }
      prompts.push({ name, file: `server/prompts/${f}`, step: STEP_LABEL[name] || null, use: PROMPT_USE[name] || null, includes, content, expanded, chars: expanded.length });
    }
    for (const p of prompts) p.includedBy = includedBy[p.name] || [];
    return { prompts };
  });

  // Edit a prompt file in place. claudeOneShot reads the file on every call,
  // so the next LLM call uses it (no restart). Saves within 10 minutes merge
  // into one Change log entry whose Revert restores the pre-edit text.
  app.put("/api/prompts/:name", async (req, reply) => {
    const name = req.params.name;
    if (!/^[\w-]+$/.test(name)) { reply.code(400); return { error: "bad prompt name" }; }
    const file = path.join(PROMPTS_DIR, `${name}.md`);
    let before;
    try { before = await readFile(file, "utf8"); } catch { reply.code(404); return { error: "no such prompt" }; }
    const content = req.body?.content;
    if (typeof content !== "string" || !content.trim()) { reply.code(400); return { error: "prompt can't be empty" }; }
    if (content === before) return { ok: true, unchanged: true };
    await writeFile(file, content, "utf8");
    const delta = content.split("\n").length - before.split("\n").length;
    await appendOrMergeLog({
      id: newLogId(), at: new Date().toISOString(), kind: "edit",
      mergeKey: `prompt:${name}`,
      title: `Edited prompt — ${name}.md`,
      detail: `${content.length.toLocaleString()} characters (${delta >= 0 ? "+" : ""}${delta} lines). Used from the next LLM call.`,
      restorable: true,
      inverse: { kind: "prompt-replace", payload: { name, content: before } },
    }, { merge: (prev, next) => ({ ...next, id: prev.id, inverse: prev.inverse }) });
    return { ok: true };
  });
}
