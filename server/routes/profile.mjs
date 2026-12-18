import { readProfile, writeProfile, appendLog } from "../store.mjs";
import { newLogId } from "../ids.mjs";

export default async function profileRoutes(app) {
  app.get("/api/profile", async () => readProfile());

  app.put("/api/profile", async (req, reply) => {
    const body = req.body;
    if (!body || typeof body !== "object") {
      reply.code(400);
      return { error: "expected JSON body" };
    }
    const prev = await readProfile();
    await writeProfile(body);

    const summary = summarizeProfileDiff(prev, body);
    const at = new Date().toISOString();
    const log = {
      id: newLogId(),
      at,
      kind: "profile",
      title: summary.title,
      detail: summary.detail,
      restorable: true,
      inverse: { kind: "profile-replace", payload: { profile: prev } },
    };
    await appendLog(log);
    return { ok: true, log };
  });
}

function summarizeProfileDiff(a, b) {
  const changed = [];
  for (const key of Object.keys(b)) {
    if (JSON.stringify(a?.[key]) !== JSON.stringify(b?.[key])) changed.push(key);
  }
  if (changed.length === 0) return { title: "Updated profile", detail: "(no field changed)" };
  if (changed.length === 1 && changed[0] === "personal") {
    const ap = a?.personal || {}, bp = b?.personal || {};
    const fields = Object.keys(bp).filter(k => JSON.stringify(ap[k]) !== JSON.stringify(bp[k]));
    if (fields.length === 1) return { title: `Updated personal · ${fields[0]}`, detail: "" };
  }
  return { title: "Updated profile", detail: `Changed: ${changed.join(", ")}` };
}
