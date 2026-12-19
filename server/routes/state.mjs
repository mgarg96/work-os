// State hydrate. (There is no reset endpoint — the "Reset everything" feature
// was removed; a wipe, if ever needed, is done manually.)
import { assembleState } from "../store.mjs";

export default async function stateRoutes(app) {
  app.get("/api/state", async () => assembleState());
}
