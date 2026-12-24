// Resume playbook (Profile → "Resume playbook"): standing CV rules + facts.
import { readPlaybook, writePlaybook } from "../playbook.mjs";
import { appendLog } from "../store.mjs";
import { newLogId } from "../ids.mjs";

export default async function playbookRoutes(app) {
  app.get("/api/playbook", async () => readPlaybook());

  app.put("/api/playbook", async (req, reply) => {
    const body = req.body;
    if (!body || typeof body !== "object") { reply.code(400); return { error: "expected JSON body" }; }
    const prev = await readPlaybook();
    const next = await writePlaybook(body);
    await appendLog({
      id: newLogId(), at: new Date().toISOString(), kind: "profile",
      title: "Updated resume playbook",
      detail: `${next.rules.length} rule${next.rules.length === 1 ? "" : "s"} (was ${prev.rules.length}), ${next.facts.length} fact${next.facts.length === 1 ? "" : "s"} (was ${prev.facts.length})`,
      restorable: false,
    }).catch(() => {});
    return next;
  });
}
