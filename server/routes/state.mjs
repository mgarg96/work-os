// State hydrate + reset.
import { assembleState, wipeAll, ensureLayout } from "../store.mjs";

export default async function stateRoutes(app) {
  app.get("/api/state", async () => assembleState());

  app.delete("/api/state", async () => {
    await wipeAll();
    await ensureLayout();
    return { ok: true };
  });
}
