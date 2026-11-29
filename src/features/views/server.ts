// Views API (app zone, /api/app/views/*): read models per tab for the signed-in parent, plus card moves and ticks.
// Every route sits behind the parent session guard; `me` always comes from the session, never from the request.
import { Hono, type Context } from "hono";
import { z } from "zod";
import { OWNERS, type SummaryRow } from "../../core/model";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import type { AppEnv, Feature } from "../../platform/feature";
import { currentParent } from "../auth/server";
import { devLogin } from "./demo";
import { buildCalendar, buildOverview, buildTasks, buildTests, columnOf, COLUMNS, statusFor, toCardView, toSummaryView, type Me } from "./domain/views";

const app = new Hono<AppEnv>();
const store = (c: Context<AppEnv>) => createStore(c.get("db"), c.get("clock"));
const me = (c: Context<AppEnv>): Me => currentParent(c)!.owner;

app.get("/views/overview", async (c) => {
  const s = store(c);
  const [dates, cards, summaries, review] = await Promise.all([s.listDates(), s.listCards(), listSummaries(c), s.listReviewItems("open")]);
  return c.json({ ...buildOverview({ me: me(c), today: todayLocal(c.get("clock")), dates, cards, summaries, reviewOpen: review.length }), kids: await s.kids() });
});

app.get("/views/calendar", async (c) => {
  const s = store(c);
  const [dates, kids] = await Promise.all([s.listDates(), s.kids()]);
  return c.json({ me: me(c), today: todayLocal(c.get("clock")), kids, dates: buildCalendar(dates) });
});

app.get("/views/tests", async (c) => {
  const s = store(c);
  const [dates, cards, kids] = await Promise.all([s.listDates(), s.listCards(), s.kids()]);
  return c.json({ me: me(c), kids, tests: buildTests(dates, cards, todayLocal(c.get("clock"))) });
});

app.get("/views/tasks", async (c) => {
  const s = store(c);
  const [cards, kids] = await Promise.all([s.listCards(), s.kids()]);
  return c.json({ me: me(c), kids, cards: buildTasks(cards) });
});

app.get("/views/news", async (c) => {
  const [summaries, kids] = await Promise.all([listSummaries(c), store(c).kids()]);
  return c.json({ me: me(c), kids, news: summaries.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(toSummaryView) });
});

async function listSummaries(c: Context<AppEnv>) {
  const rows = await c.get("db").prepare("SELECT * FROM summaries ORDER BY created_at DESC, id LIMIT 200").all<SummaryRow>();
  return rows.results;
}

const patch = z.object({ column: z.enum(COLUMNS).optional(), owner: z.enum(OWNERS).optional() }).strict()
  .refine((v) => v.column !== undefined || v.owner !== undefined, "nothing to change");
const tick = z.object({ done: z.boolean() }).strict();

async function readJson(c: Context<AppEnv>): Promise<unknown> {
  try { return await c.req.json(); } catch { return null; }
}

/** Move and/or reassign a card. Moving to Klaar marks it done; moving elsewhere reopens it. */
app.patch("/views/cards/:id", async (c) => {
  const v = patch.safeParse(await readJson(c));
  if (!v.success) return c.json({ error: "invalid" }, 400);
  const db = c.get("db");
  const id = c.req.param("id");
  const cur = await store(c).getCard(id);
  if (!cur) return c.json({ error: "not_found" }, 404);
  const column = v.data.column ?? columnOf(cur);
  const owner = v.data.owner ?? cur.owner;
  await db.prepare('UPDATE cards SET "column" = ?, status = ?, owner = ? WHERE id = ?').bind(column, statusFor(column), owner, id).run();
  return c.json({ card: toCardView((await store(c).getCard(id))!) });
});

/** Tick or untick a card (a practise moment). */
app.post("/views/cards/:id/tick", async (c) => {
  const v = tick.safeParse(await readJson(c));
  if (!v.success) return c.json({ error: "invalid" }, 400);
  const id = c.req.param("id");
  const cur = await store(c).getCard(id);
  if (!cur) return c.json({ error: "not_found" }, 404);
  const column = v.data.done ? "done" : "todo";
  await c.get("db").prepare('UPDATE cards SET "column" = ?, status = ? WHERE id = ?').bind(column, statusFor(column), id).run();
  return c.json({ card: toCardView((await store(c).getCard(id))!) });
});

// Local demo only: seeds invented data and arms the stand-in sign-in. Answers 404 anywhere else.
const pub = new Hono<AppEnv>();
pub.get("/dev-login", async (c) => {
  if (c.get("env").ENVIRONMENT !== "development") return c.json({ error: "not_found" }, 404);
  await devLogin(c.get("db"), c.get("clock"));
  return c.redirect("/auth/login", 302);
});

export const feature: Feature = { routes: { app, public: pub } };
