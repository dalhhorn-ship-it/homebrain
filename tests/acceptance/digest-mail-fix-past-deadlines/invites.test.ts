// HC-64 acceptance (PRD digest-mail-fix-past-deadlines), criteria 5-8. Public surface: createTestApp() with a settable clock, the registered
// invite/publish/calendar feature jobs (they call publish() from src/features/invites/domain/publisher), the HTTP outbox claim and the fake
// delivery run (drainOutbox), the store API, and the calendar_events table (state column) for "marked cancelled locally" / "row unchanged".
// Open points (cancel of a past event that had no sent row, multi-day all-day ends) are in manifest.json questions, not tested here.
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { DELIVERY_TOKEN, drainOutbox } from "../hc-connectors-delivery/fakes";

const NOW = "2026-12-06T09:00:00Z"; // Sunday 10:00 Amsterdam

async function setup(now = NOW) {
  const t = createTestApp({ now });
  (t.env as any).DELIVERY_TOKEN ??= DELIVERY_TOKEN;
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })))
    .filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`));
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  const at = (iso: string) => t.clock.set(iso);
  const run = async () => {
    if (jobs.length === 0) throw new Error("no registered feature job whose name contains invite/publish/calendar");
    for (const j of jobs) await j.run(ctx as any);
  };
  // record the calendar ops the delivery run claims (the planner's queued items), whatever claims them
  const seen: string[] = [];
  const realRequest = t.request.bind(t);
  (t as any).request = async (path: string, init?: any) => {
    const res: Response = await realRequest(path, init);
    if (String(path).endsWith("/outbox/claim") && res.status === 200) {
      const items = (((await res.clone().json()) as any).items ?? []) as any[];
      seen.push(...items.map((i) => String(i.op)).filter((o) => o.startsWith("event.")));
    }
    return res;
  };
  /** One planner run followed by the fake delivery run; returns the calendar ops that were queued. */
  const queued = async (): Promise<string[]> => {
    seen.length = 0;
    await run();
    await drainOutbox(t);
    return [...seen];
  };
  const publishAndDeliver = queued;
  const rows = async (dateId: string) => ((await t.db.prepare("SELECT * FROM calendar_events WHERE date_id = ? ORDER BY target, item_key").bind(dateId).all()) as any).results as any[];
  return { t, store: createStore(t.db, t.clock), at, run, queued, publishAndDeliver, rows };
}
type S = Awaited<ReturnType<typeof setup>>;
const timed = (title: string, start: string, end: string) => ({ title, start, end, allDay: false, kind: "event" as const, visibility: "family" as const, status: "confirmed" as const });
const allDay = (title: string, start: string) => ({ title, start, allDay: true, kind: "event" as const, visibility: "family" as const, status: "confirmed" as const });
const creates = (ops: string[]) => ops.filter((o) => o === "event.create" || o === "event.update");

/** A family event today 14:00-15:00 that was sent while still in the future; afterwards the clock moves to 16:00 (it is now past). */
async function sentThenPast(s: S) {
  const { date } = await s.store.createDate(timed("Ouderavond sport", "2026-12-06T13:00:00Z", "2026-12-06T14:00:00Z"));
  await s.publishAndDeliver();
  const before = await s.rows(date.id);
  expect(before.length, "sent while still in the future").toBeGreaterThan(0);
  expect(before.every((r) => r.state === "sent")).toBe(true);
  s.at("2026-12-06T15:00:00Z");
  return { date, before };
}

describe("HC-64 no create or update for events that are over", () => {
  it("c5: a timed event that ended earlier today gets no event.create or event.update", async () => {
    const s = await setup();
    await s.store.createDate(timed("Ochtendconcert", "2026-12-06T07:00:00Z", "2026-12-06T08:00:00Z"));
    expect(creates(await s.queued())).toEqual([]);
  });
  it("c5: an all-day event of a day before today (Amsterdam) gets no event.create or event.update", async () => {
    const s = await setup();
    await s.store.createDate(allDay("Schoolreisje gisteren", "2026-12-05"));
    expect(creates(await s.queued())).toEqual([]);
  });
  it("c5: an event that is past stays unpublished when it is edited later", async () => {
    const s = await setup();
    const { date } = await s.store.createDate(allDay("Sportdag voorbij", "2026-12-04"));
    await s.run();
    await s.store.updateDate(date.id, { title: "Sportdag voorbij (nieuwe titel)" });
    expect(creates(await s.queued())).toEqual([]);
  });
  it("c5: the late evening of the day after still counts as past for an all-day event (clock moves, still no create)", async () => {
    const s = await setup("2026-12-06T23:30:00Z"); // Monday just after midnight Amsterdam (Sunday evening UTC)
    await s.store.createDate(allDay("Zondagse markt", "2026-12-06"));
    expect(creates(await s.queued())).toEqual([]);
  });
});

describe("HC-64 an invite already sent is left alone once the event is past", () => {
  it("c6: a still-wanted, now-past event with a changed title gets no event.update (and no cancel); the row is unchanged", async () => {
    const s = await setup();
    const { date, before } = await sentThenPast(s);
    await s.store.updateDate(date.id, { title: "Ouderavond sport (verplaatst naar zaal 2)" });
    const ops = await s.queued();
    expect(ops.filter((o) => o === "event.update" || o === "event.cancel")).toEqual([]);
    expect(await s.rows(date.id)).toEqual(before);
  });
  it("c6: running the planner again for the same past event changes nothing", async () => {
    const s = await setup();
    const { date, before } = await sentThenPast(s);
    expect(await s.queued()).toEqual([]);
    expect(await s.queued()).toEqual([]);
    expect(await s.rows(date.id)).toEqual(before);
  });
});

describe("HC-64 cancelling a past event is local only", () => {
  it("c7: a sent event whose Date is rejected after its end sends no event.cancel and the row becomes cancelled", async () => {
    const s = await setup();
    const { date } = await sentThenPast(s);
    await s.store.updateDate(date.id, { status: "rejected" });
    const ops = await s.queued();
    expect(ops.filter((o) => o === "event.cancel")).toEqual([]);
    expect(creates(ops)).toEqual([]);
    const rows = await s.rows(date.id);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.state === "cancelled"), JSON.stringify(rows.map((r) => r.state))).toBe(true);
    expect(await s.queued()).toEqual([]); // and stays quiet on the next run
  });
});

describe("HC-64 regression: future and ongoing events behave as before", () => {
  it("c8: a future event is created, updated when edited and cancelled when rejected", async () => {
    const s = await setup();
    const { date } = await s.store.createDate(timed("Sinterklaasviering", "2026-12-06T13:00:00Z", "2026-12-06T14:00:00Z"));
    expect(await s.queued()).toContain("event.create");
        await s.store.updateDate(date.id, { title: "Sinterklaasviering zaal 3" });
    expect(await s.queued()).toContain("event.update");
    await s.publishAndDeliver();
    await s.store.updateDate(date.id, { status: "rejected" });
    expect(await s.queued()).toContain("event.cancel");
    await s.publishAndDeliver();
    const rows = await s.rows(date.id);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.state === "cancelled")).toBe(true);
  });
  it("c8: an ongoing timed event (started, not yet ended) is created", async () => {
    const s = await setup();
    await s.store.createDate(timed("Open les", "2026-12-06T08:30:00Z", "2026-12-06T10:00:00Z"));
    expect(await s.queued()).toContain("event.create");
  });
  it("c8: an all-day event of today is created, and one in the future too", async () => {
    const s = await setup();
    await s.store.createDate(allDay("Schaatsen vandaag", "2026-12-06"));
    await s.store.createDate(allDay("Kerstdiner", "2026-12-18"));
    const ops = await s.queued();
    expect(ops.filter((o) => o === "event.create")).toHaveLength(2);
  });
  it("c8: an ongoing event that is edited is updated, and cancelling it while ongoing sends the cancel", async () => {
    const s = await setup();
    const { date } = await s.store.createDate(timed("Workshop", "2026-12-06T08:30:00Z", "2026-12-06T10:00:00Z"));
    await s.publishAndDeliver();
    await s.store.updateDate(date.id, { title: "Workshop (andere ruimte)" });
    expect(await s.queued()).toContain("event.update");
    await s.publishAndDeliver();
    await s.store.updateDate(date.id, { status: "rejected" });
    expect(await s.queued()).toContain("event.cancel");
  });
});
