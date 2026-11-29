import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { createTestApp } from "../../../platform/testing";
import { feature, runPublisher } from "../server";
import { ConfigError, GoogleCalendarAdapter, createAdapter, guardAdapter, newStandinCalendar, standinAdapter, standinCalendar } from "./adapter";
import { BUDGET_REASON, inviteStates, monthToDate, parseParents } from "./publisher";
import { familyTarget, type CalendarTarget } from "./targets";

const A = "parent-a@example.test";
const B = "parent-b@example.test";

function setup(env: Record<string, string> = {}) {
  const t = createTestApp({ env });
  const store = createStore(t.db, t.clock);
  const run = () => runPublisher({ env: t.env, db: t.db, clock: t.clock, targets: [familyTarget] }, store);
  const cal = standinCalendar;
  return { t, store, run, cal };
}
const fam = (title: string, start = "2026-10-05", extra: Record<string, unknown> = {}) =>
  ({ title, start, allDay: true, kind: "event" as const, visibility: "family" as const, status: "confirmed" as const, ...extra });

describe("family master + personal invites", () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => { s = setup(); });

  it("c1/c2: one event with exactly the two parents, idempotent on re-run", async () => {
    const { date } = await s.store.createDate(fam("Studiedag", "2026-10-05", { kind: "study_day", kidId: "loui" }));
    await s.run();
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]).toMatchObject({ calendar: "family", title: "Loui: Studiedag", allDay: true, start: "2026-10-05", end: "2026-10-06", attendees: [A, B] });
    expect(s.cal.events[0]!.description).toContain("Home Copilot");
    const rep = await s.run();
    expect(rep.reported).toBe(false);
    expect(s.cal.events).toHaveLength(1);
    expect((await inviteStates(s.t.db, [date.id]))[date.id]).toBe("sent");
  });

  it("uses Gezin without a child and skips proposed, cockpit, tests and deadlines", async () => {
    await s.store.createDate(fam("Schoolreisje"));
    await s.store.createDate(fam("Onzeker", "2026-10-06", { status: "proposed" }));
    await s.store.createDate(fam("Prive", "2026-10-07", { visibility: "cockpit" }));
    await s.store.createDate(fam("Toets rekenen", "2026-10-08", { kind: "test" }));
    await s.store.createDate(fam("Taak", "2026-10-09", { kind: "deadline" }));
    await s.run();
    expect(s.cal.events.map((e) => e.title)).toEqual(["Gezin: Schoolreisje"]);
  });

  it("timed events get an end; multi-day all-day events end exclusively", async () => {
    await s.store.createDate(fam("Avond", undefined, { allDay: false, start: "2026-10-05T17:00:00Z" }));
    await s.store.createDate(fam("Kamp", "2026-10-12", { end: "2026-10-14" }));
    await s.run();
    expect(s.cal.events.find((e) => e.title.includes("Avond"))!.end).toBe("2026-10-05T18:00:00Z");
    expect(s.cal.events.find((e) => e.title.includes("Kamp"))!.end).toBe("2026-10-15");
  });

  it("c8: move updates the same event, cancel cancels it, no duplicates", async () => {
    const { date } = await s.store.createDate(fam("Ouderavond"));
    await s.run();
    const id = s.cal.events[0]!.id;
    await s.store.updateDate(date.id, { start: "2026-10-07" });
    const r = await s.run();
    expect(r.reported).toBe(true);
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]).toMatchObject({ id, start: "2026-10-07", status: "confirmed" });
    await s.store.updateDate(date.id, { status: "rejected" });
    await s.run();
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]!.status).toBe("cancelled");
    await s.run();
    expect(s.cal.events).toHaveLength(1);
  });

  it("a deleted Date cancels its event; a restored one is recreated without a second budget hit", async () => {
    const { date } = await s.store.createDate(fam("Open dag"));
    await s.run();
    await s.t.db.prepare("DELETE FROM dates WHERE id = ?").bind(date.id).run();
    await s.run();
    expect(s.cal.events[0]!.status).toBe("cancelled");
    await s.store.createDate(fam("Open dag"));
    await s.t.db.prepare("UPDATE calendar_events SET item_key = item_key").run();
    expect((await monthToDate(s.t.db, s.t.clock)).family.sent).toBe(1);
  });

  it("hand-deleted entries are marked hidden and not recreated", async () => {
    const { date } = await s.store.createDate(fam("Vrije dag"));
    await s.run();
    s.cal.handDelete(s.cal.events[0]!.id);
    const r = await s.run();
    expect(r.reported).toBe(true);
    await s.store.updateDate(date.id, { start: "2026-10-09" });
    await s.run();
    expect(s.cal.events).toHaveLength(0);
    const row = await s.t.db.prepare("SELECT state FROM calendar_events").first<{ state: string }>();
    expect(row!.state).toBe("hidden");
  });

  it("c13: a failure on one Date does not stop the others and only the failed one is retried", async () => {
    await s.store.createDate(fam("Goed"));
    await s.store.createDate(fam("Kapot", "2026-10-06"));
    s.cal.failWhen = (e) => e.title.includes("Kapot");
    const adapter = standinAdapter(s.cal, s.t.db);
    s.cal.failWhen = (e) => e.title.includes("Kapot");
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, adapter, targets: [familyTarget] }, s.store);
    expect(s.cal.events.map((e) => e.title)).toEqual(["Gezin: Goed"]);
    const rep = (await s.store.listRunReports()).at(-1)!;
    expect(rep.status).toBe("partial");
    expect(rep.counts.failed).toBe(1);
    expect(rep.errors).toEqual([expect.stringMatching(/:send_failed$/)]);
    s.cal.failWhen = null;
    s.t.clock.set("2026-09-21T10:15:00Z");
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, adapter, targets: [familyTarget] }, s.store);
    expect(s.cal.events.map((e) => e.title).sort()).toEqual(["Gezin: Goed", "Gezin: Kapot"]);
    expect((await s.store.listRunReports()).at(-1)!.counts).toMatchObject({ sent: 1, failed: 0 });
  });

  it("a failing update keeps the old event and retries", async () => {
    const { date } = await s.store.createDate(fam("Wisselend"));
    const adapter = standinAdapter(s.cal, s.t.db);
    const go = () => runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, adapter, targets: [familyTarget] }, s.store);
    await go();
    await s.store.updateDate(date.id, { start: "2026-10-07" });
    s.cal.failWhen = () => true;
    await go();
    expect(s.cal.events[0]!.start).toBe("2026-10-05");
    expect((await inviteStates(s.t.db, [date.id]))[date.id]).toBe("failed");
    s.cal.failWhen = null;
    await go();
    expect(s.cal.events[0]!.start).toBe("2026-10-07");
  });
});

