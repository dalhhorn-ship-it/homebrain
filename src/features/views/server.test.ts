import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { standinAuth } from "../auth/provider";
import { seedDemo } from "./demo";

type T = ReturnType<typeof createTestApp>;
const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? null;

async function signIn(t: T, email: string): Promise<string> {
  standinAuth.signedInAs = email;
  const login = await t.request("/auth/login");
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, "__Host-hc_oauth")! } });
  return cookieOf(cb, "__Host-hc_session")!;
}
const get = (t: T, cookie: string, path: string) => t.request(`/api/app/views/${path}`, { headers: { Cookie: cookie } });
const send = (t: T, cookie: string, method: string, path: string, body: unknown) =>
  t.request(`/api/app/views/${path}`, { method, body: JSON.stringify(body), headers: { Cookie: cookie, "Content-Type": "application/json", Origin: "http://localhost" } });

beforeEach(() => { standinAuth.signedInAs = null; });

describe("views API", () => {
  it("denies every view without a session", async () => {
    const t = createTestApp();
    for (const p of ["overview", "calendar", "tests", "tasks", "news"]) expect((await t.request(`/api/app/views/${p}`)).status).toBe(401);
    expect((await t.request("/api/app/views/cards/x", { method: "PATCH", body: "{}", headers: { "Content-Type": "application/json", Origin: "http://localhost" } })).status).toBe(401);
  });

  it("returns the overview relative to the signed-in parent", async () => {
    const t = createTestApp();
    await seedDemo(t.db, t.clock);
    const dan = await signIn(t, "parent-a@example.test");
    const partner = await signIn(t, "parent-b@example.test");
    const a = await (await get(t, dan, "overview")).json() as { me: string; myCards: { owner: string }[]; reviewCount: number; dates: unknown[] };
    const b = await (await get(t, partner, "overview")).json() as { me: string; myCards: { owner: string }[] };
    expect(a.me).toBe("Dan");
    expect(b.me).toBe("Partner");
    expect(a.myCards.length).toBeGreaterThan(0);
    expect(a.myCards.every((c) => c.owner === "Dan")).toBe(true);
    expect(b.myCards.every((c) => c.owner === "Partner")).toBe(true);
    expect(a.reviewCount).toBe(2); // hand-seeded one + the fixture mail's low-confidence date
    expect(a.dates.length).toBeGreaterThan(0);
  });

  it("overview carries reviewDateIds: the date of an open review item, not of a resolved one (HC-33 c30)", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    const open = await store.createReviewItem({ targetType: "date", targetId: "date-open", reason: "low_confidence" });
    const done = await store.createReviewItem({ targetType: "date", targetId: "date-done", reason: "low_confidence" });
    await store.setReviewState(done.id, "approved");
    const dan = await signIn(t, "parent-a@example.test");
    const o = await (await get(t, dan, "overview")).json() as { reviewDateIds: string[] };
    expect(Array.isArray(o.reviewDateIds)).toBe(true);
    expect(o.reviewDateIds).toContain("date-open");
    expect(o.reviewDateIds).not.toContain("date-done");
    expect(open.id).not.toBe(done.id);
  });

  it("serves calendar, tests, tasks and news", async () => {
    const t = createTestApp();
    await seedDemo(t.db, t.clock);
    const c = await signIn(t, "parent-a@example.test");
    const cal = await (await get(t, c, "calendar")).json() as { dates: unknown[]; kids: unknown[] };
    expect(cal.dates.length).toBeGreaterThan(5);
    expect(cal.kids).toHaveLength(2);
    const tests = await (await get(t, c, "tests")).json() as { tests: { moments: unknown[] }[] };
    expect(tests.tests).toHaveLength(3); // two hand-seeded + the fixture mail's test
    expect(tests.tests[0]!.moments.length).toBeGreaterThanOrEqual(2);
    expect(((await (await get(t, c, "tasks")).json()) as { cards: unknown[] }).cards.length).toBeGreaterThan(5);
    expect(((await (await get(t, c, "news")).json()) as { news: unknown[] }).news).toHaveLength(5); // two hand-seeded + three imported fixture summaries
  });

  it("news names the sender of the mail behind a summary (the heading falls back to it), null when unknown", async () => {
    const t = createTestApp();
    await seedDemo(t.db, t.clock);
    const c = await signIn(t, "parent-a@example.test");
    const news = ((await (await get(t, c, "news")).json()) as { news: { sender: string | null; text: string }[] }).news;
    expect(news.some((n) => typeof n.sender === "string" && n.sender.includes("@"))).toBe(true);
    expect(news.some((n) => n.sender === null)).toBe(true); // the hand-seeded ones have no mail behind them
    expect(JSON.stringify(news)).not.toMatch(/"subject"/); // the subject is not stored
  });

  it("moves and reassigns a card, visible to the other parent on the next read", async () => {
    const t = createTestApp();
    await seedDemo(t.db, t.clock);
    const dan = await signIn(t, "parent-a@example.test");
    const partner = await signIn(t, "parent-b@example.test");
    const card = (await createStore(t.db, t.clock).listCards()).find((x) => x.title === "Lunchgeld overmaken")!;
    const res = await send(t, dan, "PATCH", `cards/${card.id}`, { column: "doing", owner: "Partner" });
    expect(res.status).toBe(200);
    const tasks = await (await get(t, partner, "tasks")).json() as { cards: { id: string; column: string; owner: string }[] };
    expect(tasks.cards.find((x) => x.id === card.id)).toMatchObject({ column: "doing", owner: "Partner" });
    await send(t, dan, "PATCH", `cards/${card.id}`, { column: "done" });
    expect((await createStore(t.db, t.clock).getCard(card.id))!.status).toBe("done");
    await send(t, dan, "PATCH", `cards/${card.id}`, { column: "todo" });
    expect((await createStore(t.db, t.clock).getCard(card.id))!.status).toBe("open");
  });

  it("rejects bad input, unknown cards, missing origin and wrong content type", async () => {
    const t = createTestApp();
    await seedDemo(t.db, t.clock);
    const c = await signIn(t, "parent-a@example.test");
    const id = (await createStore(t.db, t.clock).listCards())[0]!.id;
    expect((await send(t, c, "PATCH", `cards/${id}`, { column: "nope" })).status).toBe(400);
    expect((await send(t, c, "PATCH", `cards/${id}`, {})).status).toBe(400);
    expect((await send(t, c, "PATCH", `cards/${id}`, { owner: "Dan", extra: 1 })).status).toBe(400);
    expect((await send(t, c, "PATCH", "cards/missing", { column: "doing" })).status).toBe(404);
    expect((await send(t, c, "POST", "cards/missing/tick", { done: true })).status).toBe(404);
    expect((await send(t, c, "POST", `cards/${id}/tick`, { done: "yes" })).status).toBe(400);
    expect((await t.request(`/api/app/views/cards/${id}`, { method: "PATCH", body: "{}", headers: { Cookie: c, "Content-Type": "application/json" } })).status).toBe(403);
    expect((await t.request(`/api/app/views/cards/${id}`, { method: "PATCH", body: "{}", headers: { Cookie: c, "Content-Type": "text/plain", Origin: "http://localhost" } })).status).toBe(415);
  });

  it("ticks and unticks a practise moment", async () => {
    const t = createTestApp();
    await seedDemo(t.db, t.clock);
    const c = await signIn(t, "parent-a@example.test");
    const m = (await createStore(t.db, t.clock).listCards()).find((x) => x.type === "oefenen")!;
    const on = await (await send(t, c, "POST", `cards/${m.id}/tick`, { done: true })).json() as { card: { done: boolean } };
    expect(on.card.done).toBe(true);
    const off = await (await send(t, c, "POST", `cards/${m.id}/tick`, { done: false })).json() as { card: { done: boolean; column: string } };
    expect(off.card).toMatchObject({ done: false, column: "todo" });
  });

  it("demo login exists only in development and seeding is idempotent", async () => {
    const t = createTestApp();
    expect((await t.request("/auth/dev-login")).status).toBe(404);
    const dev = createTestApp({ env: { ENVIRONMENT: "development" } });
    const r = await dev.request("/auth/dev-login");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/auth/login");
    expect(standinAuth.signedInAs).toBe("parent-a@example.test");
    expect((await createTestApp({ env: { ENVIRONMENT: "development", AUTH_PROVIDER: "access" } }).request("/auth/dev-login")).status).toBe(404);
    expect((await dev.request("https://parentos.example.com/auth/dev-login")).status).toBe(404); // TD-015: localhost only
    const n = (await createStore(dev.db, dev.clock).listDates()).length;
    expect(await seedDemo(dev.db, dev.clock)).toBe(false);
    expect((await createStore(dev.db, dev.clock).listDates()).length).toBe(n);
  });

  it("caps app-zone JSON bodies at 64 KB with a 413 (TD-016)", async () => {
    const t = createTestApp();
    const c = await signIn(t, "parent-a@example.test");
    const big = await send(t, c, "POST", "cards", { title: "x".repeat(70_000) });
    expect(big.status).toBe(413);
    expect((await send(t, c, "POST", "cards", { title: "ok" })).status).toBeLessThan(400);
  });

  it("carries testDay on list and single-card responses (HC-34)", async () => {
    const t = createTestApp();
    await seedDemo(t.db, t.clock);
    const dan = await signIn(t, "parent-a@example.test");
    const cards = (await createStore(t.db, t.clock).listCards());
    const oef = cards.find((x) => x.test_date_id)!;
    const plain = cards.find((x) => !x.test_date_id)!;
    const list = await (await get(t, dan, "tasks")).json() as { cards: { id: string; testDay: string | null }[] };
    expect(list.cards.find((x) => x.id === oef.id)!.testDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(list.cards.find((x) => x.id === plain.id)!.testDay).toBeNull();
    const patched = await (await send(t, dan, "PATCH", `cards/${oef.id}`, { title: "Nieuw" })).json() as { card: { testDay: string | null } };
    expect(patched.card.testDay).toBe(list.cards.find((x) => x.id === oef.id)!.testDay);
    const ticked = await (await send(t, dan, "POST", `cards/${oef.id}/tick`, { done: true })).json() as { card: { testDay: string | null } };
    expect(ticked.card.testDay).toBe(patched.card.testDay);
  });
});

