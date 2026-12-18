// Board filter persistence — single JSON blob at data/filters.json.
// Filters are intentionally not per-user (this app is single-user) and not
// versioned: the latest PUT wins and survives refresh + server restart.
import { readFilters, writeFilters } from "../store.mjs";

export default async function filtersRoutes(app) {
  app.get("/api/filters", async () => readFilters());

  app.put("/api/filters", async (req) => {
    return writeFilters(req.body || {});
  });
}
