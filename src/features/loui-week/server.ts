// Loui's week (HC-14), app zone: GET /api/app/loui-week (JSON with ?format=json or Accept: application/json, else the A4 page)
// and GET /api/app/loui-week/print (always the A4 page). ?week=YYYY-MM-DD picks any day in the wanted week (Monday start).
import { Hono, type Context } from "hono";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import type { AppEnv, Feature } from "../../platform/feature";
import { buildLouiWeek, isCivil, louiKid, mondayOf, renderPrint } from "./domain/week";

const app = new Hono<AppEnv>();

async function load(c: Context<AppEnv>) {
  const q = c.req.query("week");
  if (q !== undefined && !isCivil(q)) return null;
  const s = createStore(c.get("db"), c.get("clock"));
  const [dates, cards, kids] = await Promise.all([s.listDates(), s.listCards(), s.kids()]);
  return buildLouiWeek({ monday: mondayOf(q ?? todayLocal(c.get("clock"))), dates, cards, loui: louiKid(kids)?.id });
}

app.get("/loui-week", async (c) => {
  const w = await load(c);
  if (!w) return c.json({ error: "invalid_week" }, 400);
  if (c.req.query("format") === "json" || (c.req.header("accept") ?? "").includes("application/json")) return c.json(w);
  return c.html(renderPrint(w));
});

app.get("/loui-week/print", async (c) => {
  const w = await load(c);
  return w ? c.html(renderPrint(w)) : c.json({ error: "invalid_week" }, 400);
});

export const feature: Feature = { routes: { app } };
