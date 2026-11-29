// Run reports API (app zone, /api/app/runs): newest first list and the Overzicht watch. Read only.
import { Hono } from "hono";
import { createStore } from "../../core/store";
import { localParts } from "../../platform/clock";
import type { AppEnv, Feature } from "../../platform/feature";
import { runExtras } from "./details";
import { buildRunList, watchStatus, type RunExtras } from "./domain/runs";

const app = new Hono<AppEnv>();

app.get("/runs", async (c) => {
  const rows = await createStore(c.get("db"), c.get("clock")).listRunReports();
  const newest = buildRunList(rows).map((r) => r.id);
  const extras: Record<string, RunExtras> = {};
  for (const id of newest) extras[id] = await runExtras(c.get("db"), id);
  return c.json({ runs: buildRunList(rows, extras) });
});

app.get("/runs/watch", async (c) => {
  const rows = await createStore(c.get("db"), c.get("clock")).listRunReports();
  return c.json(watchStatus(rows, c.get("clock").now()));
});

export const feature: Feature = {
  routes: { app },
  jobs: [{
    // Runs every 15 min; logs only in the first quarter of each local hour so the log is not flooded. The visible
    // warning is computed on read (/runs/watch), so this job holds no state and is idempotent.
    name: "missed-run-watch",
    async run({ db, clock, log }) {
      if (localParts(clock.now()).minute >= 15) return;
      const w = watchStatus(await createStore(db, clock).listRunReports(), clock.now());
      if (w.warning) log.error("missed_run", { code: w.warning, count: w.hoursSince ?? 0 });
    },
  }],
};
