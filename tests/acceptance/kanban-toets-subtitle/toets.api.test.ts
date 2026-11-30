// HC-34 acceptance (PRD kanban-toets-subtitle), API part (c8 and the per-view coverage named in the PRD risks).
// Public surface: createTestApp(), /api/app/views/*, src/core store. today in the test app is whatever its clock says; no assertion depends on it.
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

async function setup() {
  const t = createTestApp();
  const cookie = await signIn(t, "parent-a@example.test");
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const get = async (p: string) => (await t.request(`/api/app/views/${p}`, { headers: { cookie } })).json() as Promise<any>;
  const patch = (id: string, body: unknown) =>
    t.request(`/api/app/views/cards/${id}`, { method: "PATCH", headers: { cookie, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body) });
  const test = (start: string, o: any = {}) => store.createDate({ title: "Topografie", start, allDay: true, kind: "test", visibility: "family", status: "confirmed", ...o });
  const card = (testDateId: string | null, o: any = {}) =>
    store.createCard({ title: "Oefenen Groningen", type: testDateId ? "oefenen" : "taak", testDateId, owner: "Dan", due: "2026-12-05", ...o });
  return { t, store, get, patch, test, card };
}
const find = (list: any[], title: string) => list.find((c) => c.title === title);

describe("HC-34 testDay on card views", () => {
  it("c8: /views/tasks carries testDay as YYYY-MM-DD for a linked card and null for an unlinked one", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08")).date;
    await s.card(d.id); await s.card(null, { title: "Los" });
    const tasks = await s.get("tasks");
    expect(find(tasks.cards, "Oefenen Groningen").testDay).toBe("2026-12-08");
    expect(find(tasks.cards, "Los").testDay).toBeNull();
  });

  it("c8: a timed test uses its Amsterdam civil day (23:30Z in December is already the next day)", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08T23:30:00Z", { allDay: false })).date;
    await s.card(d.id);
    expect(find((await s.get("tasks")).cards, "Oefenen Groningen").testDay).toBe("2026-12-09");
  });

  it("c2: /views/overview cards carry testDay too", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08")).date;
    await s.card(d.id);
    const ov = await s.get("overview");
    expect(find([...ov.myCards, ...ov.unassigned], "Oefenen Groningen").testDay).toBe("2026-12-08");
  });

  it("c3: a done card still carries testDay in /views/tasks", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08")).date;
    const c = (await s.card(d.id)).card;
    expect((await s.patch(c.id, { column: "done" })).status).toBe(200);
    const got = find((await s.get("tasks")).cards, "Oefenen Groningen");
    expect(got.done).toBe(true);
    expect(got.testDay).toBe("2026-12-08");
  });

  it("c1: /views/tests moments carry testDay", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08")).date;
    await s.card(d.id);
    const { tests } = await s.get("tests");
    const moments = tests.flatMap((x: any) => x.moments);
    expect(find(moments, "Oefenen Groningen").testDay).toBe("2026-12-08");
  });

  it("c1: the single-card PATCH response carries testDay", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08")).date;
    const c = (await s.card(d.id)).card;
    const body = (await (await s.patch(c.id, { title: "Oefenen Groningen 2" })).json()) as any;
    expect(body.card.testDay).toBe("2026-12-08");
  });

  it("c5: a rejected test date gives testDay null", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08")).date;
    await s.card(d.id);
    await s.store.updateDate(d.id, { status: "rejected" });
    expect(find((await s.get("tasks")).cards, "Oefenen Groningen").testDay).toBeNull();
  });

  it("c6: a test day in the past is still returned", async () => {
    const s = await setup();
    const d = (await s.test("2020-01-15")).date;
    await s.card(d.id);
    expect(find((await s.get("tasks")).cards, "Oefenen Groningen").testDay).toBe("2020-01-15");
  });

  it("c8: no migration is needed: the card still carries testDateId and the view adds testDay beside it", async () => {
    const s = await setup();
    const d = (await s.test("2026-12-08")).date;
    await s.card(d.id);
    const got = find((await s.get("tasks")).cards, "Oefenen Groningen");
    expect(got.testDateId).toBe(d.id);
    expect(got.testDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
