// HC-11 acceptance (PRD hc-phase1-invites, criteria 1-3, 8-10). Public surface only: createTestApp(), the calendar stand-in
// (t.standins.calendar.events, treated as opaque JSON), registered feature jobs, store API, GET /api/app/runs and /api/app/review.
// Not locked (see manifest questions): c4-c7 and the work half of c10 (HC-12), c11, c12, c13 (no interface to configure or break the stand-in).
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { drainOutbox } from "../hc-connectors-delivery/fakes";

const PARENTS = ["parent-a@example.test", "parent-b@example.test"];

async function setup(now = "2026-11-29T10:00:00+01:00") {
  const t = createTestApp({ now });
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  const pub = jobs.filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`));
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  const publish = async () => {
    if (pub.length === 0) throw new Error("no registered feature job whose name contains invite/publish/calendar");
    for (const j of pub) await j.run(ctx as any);
    await drainOutbox(t); // delivery is asynchronous (ADR 0007): a fake delivery run drains the outbox into the stand-in
  };
  const events = (title: string) => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(title));
  const addr = (e: unknown) => [...new Set(JSON.stringify(e).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [])].sort();
  return { t, store: createStore(t.db, t.clock), publish, events, addr };
}
const fam = (title: string, start: string, extra: any = {}) => ({ title, start, allDay: true, kind: "event" as const, visibility: "family" as const, status: "confirmed" as const, ...extra });

describe("HC-11 calendar publisher (stand-in adapter)", () => {
  it("c1: an approved family Date becomes one Family event with invites for exactly the two parent addresses", async () => {
    const s = await setup();
    await s.store.createDate(fam("Schoolreisje Zuid", "2026-12-11"));
    await s.publish();
    const ev = s.events("Schoolreisje Zuid");
    expect(ev).toHaveLength(1);
    expect(s.addr(ev[0])).toEqual(PARENTS);
  });

  it("c2: running the publisher again creates no new event or invite", async () => {
    const s = await setup();
    await s.store.createDate(fam("Schoolreisje Zuid", "2026-12-11"));
    await s.publish();
    const before = JSON.stringify(s.t.standins.calendar.events);
    await s.publish();
    expect(s.events("Schoolreisje Zuid")).toHaveLength(1);
    expect(JSON.stringify(s.t.standins.calendar.events)).toBe(before);
  });

  it("c3: a Date that is not approved (proposed) is not published; once confirmed it is", async () => {
    const s = await setup();
    const { date } = await s.store.createDate(fam("Open dag", "2026-12-12", { status: "proposed" }));
    await s.publish();
    expect(s.t.standins.calendar.events).toHaveLength(0);
    await s.store.updateDate(date.id, { status: "confirmed" });
    await s.publish();
    expect(s.events("Open dag")).toHaveLength(1);
  });

  it("c8: moving a Date updates the same event (no duplicate); cancelling it cancels the event", async () => {
    const s = await setup();
    const { date } = await s.store.createDate(fam("Sportdag", "2026-12-14"));
    await s.publish();
    await s.store.updateDate(date.id, { start: "2026-12-15" });
    await s.publish();
    let ev = s.events("Sportdag");
    expect(ev).toHaveLength(1);
    expect(JSON.stringify(ev[0])).toContain("2026-12-15");
    expect(s.addr(ev[0])).toEqual(PARENTS);
    await s.store.updateDate(date.id, { status: "rejected" });
    await s.publish();
    ev = s.events("Sportdag");
    expect(ev.length === 0 || ev.every((e) => /cancel/i.test(JSON.stringify(e)))).toBe(true);
    expect(ev.length).toBeLessThanOrEqual(1);
  });

  it("c9: a test Date, a practise card and a to-do never become events", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Toets Topografie", start: "2026-12-07", allDay: true, kind: "test", visibility: "family", status: "confirmed" });
    await s.store.createCard({ title: "Oefenen Topografie", type: "oefenen", due: "2026-12-05", owner: "Dan" });
    await s.store.createCard({ title: "Gymtas inpakken", owner: "Dan", due: "2026-12-05" });
    await s.publish();
    expect(s.t.standins.calendar.events).toHaveLength(0);
  });

  it("c10: with 9 family invites already sent a further invite is still delivered, a 'ruisbudget overschreden' review item is raised and counts are in Automatisering", async () => {
    const s = await setup();
    for (let i = 1; i <= 9; i++) await s.store.createDate(fam(`Gezinsdag ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`));
    await s.publish();
    expect(s.events("Gezinsdag 9")).toHaveLength(1);
    await s.store.createDate(fam("Gezinsdag 10", "2026-12-28"));
    await s.publish();
    expect(s.events("Gezinsdag 10")).toHaveLength(1);
    const cookie = await signIn(s.t, PARENTS[0]!);
    const review = JSON.stringify(await (await s.t.request("/api/app/review", { headers: { cookie } })).json());
    expect(review).toMatch(/ruisbudget overschreden/i);
    const runs = JSON.stringify(await (await s.t.request("/api/app/runs", { headers: { cookie } })).json());
    expect(runs).toMatch(/uitnodigingen|invite/i);
  });
});
