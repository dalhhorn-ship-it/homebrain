// Views API (app zone, /api/app/views/*): read models per tab for the signed-in parent, plus card moves and ticks.
// Every route sits behind the parent session guard; `me` always comes from the session, never from the request.
import { readJsonCapped } from "../../platform/body";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { cardInput, OWNERS, ValidationError, type CardRow, type SummaryRow } from "../../core/model";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import type { AppEnv, Feature } from "../../platform/feature";
import { currentParent } from "../auth/server";
import { listEntries } from "../schedule/server";
import { devLogin } from "./demo";
import { buildCalendar, dateDeletable, buildOverview, buildTasks, buildTests, columnOf, COLUMNS, statusFor, testDays, toCardView, toDateView, toSummaryView, type Me } from "./domain/views";

const app = new Hono<AppEnv>();
const store = (c: Context<AppEnv>) => createStore(c.get("db"), c.get("clock"));
/** Single-card response: carries testDay like the list views do. */
async function cardView(s: ReturnType<typeof createStore>, card: CardRow) {
  const d = card.test_date_id ? await s.getDate(card.test_date_id) : null;
  return toCardView(card, null, undefined, testDays(d ? [d] : []));
}
const me = (c: Context<AppEnv>): Me => currentParent(c)!.owner;

app.get("/views/overview", async (c) => {
  const s = store(c);
  const [dates, cards, summaries, review, mail, entries] = await Promise.all([s.listDates(), s.listCards(), listSummaries(c), s.listReviewItems("open"), s.mailSources(), listEntries(c.get("db"))]);
  return c.json({ ...buildOverview({ me: me(c), today: todayLocal(c.get("clock")), dates, cards, summaries, reviewOpen: review.length, reviewDates: review.filter((r) => r.target_type === "date").map((r) => r.target_id), mail, entries }), kids: await s.kids() });
});

app.get("/views/calendar", async (c) => {
  const s = store(c);
  const [dates, kids, mail, entries] = await Promise.all([s.listDates(), s.kids(), s.mailSources(), listEntries(c.get("db"))]);
  const today = todayLocal(c.get("clock"));
  return c.json({ me: me(c), today, kids, dates: buildCalendar(dates, mail, entries, today) });
});

app.get("/views/tests", async (c) => {
  const s = store(c);
  const [dates, cards, kids, mail] = await Promise.all([s.listDates(), s.listCards(), s.kids(), s.mailSources()]);
  return c.json({ me: me(c), kids, tests: buildTests(dates, cards, todayLocal(c.get("clock")), mail) });
});

app.get("/views/tasks", async (c) => {
  const s = store(c);
  const [cards, kids, sources, mail, dates] = await Promise.all([s.listCards(), s.kids(), s.cardSources(), s.mailSources(), s.listDates()]);
  return c.json({ me: me(c), kids, cards: buildTasks(cards, sources, mail, dates) });
});

app.get("/views/news", async (c) => {
  const [summaries, kids] = await Promise.all([listSummaries(c), store(c).kids()]);
  return c.json({ me: me(c), kids, news: summaries.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(toSummaryView) });
});

async function listSummaries(c: Context<AppEnv>) {
  // sender = address of the processed mail behind the summary (the heading falls back to it: the subject is not stored)
  const rows = await c.get("db").prepare(
    "SELECT s.*, (SELECT p.sender FROM source_links l JOIN processed_mail p ON p.message_id = l.ref WHERE l.item_type = 'summary' AND l.item_id = s.id AND l.kind = 'mail' LIMIT 1) AS sender FROM summaries s ORDER BY s.created_at DESC, s.id LIMIT 200",
  ).all<SummaryRow & { sender: string | null }>();
  return rows.results;
}

const patch = z.object({
  column: z.enum(COLUMNS), owner: z.enum(OWNERS), title: cardInput.shape.title, notes: z.string().max(4000),
  due: cardInput.shape.due, kidId: cardInput.shape.kidId, placeAfter: z.string().min(1).max(100).nullable(),
}).partial().strict().refine((v) => Object.values(v).some((x) => x !== undefined), "nothing to change");
const create = z.object({ title: cardInput.shape.title, column: z.enum(COLUMNS).optional(), owner: z.enum(OWNERS).optional() }).strict();
const tick = z.object({ done: z.boolean() }).strict();

async function readJson(c: Context<AppEnv>): Promise<unknown> {
  return readJsonCapped(c);
}

