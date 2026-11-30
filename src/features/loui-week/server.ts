// A kid's week (HC-14, HC-28), app zone: GET /api/app/loui-week (JSON with ?format=json or Accept: application/json, else the A4 page)
// and GET /api/app/loui-week/print (always the A4 page). ?week=YYYY-MM-DD picks any day in the wanted week (Monday start).
// ?kid=<name or id> picks the kid; no kid = Loui (old links keep working); an unknown kid is 404.
import { Hono, type Context } from "hono";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import { PRINT_PAGE_HEADER } from "../../platform/app";
import type { AppEnv, Feature } from "../../platform/feature";
import { listEntries } from "../schedule/server";
import { buildLouiWeek, isCivil, mondayOf, pickKid, PRINT_CSP, renderPrint } from "./domain/week";

const app = new Hono<AppEnv>();

async function load(c: Context<AppEnv>) {
  const q = c.req.query("week");
  if (q !== undefined && !isCivil(q)) return { error: c.json({ error: "invalid_week" }, 400) };
  const s = createStore(c.get("db"), c.get("clock"));
  const [dates, cards, kids, entries] = await Promise.all([s.listDates(), s.listCards(), s.kids(), listEntries(c.get("db"))]);
  const kid = pickKid(kids, c.req.query("kid"));
  if (kid === null) return { error: c.json({ error: "unknown_kid" }, 404) };
  return { week: buildLouiWeek({ monday: mondayOf(q ?? todayLocal(c.get("clock"))), dates, cards, kid: kid?.id, name: kid?.name, kids, entries }) };
}

/** The A4 page carries one inline script (Afdrukken); its own CSP allows that exact script by hash. */
const page = (c: Context<AppEnv>, html: string) => { c.header("Content-Security-Policy", PRINT_CSP); c.header(PRINT_PAGE_HEADER, "1"); return c.html(html); };

app.get("/loui-week", async (c) => {
  const r = await load(c);
  if (r.error) return r.error;
  if (c.req.query("format") === "json" || (c.req.header("accept") ?? "").includes("application/json")) return c.json(r.week);
  return page(c, renderPrint(r.week));
});

app.get("/loui-week/print", async (c) => {
  const r = await load(c);
  return r.error ?? page(c, renderPrint(r.week));
});

export const feature: Feature = { routes: { app } };
