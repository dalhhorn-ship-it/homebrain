// HC-9 acceptance (PRD hc-phase1-app). Server-observable criteria use the documented views API under /api/app/views/{overview,calendar,tests,tasks,news},
// PATCH /views/cards/:id and POST /views/cards/:id/tick. Filters, flags and rendering (c1, c3 filters, c6 filter, c7, c10-c12, c14) are client-side.
// c2 already holds from the HC-4 zone guard and is not locked.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

const A = "parent-a@example.test";
const B = "parent-b@example.test";

async function session(t: ReturnType<typeof createTestApp>, email: string) {
  const cookie = await signIn(t, email);
  const get = async (path: string) => (await t.request(`/api/app/views/${path}`, { headers: { cookie } })).json() as Promise<any>;
  const send = (method: string, path: string, body: unknown) =>
    t.request(`/api/app/views/${path}`, { method, headers: { cookie, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body) });
  return { get, send };
}
async function store(t: ReturnType<typeof createTestApp>) {
  const { createStore } = await import("../../../src/core");
  return createStore(t.db, t.clock);
}

describe("HC-9 views API", () => {
  it("c3: seeded Dates for two children appear on the right days in the calendar view", async () => {
    const t = createTestApp({ now: "2026-11-29T10:00:00+01:00" });
    const st = await store(t);
    const [loui, edial] = await st.kids();
    const mk = (title: string, start: string, kind: any, kidId: string, visibility: any) =>
      st.createDate({ title, start, allDay: true, kind, kidId, visibility, status: "confirmed" });
    await mk("Studiedag", "2026-12-04", "study_day", loui!.id, "work");
    await mk("Kerstvakantie", "2026-12-19", "holiday", loui!.id, "work");
    await mk("Verjaardag Edial", "2026-12-10", "birthday", edial!.id, "family");
    await mk("Schoolreisje", "2026-12-11", "event", edial!.id, "cockpit");
    const me = await session(t, A);
    const cal = await me.get("calendar");
    const byTitle = Object.fromEntries(cal.dates.map((d: any) => [d.title, d]));
    expect(byTitle["Studiedag"].day).toBe("2026-12-04");
    expect(byTitle["Kerstvakantie"].day).toBe("2026-12-19");
    expect(byTitle["Verjaardag Edial"].day).toBe("2026-12-10");
    expect(byTitle["Schoolreisje"].day).toBe("2026-12-11");
    expect(byTitle["Studiedag"].kidId).toBe(loui!.id);
    expect(byTitle["Schoolreisje"].kidId).toBe(edial!.id);
  });

  it("c4: Toetsen lists exactly the 2 tests with practise moments; a tick persists and a second session sees it", async () => {
    const { setup, klassenbrief4 } = await import("../hc-phase1-triage/helpers");
    const s = await setup();
    await s.runTriage([klassenbrief4()]);
    const a = await session(s.t, A);
    const view = await a.get("tests");
    expect(view.tests).toHaveLength(2);
    for (const x of view.tests) {
      expect(x.moments.length).toBeGreaterThanOrEqual(1);
      expect(x.moments.length).toBeLessThanOrEqual(3);
    }
    const target = view.tests[0].moments[0];
    const res = await a.send("POST", `cards/${target.id}/tick`, { done: true });
    expect(res.status).toBe(200);
    const b = await session(s.t, B);
    const again = await b.get("tests");
    const moment = again.tests.flatMap((x: any) => x.moments).find((m: any) => m.id === target.id);
    expect(moment.done).toBe(true);
  });

  it("c5: parent B reassigns a card to B and parent A reads the new owner at once", async () => {
    const t = createTestApp();
    const st = await store(t);
    const { card } = await st.createCard({ title: "Gymtas", owner: "Dan" });
    const a = await session(t, A);
    const b = await session(t, B);
    const res = await b.send("PATCH", `cards/${card.id}`, { owner: "Partner" });
    expect(res.status).toBe(200);
    const tasks = await a.get("tasks");
    expect(tasks.cards.find((c: any) => c.id === card.id).owner).toBe("Partner");
  });

  it("c6: a card moved to Doing stays there after reload", async () => {
    const t = createTestApp();
    const st = await store(t);
    const { card } = await st.createCard({ title: "Brood kopen", owner: "Dan" });
    const a = await session(t, A);
    expect((await a.send("PATCH", `cards/${card.id}`, { column: "doing" })).status).toBe(200);
    const tasks = await a.get("tasks");
    expect(tasks.cards.find((c: any) => c.id === card.id).column).toBe("doing");
  });

  it("c9: the overview carries the number of open review items", async () => {
    const t = createTestApp();
    const st = await store(t);
    const { card } = await st.createCard({ title: "Onzeker" });
    await st.createReviewItem({ targetType: "card", targetId: card.id, reason: "low_confidence", confidence: 0.4 });
    await st.createReviewItem({ targetType: "card", targetId: card.id, reason: "unknown_group", confidence: null });
    const a = await session(t, A);
    expect((await a.get("overview")).reviewCount).toBe(2);
  });
});
