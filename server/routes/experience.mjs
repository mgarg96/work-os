import {
  readExperienceManifest, listExperienceSlugs, listExperienceFiles,
  readExperienceFile, writeExperienceFile, readPreInc42, writePreInc42,
  appendLog,
} from "../store.mjs";
import { newLogId } from "../ids.mjs";

export default async function experienceRoutes(app) {
  // Combined manifest + per-slug file index — used by the Profile page chip + slide-over.
  app.get("/api/experience", async () => {
    const manifest = await readExperienceManifest();
    if (!manifest) return { experiences: {}, slugs: [], hasPre: !!(await readPreInc42()) };
    const slugs = Object.keys(manifest.experiences || {});
    const out = {};
    for (const slug of slugs) {
      const meta = manifest.experiences[slug];
      const files = await listExperienceFiles(slug);
      out[slug] = { ...meta, fileIndex: files };
    }
    return { manifest, experiences: out, slugs, hasPre: !!(await readPreInc42()) };
  });

  app.get("/api/experience/_pre", async () => ({ content: (await readPreInc42()) || "" }));

  app.put("/api/experience/_pre", async (req) => {
    const { content } = req.body || {};
    const before = (await readPreInc42()) || "";
    if (content === before) return { ok: true, unchanged: true };
    await writePreInc42(content || "");
    const at = new Date().toISOString();
    const log = {
      id: newLogId(), at,
      kind: "experience",
      title: "Updated career narrative",
      detail: "pre_inc42.md",
      restorable: true,
      inverse: { kind: "experience-replace", payload: { slug: "_pre", file: "pre_inc42.md", content: before } },
    };
    await appendLog(log);
    return { ok: true, log };
  });

  app.get("/api/experience/:slug/:file", async (req, reply) => {
    const out = await readExperienceFile(req.params.slug, req.params.file);
    if (!out) { reply.code(404); return { error: "not found" }; }
    return out;
  });

  app.put("/api/experience/:slug/:file", async (req, reply) => {
    const { slug, file } = req.params;
    const { content } = req.body || {};
    const before = await readExperienceFile(slug, file);
    if (!before) { reply.code(404); return { error: "not found" }; }
    if (content === before.content) return { ok: true, unchanged: true };
    await writeExperienceFile(slug, file, content);
    const at = new Date().toISOString();
    const log = {
      id: newLogId(), at,
      kind: "experience",
      title: `Updated ${slug} · ${file.replace(/\.md$/, "")}`,
      detail: file,
      restorable: true,
      inverse: { kind: "experience-replace", payload: { slug, file, content: before.content } },
    };
    await appendLog(log);
    return { ok: true, log };
  });
}