/** Edit, move and/or reassign a card. Moving to Klaar marks it done; moving elsewhere reopens it. `placeAfter` (card id in the target column, null = top) sets the order; the server computes the position. */
app.patch("/views/cards/:id", async (c) => {
  const v = patch.safeParse(await readJson(c));
  if (!v.success) return c.json({ error: "invalid" }, 400);
  const s = store(c);
  const id = c.req.param("id");
  const cur = await s.getCard(id);
  if (!cur || cur.column === "deleted") return c.json({ error: "not_found" }, 404);
  const { column, placeAfter, ...fields } = v.data;
  try {
    if (placeAfter === id) throw new ValidationError("cannot place a card after itself");
    // One batch: a bad placement (checked against the same column notion as placeCard) or a failed write changes nothing.
    const target = column ?? columnOf(cur);
    await s.editCard(id, fields, placeAfter !== undefined || target !== columnOf(cur) ? { column: target, placeAfter: placeAfter ?? null } : undefined);
  } catch (e) {
    if (e instanceof ValidationError) return c.json({ error: "invalid" }, 400);
    throw e;
  }
  return c.json({ card: await cardView(s, (await s.getCard(id))!) });
});

/** Create a card at the top of a column (default Te doen). */
app.post("/views/cards", async (c) => {
  const v = create.safeParse(await readJson(c));
  if (!v.success) return c.json({ error: "invalid" }, 400);
  const column = v.data.column ?? "todo";
  const s = store(c);
  const { card } = await s.createCard({ title: v.data.title, column, owner: v.data.owner, status: statusFor(column) });
  return c.json({ card: await cardView(s, card) }, 201);
});

/** Tick or untick a card (a practise moment). */
app.post("/views/cards/:id/tick", async (c) => {
  const v = tick.safeParse(await readJson(c));
  if (!v.success) return c.json({ error: "invalid" }, 400);
  const id = c.req.param("id");
  const cur = await store(c).getCard(id);
  if (!cur || cur.column === "deleted") return c.json({ error: "not_found" }, 404);
  await store(c).setCardDone(id, v.data.done);
  return c.json({ card: await cardView(store(c), (await store(c).getCard(id))!) });
});

/** HC-53: mark a Date approved by the BSO/school (confirmed + approved_at), or take the approval away (status stays). Both idempotent. */
for (const [verb, on] of [["approve", true], ["unapprove", false]] as const) {
  app.post(`/dates/:id/${verb}`, async (c) => {
    const s = store(c);
    const id = c.req.param("id");
    const r = await s.setDateApproved(id, on);
    if (r === "not_found") return c.json({ error: "not_found" }, 404);
    if (r === "rejected") return c.json({ error: "rejected" }, 409);
    return c.json({ date: toDateView((await s.getDate(id))!) });
  });
}

/**
 * HC-61 / ADR 0022: soft delete of a Date (status "rejected": hidden everywhere, and a later mail with the same content still finds the row, so it
 * is not created again) and its undo (`restore` puts back the status the parent saw). Rows that may not be deleted answer 409 (dateDeletable).
 */
app.post("/dates/:id/remove", async (c) => {
  const s = store(c);
  const id = c.req.param("id");
  const row = await s.getDate(id);
  if (!row) return c.json({ error: "not_found" }, 404);
  if (!dateDeletable(toDateView(row))) return c.json({ error: "not_deletable" }, 409);
  if (row.status === "rejected") return c.json({ error: "already_removed" }, 409);
  const r = await s.removeDate(id);
  return c.json({ ok: true, previous: r?.previous ?? row.status });
});
const restoreDate = z.object({ status: z.enum(["proposed", "confirmed"]) }).strict();
app.post("/dates/:id/restore", async (c) => {
  const v = restoreDate.safeParse(await readJson(c));
  if (!v.success) return c.json({ error: "invalid" }, 400);
  const r = await store(c).restoreDate(c.req.param("id"), v.data.status);
  if (r === "not_found") return c.json({ error: "not_found" }, 404);
  if (r === "not_removed") return c.json({ error: "not_removed" }, 409);
  return c.json({ ok: true });
});

/** HC-61: soft delete of a card (parked in column "deleted", hidden everywhere, its system key keeps mail from recreating it) and the undo. */
app.post("/views/cards/:id/remove", async (c) => {
  if (!(await store(c).removeCard(c.req.param("id")))) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});
const restoreCard = z.object({ column: z.enum(COLUMNS) }).strict();
app.post("/views/cards/:id/restore", async (c) => {
  const v = restoreCard.safeParse(await readJson(c));
  if (!v.success) return c.json({ error: "invalid" }, 400);
  if ((await store(c).restoreCard(c.req.param("id"), v.data.column)) === "not_found") return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});

// Local demo only: seeds invented data and arms the stand-in sign-in. Answers 404 anywhere else.
const pub = new Hono<AppEnv>();
pub.get("/dev-login", async (c) => {
  const e = c.get("env"), host = new URL(c.req.url).hostname;
  if (e.ENVIRONMENT !== "development" || e.AUTH_PROVIDER !== "standin" || (host !== "localhost" && host !== "127.0.0.1")) return c.json({ error: "not_found" }, 404);
  await devLogin(c.get("db"), c.get("clock"));
  return c.redirect("/auth/login", 302);
});

export const feature: Feature = { routes: { app, public: pub } };