describe("noise budget (monitor)", () => {
  it("delivers the 9th family item anyway, raises one review item per month, counts overBudget (heldBack stays 0)", async () => {
    const s = setup();
    for (let i = 1; i <= 10; i++) await s.store.createDate(fam(`Gezinsdag ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`));
    await s.run();
    expect(s.cal.events).toHaveLength(10);
    const rep = (await s.store.listRunReports()).at(-1)!;
    expect(rep.counts).toMatchObject({ sent: 10, overBudget: 2, heldBack: 0, familyMonth: 10, familyBudget: 8 });
    await s.run();
    const items = (await s.store.listReviewItems("open")).filter((r) => r.reason.startsWith(BUDGET_REASON));
    expect(items).toHaveLength(1);
    expect(await s.store.listRunReports()).toHaveLength(1);
  });

  it("failed rows do not count towards the budget", async () => {
    const s = setup();
    for (let i = 1; i <= 8; i++) await s.store.createDate(fam(`G ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`));
    const adapter = standinAdapter(s.cal, s.t.db);
    s.cal.failWhen = (e) => e.title.includes("G 1");
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, adapter, targets: [familyTarget] }, s.store);
    expect((await monthToDate(s.t.db, s.t.clock)).family.sent).toBe(7);
    expect((await s.store.listReviewItems("open"))).toHaveLength(0);
  });

  it("work budget flags the 4th for a work target (HC-12 interface)", async () => {
    const s = setup({ WORK_EMAIL_DAN: "dan@work.test" });
    const work: CalendarTarget = {
      id: "work", budgetKey: "work",
      desired: async (dates) => dates.map((d) => ({ key: d.id, dateId: d.id, event: { calendar: "work", title: "Afspraak", start: d.start, end: d.start, allDay: true, attendees: ["dan@work.test"], busy: true } })),
    };
    for (let i = 1; i <= 4; i++) await s.store.createDate(fam(`W ${i}`, `2026-11-${String(i + 10).padStart(2, "0")}`));
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, targets: [work] }, s.store);
    expect(s.cal.events).toHaveLength(4);
    expect((await s.store.listRunReports()).at(-1)!.counts).toMatchObject({ overBudget: 1, heldBack: 0 });
  });
});

