import { describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { createTestApp } from "../../../platform/testing";
import { runPublisher } from "../server";
import { newStandinCalendar } from "./adapter";
import { fakeDelivery } from "./fake-delivery";
import { inOfficeHours, overlapsOfficeHours, parseOfficeHours, workTargets } from "./targets";

const WORK = "dan-work@example.test";
function setup(env: Record<string, string> = { WORK_EMAIL_DAN: WORK }) {
  const t = createTestApp({ env });
  const store = createStore(t.db, t.clock);
  const standinCalendar = newStandinCalendar();
  const run = async () => { await runPublisher({ env: t.env, db: t.db, clock: t.clock, targets: workTargets }, store); await fakeDelivery(t, standinCalendar); };
  const cal = standinCalendar;
  const work = () => standinCalendar.events.filter((e) => e.attendees.includes(WORK));
  return { t, store, run, work, cal };
}
const day = (title: string, start: string, extra: Record<string, unknown> = {}) =>
  ({ title, start, allDay: true, kind: "study_day" as const, visibility: "work" as const, status: "confirmed" as const, ...extra });
const attend = (start: string) => ({ title: "Open dag Loui 6B", start, kind: "event" as const, attend: true, kidId: "loui", visibility: "work" as const, status: "confirmed" as const });

describe("office hours", () => {
  it("parses and falls back", () => {
    expect(parseOfficeHours("09:00-18:00")).toEqual([540, 1080]);
    expect(parseOfficeHours("junk")).toEqual([510, 1050]);
  });
  it("weekday and time window, all-day never", async () => {
    const { store } = setup();
    const mk = async (start: string, allDay = false) => (await store.createDate({ ...attend(start), title: `Open ${start}`, allDay } as never)).date;
    expect(inOfficeHours(await mk("2026-12-09T09:00:00Z"), undefined)).toBe(true);
    expect(inOfficeHours(await mk("2026-12-09T18:00:00Z"), undefined)).toBe(false);
    expect(inOfficeHours(await mk("2026-12-12T09:00:00Z"), undefined)).toBe(false);
    expect(inOfficeHours(await mk("2026-12-10", true), undefined)).toBe(false);
  });
  it("overlap: running past close or in from before open is busy; starting at/after close is not", async () => {
    const { store } = setup();
    const mk = async (start: string, end: string | null) =>
      (await store.createDate({ ...attend(start), title: `Open ${start}${end}`, end } as never)).date;
    // 2026-12-09 is a Wednesday; December = CET (UTC+1), office hours default 08:30-17:30 local = 07:30-16:30Z.
    expect(overlapsOfficeHours(await mk("2026-12-09T16:00:00Z", "2026-12-09T18:00:00Z"), undefined)).toBe(true);
    expect(overlapsOfficeHours(await mk("2026-12-09T06:00:00Z", "2026-12-09T08:00:00Z"), undefined)).toBe(true);
    expect(overlapsOfficeHours(await mk("2026-12-09T06:00:00Z", "2026-12-09T07:00:00Z"), undefined)).toBe(false);
    expect(overlapsOfficeHours(await mk("2026-12-09T16:30:00Z", "2026-12-09T18:00:00Z"), undefined)).toBe(false);
    expect(overlapsOfficeHours(await mk("2026-12-12T09:00:00Z", "2026-12-12T10:00:00Z"), undefined)).toBe(false);
    expect(overlapsOfficeHours(await mk("2026-12-09T09:00:00Z", null), undefined)).toBe(true);
  });
});

describe("work targets", () => {
  it("study day: free neutral event, only work address, idempotent, moves and cancels", async () => {
    const s = setup();
    const { date } = await s.store.createDate(day("Studiedag Loui 6B", "2026-12-04", { kidId: "loui" }));
    await s.run(); await s.run();
    expect(s.work()).toHaveLength(1);
    expect(s.work()[0]).toMatchObject({ title: "Vrij: studiedag", busy: false, allDay: true, attendees: [WORK], start: "2026-12-04", end: "2026-12-05" });
    await s.t.db.prepare("UPDATE dates SET start = '2026-12-07' WHERE id = ?").bind(date.id).run();
    await s.run();
    expect(s.work()).toHaveLength(1);
    expect(s.work()[0]!.start).toBe("2026-12-07");
    await s.t.db.prepare("UPDATE dates SET status = 'rejected' WHERE id = ?").bind(date.id).run();
    await s.run();
    expect(s.work()[0]!.status).toBe("cancelled");
  });
  it("holiday period: one event; to-do/test/family-only: none", async () => {
    const s = setup();
    await s.store.createDate(day("Kerstvakantie", "2026-12-19", { kind: "holiday", end: "2027-01-03" }));
    await s.store.createDate(day("Toets", "2026-12-05", { kind: "test" }));
    await s.store.createDate(day("Studiedag fam", "2026-12-08", { visibility: "family" }));
    await s.run();
    expect(s.work()).toHaveLength(1);
    expect(s.work()[0]).toMatchObject({ title: "Vrij: schoolvakantie", end: "2027-01-04" });
  });
  it("busy: only with Dan-owned attend card (system key), nothing for partner or no card", async () => {
    const s = setup();
    const a = (await s.store.createDate(attend("2026-12-09T09:00:00Z"))).date;
    const b = (await s.store.createDate({ ...attend("2026-12-10T09:00:00Z"), title: "Andere" })).date;
    await s.store.createDate({ ...attend("2026-12-11T09:00:00Z"), title: "Zonder" });
    await s.store.createCard({ title: "Wie gaat er?", owner: "Dan", systemKey: `attend|${a.id}` });
    await s.store.createCard({ title: "Wie gaat er?", owner: "Partner", systemKey: `attend|${b.id}` });
    await s.run();
    expect(s.work()).toHaveLength(1);
    expect(s.work()[0]).toMatchObject({ title: "Afspraak", busy: true, allDay: false });
    expect(JSON.stringify(s.work()[0])).not.toMatch(/Loui|6B/);
    await s.t.db.prepare("UPDATE cards SET owner = 'Partner' WHERE system_key = ?").bind(`attend|${a.id}`).run();
    await s.run();
    expect(s.work()[0]!.status).toBe("cancelled");
  });
  it("a deleted Wie gaat er? card counts as no owner: the busy block is withdrawn", async () => {
    const s = setup();
    const a = (await s.store.createDate(attend("2026-12-09T09:00:00Z"))).date;
    const { card } = await s.store.createCard({ title: "Wie gaat er?", owner: "Dan", systemKey: `attend|${a.id}` });
    await s.run();
    expect(s.work()).toHaveLength(1);
    await s.store.removeCard(card.id);
    await s.run();
    expect(s.work()[0]!.status).toBe("cancelled");
  });
  it("a Dan-owned card linked only via test_date_id gives no busy event", async () => {
    const s = setup();
    const a = (await s.store.createDate(attend("2026-12-09T09:00:00Z"))).date;
    await s.store.createCard({ title: "Oefenen", owner: "Dan", testDateId: a.id });
    await s.run();
    expect(s.work()).toHaveLength(0);
  });
  it("no work address configured: nothing", async () => {
    const s = setup({});
    await s.store.createDate(day("Studiedag", "2026-12-04"));
    await s.run();
    expect(s.cal.events.filter((e) => e.calendar === "work")).toHaveLength(0);
  });
});
