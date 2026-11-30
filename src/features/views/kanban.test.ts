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

type CardJson = { id: string; title: string; column: string; done: boolean; position: number; notes: string; due: string | null; kidId: string | null; owner: string; source: { kind: string; label: string } | null };

async function setup() {
  const t = createTestApp();
  await seedDemo(t.db, t.clock);
  return { t, c: await signIn(t, "parent-a@example.test") };
}
const tasks = async (t: T, c: string) => ((await (await get(t, c, "tasks")).json()) as { cards: CardJson[] }).cards;
const ids = (cards: CardJson[], column: string) => cards.filter((x) => x.column === column).map((x) => x.id);

describe("kanban card API (HC-25)", () => {
  it("a partial PATCH leaves fields it does not name unchanged", async () => {
    const { t, c } = await setup();
    const made = (await (await send(t, c, "POST", "cards", { title: "Blijft van Dan", column: "doing", owner: "Dan" })).json() as { card: CardJson }).card;
    await send(t, c, "PATCH", `cards/${made.id}`, { notes: "hallo" });
    let card = (await tasks(t, c)).find((x) => x.id === made.id)!;
    expect(card).toMatchObject({ owner: "Dan", column: "doing", notes: "hallo" });
    await send(t, c, "PATCH", `cards/${made.id}`, { column: "todo", placeAfter: null });
    card = (await tasks(t, c)).find((x) => x.id === made.id)!;
    expect(card).toMatchObject({ owner: "Dan", column: "todo", notes: "hallo" });
  });

  it("creates a card on top of a column, defaulting to Te doen", async () => {
    const { t, c } = await setup();
    const before = ids(await tasks(t, c), "doing");
    const res = await send(t, c, "POST", "cards", { title: "  Nieuw  ", column: "doing", owner: "Dan" });
    expect(res.status).toBe(201);
    const { card } = await res.json() as { card: CardJson };
    expect(card).toMatchObject({ title: "Nieuw", column: "doing", owner: "Dan", done: false });
    expect(ids(await tasks(t, c), "doing")).toEqual([card.id, ...before]);
    const def = (await (await send(t, c, "POST", "cards", { title: "Zonder kolom" })).json() as { card: CardJson }).card;
    expect(def).toMatchObject({ column: "todo", owner: "Unassigned" });
    const klaar = (await (await send(t, c, "POST", "cards", { title: "Al klaar", column: "done" })).json() as { card: CardJson }).card;
    expect(klaar.done).toBe(true);
  });

  it("rejects invalid creates", async () => {
    const { t, c } = await setup();
    for (const body of [{}, { title: " " }, { title: "x", column: "nope" }, { title: "x", owner: "Opa" }, { title: "x", status: "done" }, "x"]) {
      expect((await send(t, c, "POST", "cards", body)).status).toBe(400);
    }
  });

  it("returns tasks ordered by column then position with notes and source", async () => {
    const { t, c } = await setup();
    const cards = await tasks(t, c);
    const order = ["inbox", "todo", "doing", "done"];
    const keys = cards.map((x) => [order.indexOf(x.column), x.position]);
    expect(keys).toEqual([...keys].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!));
    expect(cards.every((x) => typeof x.position === "number" && typeof x.notes === "string" && (x.source === null || typeof x.source.label === "string"))).toBe(true);
    const { card } = await createStore(t.db, t.clock).createCard({ title: "Uit mail", source: { kind: "mail", ref: "review:1" } });
    expect((await tasks(t, c)).find((x) => x.id === card.id)!.source).toEqual({ kind: "mail", label: "Schoolmail" });
  });

  it("edits title, notes, due and kid, and rejects bad values", async () => {
    const { t, c } = await setup();
    const id = (await tasks(t, c))[0]!.id;
    const kid = ((await (await get(t, c, "tasks")).json()) as { kids: { id: string }[] }).kids[0]!.id;
    expect((await send(t, c, "PATCH", `cards/${id}`, { title: "Anders", notes: "Let op", due: "2026-12-03", kidId: kid })).status).toBe(200);
    expect((await tasks(t, c)).find((x) => x.id === id)).toMatchObject({ title: "Anders", notes: "Let op", due: "2026-12-03", kidId: kid });
    expect((await send(t, c, "PATCH", `cards/${id}`, { due: null, kidId: null })).status).toBe(200);
    for (const body of [{ title: " " }, { due: "2026-02-30" }, { kidId: "nobody" }, { notes: 5 }, { placeAfter: 5 }, { status: "done" }, { placeAfter: id }, { placeAfter: "missing" }]) {
      expect((await send(t, c, "PATCH", `cards/${id}`, body)).status).toBe(400);
    }
    expect((await send(t, c, "PATCH", "cards/missing", { title: "x" })).status).toBe(404);
  });

  it("places a card after another, on top, across columns, and keeps the order", async () => {
    const { t, c } = await setup();
    const todo = ids(await tasks(t, c), "todo");
    expect(todo.length).toBeGreaterThanOrEqual(3);
    const [a, b, d] = todo as [string, string, string];
    const { card } = await (await send(t, c, "PATCH", `cards/${d}`, { placeAfter: a })).json() as { card: CardJson };
    expect(card.position).toBeGreaterThan((await tasks(t, c)).find((x) => x.id === a)!.position);
    expect(ids(await tasks(t, c), "todo").slice(0, 3)).toEqual([a, d, b]);
    await send(t, c, "PATCH", `cards/${b}`, { placeAfter: null });
    expect(ids(await tasks(t, c), "todo")[0]).toBe(b);
    const moved = (await (await send(t, c, "PATCH", `cards/${a}`, { column: "done", placeAfter: null })).json() as { card: CardJson }).card;
    expect(moved).toMatchObject({ column: "done", done: true });
    expect(ids(await tasks(t, c), "done")[0]).toBe(a);
    const back = (await (await send(t, c, "PATCH", `cards/${a}`, { column: "doing" })).json() as { card: CardJson }).card;
    expect(back).toMatchObject({ column: "doing", done: false });
    expect(ids(await tasks(t, c), "doing")[0]).toBe(a);
    expect((await send(t, c, "PATCH", `cards/${d}`, { column: "inbox", placeAfter: b })).status).toBe(400);
    expect(ids(await tasks(t, c), "todo").slice(0, 2)).toEqual([b, d]);
  });

  it("a tick that changes column puts the card on top there (ADR 0013); a repeat tick keeps its place", async () => {
    const { t, c } = await setup();
    const [a, b] = ids(await tasks(t, c), "todo") as [string, string];
    await send(t, c, "POST", `cards/${a}/tick`, { done: true });
    await send(t, c, "POST", `cards/${b}/tick`, { done: true });
    expect(ids(await tasks(t, c), "done").slice(0, 2)).toEqual([b, a]);
    await send(t, c, "POST", `cards/${a}/tick`, { done: true });
    expect(ids(await tasks(t, c), "done").slice(0, 2)).toEqual([b, a]);
    await send(t, c, "POST", `cards/${a}/tick`, { done: false });
    expect(ids(await tasks(t, c), "todo")[0]).toBe(a);
  });

  it("unticking returns the card to the column it had when ticked, on top (HC-42, ADR 0013); none remembered -> todo", async () => {
    const { t, c } = await setup();
    const made = (await (await send(t, c, "POST", "cards", { title: "Onderweg", column: "doing", owner: "Dan" })).json() as { card: CardJson }).card;
    await send(t, c, "POST", `cards/${made.id}/tick`, { done: true });
    await send(t, c, "POST", `cards/${made.id}/tick`, { done: true }); // repeat tick keeps the remembered column
    await send(t, c, "POST", `cards/${made.id}/tick`, { done: false });
    expect(ids(await tasks(t, c), "doing")[0]).toBe(made.id);
    // via PATCH: drag to done remembers, drag out goes where asked and forgets
    await send(t, c, "PATCH", `cards/${made.id}`, { column: "done", placeAfter: null });
    await send(t, c, "POST", `cards/${made.id}/tick`, { done: false });
    expect(ids(await tasks(t, c), "doing")[0]).toBe(made.id);
    await send(t, c, "PATCH", `cards/${made.id}`, { column: "done", placeAfter: null });
    await send(t, c, "PATCH", `cards/${made.id}`, { column: "inbox", placeAfter: null });
    await send(t, c, "POST", `cards/${made.id}/tick`, { done: true });
    expect(((await t.db.prepare("SELECT prev_column FROM cards WHERE id = ?").bind(made.id).first()) as { prev_column: string }).prev_column).toBe("inbox");
    // a card ticked before this change (nothing remembered) goes to todo
    await t.db.prepare("UPDATE cards SET prev_column = NULL WHERE id = ?").bind(made.id).run();
    await send(t, c, "POST", `cards/${made.id}/tick`, { done: false });
    expect(ids(await tasks(t, c), "todo")[0]).toBe(made.id);
  });

  it("a PATCH with a bad placeAfter changes nothing, not even the other fields", async () => {
    const { t, c } = await setup();
    const [a] = ids(await tasks(t, c), "todo") as [string];
    const before = (await tasks(t, c)).find((x) => x.id === a)!;
    expect((await send(t, c, "PATCH", `cards/${a}`, { title: "Nieuw", column: "done", placeAfter: "missing" })).status).toBe(400);
    expect((await tasks(t, c)).find((x) => x.id === a)).toEqual(before);
  });

  it("renumbers a column when the gap between two cards gets too small", async () => {
    const { t, c } = await setup();
    const [a, b, d] = ids(await tasks(t, c), "todo") as [string, string, string];
    await t.db.prepare("UPDATE cards SET position = 1000000 WHERE id = ?").bind(a).run();
    await t.db.prepare("UPDATE cards SET position = 1000000.0000001 WHERE id = ?").bind(b).run();
    await send(t, c, "PATCH", `cards/${d}`, { placeAfter: a });
    expect(ids(await tasks(t, c), "todo").slice(-3)).toEqual([a, d, b]);
  });
});