describe("guards and config", () => {
  it("c11: missing or broken PARENTS refuses to run with a clear error", async () => {
    for (const PARENTS of ["", "nope", JSON.stringify([{ email: A, owner: "Dan" }])]) {
      const s = setup({ PARENTS });
      await s.store.createDate(fam("X"));
      await s.run();
      expect(s.cal.events).toHaveLength(0);
      expect((await s.store.listRunReports()).at(-1)).toMatchObject({ status: "error", errors: ["run:config_missing"] });
    }
    expect(() => parseParents({ PARENTS: "[]" } as never)).toThrow(/PARENTS/);
  });

  it("c12: a recipient outside the configuration is rejected", async () => {
    const s = setup();
    const evil: CalendarTarget = {
      id: "evil", budgetKey: "family",
      desired: async (dates) => dates.map((d) => ({ key: d.id, event: { calendar: "x", title: "t", start: d.start, end: d.start, allDay: true, attendees: ["stranger@example.test"], busy: false } })),
    };
    await s.store.createDate(fam("Y"));
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, targets: [evil] }, s.store);
    expect(s.cal.events).toHaveLength(0);
    expect((await s.store.listRunReports()).at(-1)!.errors[0]).toMatch(/recipient_rejected/);
    const g = guardAdapter(standinAdapter(newStandinCalendar(), 1), new Set([A]));
    await expect(g.updateEvent("x", { calendar: "c", title: "", start: "", end: "", allDay: true, attendees: ["z@example.test"], busy: false })).rejects.toThrow();
    await g.cancelEvent("none");
    expect(await g.exists("none")).toBe(false);
  });

  it("stand-in refuses production; google adapter needs secrets and is parked", async () => {
    const base = { DB: {} as never };
    expect(() => createAdapter({ ...base, ENVIRONMENT: "production", ADAPTERS: "standin" })).toThrow(ConfigError);
    const s = setup({ ENVIRONMENT: "production" });
    await s.run();
    expect((await s.store.listRunReports()).at(-1)!.errors).toEqual(["run:standin_in_production"]);
    expect(() => createAdapter({ ...base, ADAPTERS: "google" })).toThrow(ConfigError);
    const g = new GoogleCalendarAdapter({ ...base, GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", GOOGLE_ASSISTANT_REFRESH_TOKEN: "c" });
    expect(() => g.createEvent()).toThrow(/parked/);
    expect(() => g.updateEvent()).toThrow();
    expect(() => g.cancelEvent()).toThrow();
    expect(() => g.exists()).toThrow();
  });

  it("the app route exposes budget and invite states", async () => {
    const s = setup();
    await s.store.createDate(fam("Z"));
    await s.run();
    const r = await monthToDate(s.t.db, s.t.clock);
    expect(r.work).toEqual({ sent: 0, budget: 3 });
  });
});

describe("registry wiring", () => {
  it("the job runs through the registry and publishes the family targets", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    await store.createDate(fam("Via job"));
    const job = feature.jobs!.find((j) => j.name === "invites")!;
    await job.run({ env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } });
    expect(standinCalendar.events.map((e) => e.title)).toEqual(["Gezin: Via job"]);
    expect(t.standins.calendar).toBe(standinCalendar);
  });
});

describe("review-item failure", () => {
  it("does not duplicate the event and still records the delivery", async () => {
    const s = setup();
    for (let i = 1; i <= 9; i++) await s.store.createDate(fam(`R ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`));
    const broken = { ...s.store, createReviewItem: async () => { throw new Error("boom"); } } as typeof s.store;
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, targets: [familyTarget] }, broken);
    expect(s.cal.events).toHaveLength(9);
    s.t.clock.set("2026-09-21T10:15:00Z");
    await s.run();
    expect(s.cal.events).toHaveLength(9);
    expect((await s.t.db.prepare("SELECT COUNT(*) AS n FROM calendar_events WHERE state = 'sent'").first<{ n: number }>())!.n).toBe(9);
  });

  it("targets the Date when there is a dateId, else the item key", async () => {
    const s = setup();
    const ids: string[] = [];
    for (let i = 1; i <= 9; i++) ids.push((await s.store.createDate(fam(`T ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`))).date.id);
    await s.run();
    expect((await s.store.listReviewItems("open"))[0]).toMatchObject({ target_type: "date", target_id: ids[8] });
    const s2 = setup({ WORK_EMAIL_DAN: "dan@work.test" });
    const period: CalendarTarget = {
      id: "work", budgetKey: "work",
      desired: async () => [1, 2, 3, 4].map((n) => ({ key: `period:${n}`, event: { calendar: "work", title: "Vrij", start: "2026-12-2" + n, end: "2026-12-2" + n, allDay: true, attendees: ["dan@work.test"], busy: false } })),
    };
    await runPublisher({ env: s2.t.env, db: s2.t.db, clock: s2.t.clock, targets: [period] }, s2.store);
    expect((await s2.store.listReviewItems("open"))[0]!.target_id).toBe("period:4");
  });
});
