// HC-25 acceptance (PRD ipad-kanban-board), API part (c18, c19, c20). Public surface: createTestApp(), /api/app/views/*, src/core store.
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

const A = "parent-a@example.test";

async function session(t: ReturnType<typeof createTestApp>, cookie?: string, via?: (p: string, i?: RequestInit) => Promise<Response> | Response) {
  const ck = cookie ?? (await signIn(t, A));
  const req = via ?? ((p: string, i?: RequestInit) => t.request(p, i));
  const get = async (path: string) => (await req(`/api/app/views/${path}`, { headers: { cookie: ck } })).json() as Promise<any>;
  const send = (method: string, path: string, body: unknown) =>
    req(`/api/app/views/${path}`, { method, headers: { cookie: ck, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body) });
  return { get, send, cookie: ck };
}
async function store(t: ReturnType<typeof createTestApp>) {
  const { createStore } = await import("../../../src/core");
  return createStore(t.db, t.clock);
}
const colOrder = (tasks: any, column: string) => tasks.cards.filter((c: any) => c.column === column).map((c: any) => c.title);

describe("HC-25 kanban API", () => {
  it("c18: PATCH validates keys and values, 404 for an unknown id, and returns column, done and position", async () => {
    const t = createTestApp(); const st = await store(t); const s = await session(t);
    const { card } = await st.createCard({ title: "Gymtas", owner: "Unassigned" });
    for (const body of [{ bogus: 1 }, { column: "nope" }, { owner: "Nobody" }, { title: "" }, { placeAfter: 42 }]) {
      expect((await s.send("PATCH", `cards/${card.id}`, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await s.send("PATCH", "cards/does-not-exist", { title: "x" })).status).toBe(404);
    const ok = await s.send("PATCH", `cards/${card.id}`, { column: "doing", owner: "Dan", title: "Gymtas mee", notes: "in de tas", due: "2026-12-03" });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as any;
    expect(body.card).toMatchObject({ column: "doing", done: false, owner: "Dan", title: "Gymtas mee", notes: "in de tas", due: "2026-12-03" });
    expect(typeof body.card.position).toBe("number");
    const done = (await (await s.send("PATCH", `cards/${card.id}`, { column: "done" })).json()) as any;
    expect(done.card).toMatchObject({ column: "done", done: true });
  });

  it("c12: placeAfter orders cards inside a column (null = top); GET returns position, notes and source", async () => {
    const t = createTestApp(); const st = await store(t); const s = await session(t);
    const mk = async (title: string, column = "todo") => (await st.createCard({ title, column, owner: "Dan" })).card;
    const a = await mk("A"); const b = await mk("B"); const c = await mk("C");
    // establish A, C, B by placing at the top in reverse
    for (const x of [b, c, a]) expect((await s.send("PATCH", `cards/${x.id}`, { placeAfter: null })).status).toBe(200);
    let tasks = await s.get("tasks");
    expect(colOrder(tasks, "todo")).toEqual(["A", "C", "B"]);
    const moved = (await (await s.send("PATCH", `cards/${b.id}`, { placeAfter: a.id })).json()) as any;
    tasks = await s.get("tasks");
    expect(colOrder(tasks, "todo")).toEqual(["A", "B", "C"]);
    const pos = Object.fromEntries(tasks.cards.map((x: any) => [x.title, x.position]));
    expect(pos.A).toBeLessThan(pos.B); expect(pos.B).toBeLessThan(pos.C);
    expect(moved.card.position).toBe(pos.B);
    for (const x of tasks.cards) { expect(x).toHaveProperty("notes"); expect(x).toHaveProperty("source"); expect(x.source).toBeNull(); }
    // moving to another column, after a card of that column
    const d = await mk("D", "doing");
    await s.send("PATCH", `cards/${c.id}`, { column: "doing", placeAfter: d.id });
    tasks = await s.get("tasks");
    expect(colOrder(tasks, "doing")).toEqual(["D", "C"]);
    expect(colOrder(tasks, "todo")).toEqual(["A", "B"]);
  });

  it("c18: POST /views/cards creates a card at the top of its column and validates input", async () => {
    const t = createTestApp(); const st = await store(t); const s = await session(t);
    await st.createCard({ title: "Oud", column: "doing", owner: "Dan" });
    const res = await s.send("POST", "cards", { title: "Nieuw", column: "doing", owner: "Dan" });
    expect([200, 201]).toContain(res.status);
    const tasks = await s.get("tasks");
    expect(colOrder(tasks, "doing")).toEqual(["Nieuw", "Oud"]);
    expect(tasks.cards.find((c: any) => c.title === "Nieuw")).toMatchObject({ column: "doing", owner: "Dan" });
    expect((await s.send("POST", "cards", { title: "" })).status).toBe(400);
    expect((await s.send("POST", "cards", { title: "x", column: "nope" })).status).toBe(400);
  });

  it("c19: moves, reassignment and edits are still there when tasks are fetched through a fresh app on the same database", async () => {
    const t = createTestApp(); const st = await store(t); const s = await session(t);
    const { card } = await st.createCard({ title: "Zwemtas", owner: "Unassigned" });
    await s.send("PATCH", `cards/${card.id}`, { column: "doing", owner: "Partner", notes: "blauwe tas" });
    const { createApp } = await import("../../../src/platform/app");
    const { features } = await import("../../../src/generated/features.server");
    const fresh = createApp({ env: t.env, db: t.db, clock: t.clock, features, log: { info() {}, error() {} } });
    const s2 = await session(t, s.cookie, (p, i) => fresh.request(p, i, t.env));
    const got = (await s2.get("tasks")).cards.find((c: any) => c.id === card.id);
    expect(got).toMatchObject({ column: "doing", owner: "Partner", notes: "blauwe tas", done: false });
  });

  it("c20: cards has a position column and the existing tick endpoint and card creation keep working", async () => {
    const t = createTestApp(); const st = await store(t); const s = await session(t);
    const cols = (await t.db.prepare("PRAGMA table_info(cards)").all<{ name: string }>()).results.map((r) => r.name);
    expect(cols).toContain("position");
    const { card } = await st.createCard({ title: "Oefenen", owner: "Dan" });
    const tick = await s.send("POST", `cards/${card.id}/tick`, { done: true });
    expect(tick.status).toBe(200);
    expect(((await tick.json()) as any).card.done).toBe(true);
    const tasks = await s.get("tasks");
    expect(typeof tasks.cards.find((c: any) => c.id === card.id).position).toBe("number");
  });
});