describe("date approval routes (HC-53)", () => {
  const post = (t: T, cookie: string | null, path: string) =>
    t.request(`/api/app/dates/${path}`, { method: "POST", body: "{}", headers: { ...(cookie ? { Cookie: cookie } : {}), "Content-Type": "application/json", Origin: "http://localhost" } });
  it("approves, is idempotent, unapproves keeping confirmed, 404 unknown, 401 without session", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    const d = (await store.createDate({ title: "Extra BSO-opvang", start: "2026-12-21", allDay: true, kind: "event", status: "proposed" })).date;
    expect((await post(t, null, `${d.id}/approve`)).status).toBe(401);
    const c = await signIn(t, "parent-a@example.test");
    expect((await post(t, c, "nope/approve")).status).toBe(404);
    expect((await post(t, c, "nope/unapprove")).status).toBe(404);
    expect((await post(t, c, `${d.id}/approve`)).status).toBe(200);
    const first = (await store.getDate(d.id))!;
    expect(first).toMatchObject({ status: "confirmed" });
    expect(first.approved_at).toBeTruthy();
    expect(await store.sourceLinks("date", d.id)).toHaveLength(0);
    expect((await post(t, c, `${d.id}/approve`)).status).toBe(200);
    expect((await store.getDate(d.id))!.approved_at).toBe(first.approved_at);
    const cal = await (await get(t, c, "calendar")).json() as { dates: { id: string; approvedAt: string | null }[] };
    expect(cal.dates.find((x) => x.id === d.id)!.approvedAt).toBe(first.approved_at);
    expect((await post(t, c, `${d.id}/unapprove`)).status).toBe(200);
    expect(await store.getDate(d.id)).toMatchObject({ status: "confirmed", approved_at: null });
    expect((await post(t, c, `${d.id}/unapprove`)).status).toBe(200);
  });
  it("refuses to approve a rejected Date (409, no change) but still unapproves", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    const d = (await store.createDate({ title: "Extra BSO-opvang", start: "2026-12-21", allDay: true, kind: "event", status: "rejected" })).date;
    const c = await signIn(t, "parent-a@example.test");
    expect((await post(t, c, `${d.id}/approve`)).status).toBe(409);
    expect(await store.getDate(d.id)).toMatchObject({ status: "rejected", approved_at: null });
    expect((await post(t, c, `${d.id}/unapprove`)).status).toBe(200);
  });
});

