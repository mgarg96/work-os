// Fastify entrypoint — serves the static frontend at the repo root + mounts /api/*.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Fastify from "fastify";
import staticPlugin from "@fastify/static";
import multipartPlugin from "@fastify/multipart";

import { ensureLayout, reconcileOrphanedGenerations, STORE_PATHS } from "./store.mjs";
import stateRoutes from "./routes/state.mjs";
import profileRoutes from "./routes/profile.mjs";
import appsRoutes from "./routes/apps.mjs";
import logsRoutes from "./routes/logs.mjs";
import scrapeRoutes from "./routes/scrape.mjs";
import generateRoutes from "./routes/generate.mjs";
import generationsRoutes from "./routes/generations.mjs";
import docsRoutes from "./routes/docs.mjs";
import experienceRoutes from "./routes/experience.mjs";
import filtersRoutes from "./routes/filters.mjs";
import candidateRoutes from "./routes/candidates.mjs";
import { rescoreStaleCandidates } from "./brief.mjs";
import traceRoutes from "./routes/traces.mjs";
import playbookRoutes from "./routes/playbook.mjs";
import { enterTrace, newRunId } from "./trace.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const dataDir = path.join(repoRoot, "data");
const exportsDir = STORE_PATHS.exportsDir;

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 8787);

// Human name for the run an API request starts (Run History page).
function routeRunLabel(method, url) {
  const u = url.split("?")[0];
  const table = [
    [/regenerate-summary$/, "Regenerate CV summary"],
    [/regenerate-experience$/, "Regenerate CV experience entry"],
    [/regenerate-project$/, "Regenerate CV project"],
    [/regenerate-skills$/, "Regenerate CV skills"],
    [/regenerate-referral-answer$/, "Regenerate referral answer"],
    [/\/docs\/[^/]+\/regenerate$/, "Regenerate cover letter"],
    [/\/apps\/[^/]+\/regenerate$/, "Regenerate application"],
    [/generate-email$/, "Recruiter email"],
    [/generate-linkedin-message$/, "LinkedIn message"],
    [/referral-questions$/, "Referral question"],
    [/refresh-questions$/, "New questions"],
    [/\/docs\/[^/]+\/refine$/, "Refine with Gemini"],
    [/recompute-fit$/, "Recompute fit score"],
    [/\/apps\/[^/]+\/brief$/, "Re-read JD (Read + Fit)"],
    [/ensure-brief$/, "Read + Fit"],
    [/\/candidates\/[^/]+\/lookup$/, "Company lookup (web)"],
    [/\/candidates\/[^/]+\/brief$/, "Re-read JD (Read + Fit)"],
    [/^\/api\/brief$/, "Read + Fit"],
  ];
  for (const [re, label] of table) if (re.test(u)) return label;
  return `${method} ${u}`;
}

function buildServer() {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL || "info" } });

  app.register(staticPlugin, {
    root: repoRoot,
    prefix: "/",
    decorateReply: true,
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith(".jsx")) res.setHeader("Content-Type", "text/babel; charset=utf-8");
    },
  });

  app.register(staticPlugin, {
    root: exportsDir,
    prefix: "/exports/",
    decorateReply: false,
  });

  app.register(multipartPlugin, {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  });

  // Run History: every LLM call made while serving a request is filed under
  // the application / candidate named in the URL, as one run named after the
  // route. Background work (scrape, drafting) sets its own scope.
  app.addHook("onRequest", (req, _reply, done) => {
    if (!req.url.startsWith("/api/") || req.method === "GET") return done();
    const appId = (req.url.match(/app_[a-z0-9]+/) || [])[0];
    const candId = (req.url.match(/cand_[\w-]+?(?=\/|$|\?)/) || [])[0];
    enterTrace({ scope: appId || candId || null, run: newRunId(), runLabel: routeRunLabel(req.method, req.url) }, done);
  });

  app.get("/", (_req, reply) => reply.redirect("/workos.html"));
  // Old page name: keep bookmarks working (the browser carries the #route over).
  app.get("/customprofile.work.html", (_req, reply) => reply.redirect("/workos.html"));

  app.register(stateRoutes);
  app.register(profileRoutes);
  app.register(appsRoutes);
  app.register(logsRoutes);
  app.register(scrapeRoutes);
  app.register(candidateRoutes);
  app.register(traceRoutes);
  app.register(generateRoutes);
  app.register(generationsRoutes);
  app.register(docsRoutes);
  app.register(experienceRoutes);
  app.register(filtersRoutes);
  app.register(playbookRoutes);

  app.get("/api/health", async () => {
    const claudeBin = process.env.CLAUDE_BIN || "claude";
    const claudeOnPath = await which(claudeBin);
    let playwrightReady = false;
    try {
      await import("playwright");
      playwrightReady = true;
    } catch {}
    const browserProfileExists = existsSync(path.join(dataDir, ".browser-profile"));
    return { ok: true, claudeOnPath: !!claudeOnPath, claudeBin: claudeOnPath || claudeBin, playwrightReady, browserProfileExists };
  });

  return app;
}

async function which(bin) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve) => {
    const p = spawn("which", [bin], { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    p.stdout.on("data", (b) => (out += b));
    p.on("close", (code) => resolve(code === 0 ? out.trim() : null));
    p.on("error", () => resolve(null));
  });
}

async function main() {
  await ensureLayout();
  // Fail over any generation runs left mid-flight by a previous process so the
  // tray can offer a retry instead of showing a run that will never finish.
  const orphaned = await reconcileOrphanedGenerations();
  const app = buildServer();
  if (orphaned) app.log.info(`reconciled ${orphaned} orphaned generation(s) → failed (retryable)`);
  rescoreStaleCandidates()
    .then(n => { if (n) app.log.info(`candidate self-heal: re-queued ${n} stuck Read + Fit score(s)`); })
    .catch(() => {});
  try {
    await app.listen({ host: HOST, port: PORT });
    app.log.info(`open http://${HOST}:${PORT}/workos.html`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