describe("soft delete routes (HC-61, ADR 0022)", () => {
  const post = (t: T, cookie: string | null, path: string, body: unknown = {}) =>
    t.request(`/api/app/${path}`, { method: "POST", body: JSON.stringify(body), headers: { ...(cookie ? { Cookie: cookie } : {}), "Content-Type": "application/json", Origin: "http://localhost" } });
  it("removes a Date softly (status rejected, gone from the calendar), refuses what may not go, restores the status the parent saw", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    const mk = (title: string, o: Record<string, unknown> = {}) => store.createDate({ title, start: "2026-12-21", allDay: true, kind: "event", status: "confirmed", ...o } as never).then((r) => r.date);
    const d = await mk("Ouderavond");
    const hol = await mk("Kerstvakantie", { kind: "holiday" });
    const multi = await mk("Schoolkamp", { end: "2026-12-23" });
    const prop = await mk("Voorstel avond", { status: "proposed" });
    expect((await post(t, null, `dates/${d.id}/remove`)).status).toBe(401);
    const c = await signIn(t, "parent-a@example.test");
    expect((await post(t, c, "dates/nope/remove")).status).toBe(404);
    for (const x of [hol, multi, prop]) { expect((await post(t, c, `dates/${x.id}/remove`)).status).toBe(409); expect((await store.getDate(x.id))!.status).not.toBe("rejected"); }
    expect((await post(t, c, "dates/schedule:s1:2026-12-21/remove")).status).toBe(404);
    const res = await post(t, c, `dates/${d.id}/remove`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, previous: "confirmed" });
    expect((await store.getDate(d.id))!.status).toBe("rejected");
    const cal = await (await get(t, c, "calendar")).json() as { dates: { id: string }[] };
    expect(cal.dates.find((x) => x.id === d.id)).toBeUndefined();
    expect((await post(t, c, `dates/${d.id}/remove`)).status).toBe(409); // already rejected: no previous "rejected"
    expect((await post(t, c, `dates/${d.id}/restore`, { status: "rejected" })).status).toBe(400);
    expect((await post(t, c, `dates/${d.id}/restore`, { status: "confirmed" })).status).toBe(200);
    expect((await store.getDate(d.id))!.status).toBe("confirmed");
    expect((await post(t, c, `dates/${d.id}/restore`, { status: "confirmed" })).status).toBe(200); // idempotent
    expect((await post(t, c, `dates/${d.id}/restore`, { status: "proposed" })).status).toBe(409); // not removed: left alone
    expect((await post(t, c, "dates/nope/restore", { status: "confirmed" })).status).toBe(404);
  });
  it("removes a card softly (gone from the lists, row kept) and restores it to its column", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    const { card } = await store.createCard({ title: "Boeken terugbrengen", column: "doing", systemKey: "k|1" });
    const c = await signIn(t, "parent-a@example.test");
    expect((await post(t, null, `views/cards/${card.id}/remove`)).status).toBe(401);
    expect((await post(t, c, "views/cards/nope/remove")).status).toBe(404);
    expect((await post(t, c, `views/cards/${card.id}/remove`)).status).toBe(200);
    expect(await store.listCards()).toHaveLength(0);
    expect((await store.getCard(card.id))!.system_key).toBe("k|1");
    expect(((await (await get(t, c, "tasks")).json()) as { cards: unknown[] }).cards).toHaveLength(0);
    expect((await store.createCard({ title: "Boeken terugbrengen", systemKey: "k|1" })).created).toBe(false); // a mail cannot recreate it
    expect(await store.listCards()).toHaveLength(0);
    expect((await post(t, c, `views/cards/${card.id}/restore`, { column: "deleted" })).status).toBe(400);
    expect((await post(t, c, `views/cards/${card.id}/restore`, { column: "doing" })).status).toBe(200);
    expect((await store.listCards()).map((x) => [x.id, x.column])).toEqual([[card.id, "doing"]]);
    expect((await post(t, c, `views/cards/${card.id}/restore`, { column: "todo" })).status).toBe(200);
    expect((await store.getCard(card.id))!.column).toBe("doing"); // only a removed card moves
  });
  it("a removed card cannot be patched, moved or ticked back to life", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    const { card } = await store.createCard({ title: "Weg", column: "doing" });
    const c = await signIn(t, "parent-a@example.test");
    await post(t, c, `views/cards/${card.id}/remove`);
    expect((await send(t, c, "PATCH", `cards/${card.id}`, { column: "todo" })).status).toBe(404);
    expect((await send(t, c, "PATCH", `cards/${card.id}`, { title: "x" })).status).toBe(404);
    expect((await post(t, c, `views/cards/${card.id}/tick`, { done: true })).status).toBe(404);
    await expect(store.placeCard(card.id, "todo", null)).rejects.toThrow();
    const row = (await store.getCard(card.id))!;
    expect([row.column, row.prev_column ?? null]).toEqual(["deleted", null]);
  });
});
