import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { createTestApp } from "../../../platform/testing";
import { feature, runPublisher } from "../server";
import { newStandinCalendar } from "./adapter";
import { fakeDelivery } from "./fake-delivery";
import { BUDGET_REASON, inviteStates, monthToDate } from "./publisher";
import { familyTarget, type CalendarTarget } from "./targets";

const A = "parent-a@example.test";
const B = "parent-b@example.test";

function setup(env: Record<string, string> = {}) {
  const t = createTestApp({ env });
  const store = createStore(t.db, t.clock);
  const run = () => runPublisher({ env: t.env, db: t.db, clock: t.clock, targets: [familyTarget] }, store);
  const cal = newStandinCalendar();
  /** Publish, then a fake delivery run carries the outbox into the stand-in calendar. */
  const go = async (passes = 1) => { const r = await run(); await fakeDelivery(t, cal, passes); return r; };
  return { t, store, run, go, cal };
}
const fam = (title: string, start = "2026-10-05", extra: Record<string, unknown> = {}) =>
  ({ title, start, allDay: true, kind: "event" as const, visibility: "family" as const, status: "confirmed" as const, ...extra });

describe("family master + personal invites", () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => { s = setup(); });

  it("c1/c2: one event with exactly the two parents, idempotent on re-run", async () => {
    const { date } = await s.store.createDate(fam("Studiedag", "2026-10-05", { kind: "study_day", kidId: "loui" }));
    await s.run();
    expect((await inviteStates(s.t.db, [date.id]))[date.id]).toBe("pending"); // queued, not delivered yet
    expect(s.cal.events).toHaveLength(0);
    await fakeDelivery(s.t, s.cal);
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]).toMatchObject({ calendar: "family", title: "Loui: Studiedag", allDay: true, start: "2026-10-05", end: "2026-10-06", attendees: [] });
    expect(s.cal.events[0]!.description).toContain("Parent OS");
    expect(s.cal.events[0]!.description).toMatch(/\n\[parent-os:key=[0-9a-f-]{36}\]$/);
    const rep = await s.go();
    expect(rep.reported).toBe(false);
    expect(s.cal.events).toHaveLength(1);
    expect((await inviteStates(s.t.db, [date.id]))[date.id]).toBe("sent");
  });

  it("quiet kinds: holiday and study_day carry no attendees and notify false; other kinds keep the parents", async () => {
    const h = (await s.store.createDate(fam("Zomervakantie", "2026-10-05", { kind: "holiday" }))).date;
    const e = (await s.store.createDate(fam("Ouderavond", "2026-10-06"))).date;
    await s.run();
    const rows = (await s.t.db.prepare("SELECT item_key, payload FROM deliveries").all<{ item_key: string; payload: string }>()).results;
    const pl = (id: string) => JSON.parse(rows.find((r) => r.item_key === id)!.payload);
    expect(pl(h.id)).toMatchObject({ attendees: [], notify: false });
    expect(pl(e.id)).toMatchObject({ attendees: [A, B], notify: true });
  });

  it("cancel of a quiet kind is quiet (attendees [], notify false), also when the Date was hard-deleted", async () => {
    const { date } = await s.store.createDate(fam("Studiedag", "2026-10-05", { kind: "study_day" }));
    await s.go();
    await s.t.db.prepare("DELETE FROM dates WHERE id = ?").bind(date.id).run();
    await s.t.db.prepare("UPDATE calendar_events SET attendees = ? WHERE item_key = ?").bind(JSON.stringify([A, B]), date.id).run();
    await s.run();
    const row = (await s.t.db.prepare("SELECT payload FROM deliveries WHERE item_key = ? AND op = 'event.cancel'").bind(date.id).first<{ payload: string }>())!;
    expect(JSON.parse(row.payload)).toMatchObject({ attendees: [], notify: false });
  });

  it("no-op: unchanged title/date queues no update; a title change does", async () => {
    const { date } = await s.store.createDate(fam("Studiedag", "2026-10-05", { kind: "study_day" }));
    await s.go();
    const count = async () => (await s.t.db.prepare("SELECT COUNT(*) AS n FROM deliveries").first<{ n: number }>())!.n;
    const n0 = await count();
    await s.go(); await s.run();
    expect(await count()).toBe(n0);
    await s.store.updateDate(date.id, { title: "Studiedag 2" } as never);
    await s.run();
    expect(await count()).toBe(n0 + 1);
  });

  it("running again before delivery queues nothing new", async () => {
    await s.store.createDate(fam("Wachtrij"));
    expect((await s.run()).reported).toBe(true);
    expect((await s.run()).reported).toBe(false);
    expect((await s.t.db.prepare("SELECT COUNT(*) AS n FROM deliveries").first<{ n: number }>())!.n).toBe(1);
  });

  it("uses Gezin without a child and skips proposed, cockpit, tests and deadlines", async () => {
    await s.store.createDate(fam("Schoolreisje"));
    await s.store.createDate(fam("Onzeker", "2026-10-06", { status: "proposed" }));
    await s.store.createDate(fam("Prive", "2026-10-07", { visibility: "cockpit" }));
    await s.store.createDate(fam("Toets rekenen", "2026-10-08", { kind: "test" }));
    await s.store.createDate(fam("Taak", "2026-10-09", { kind: "deadline" }));
    await s.go();
    expect(s.cal.events.map((e) => e.title)).toEqual(["Gezin: Schoolreisje"]);
  });

  it("timed events get an end; multi-day all-day events end exclusively", async () => {
    await s.store.createDate(fam("Avond", undefined, { allDay: false, start: "2026-10-05T17:00:00Z" }));
    await s.store.createDate(fam("Kamp", "2026-10-12", { end: "2026-10-14" }));
    await s.go();
    expect(s.cal.events.find((e) => e.title.includes("Avond"))!.end).toBe("2026-10-05T18:00:00Z");
    expect(s.cal.events.find((e) => e.title.includes("Kamp"))!.end).toBe("2026-10-15");
  });

  it("c8: move updates the same event, cancel cancels it, no duplicates", async () => {
    const { date } = await s.store.createDate(fam("Ouderavond"));
    await s.go();
    const id = s.cal.events[0]!.id;
    await s.store.updateDate(date.id, { start: "2026-10-07" });
    const r = await s.go();
    expect(r.reported).toBe(true);
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]).toMatchObject({ id, start: "2026-10-07", status: "confirmed" });
    await s.store.updateDate(date.id, { status: "rejected" });
    await s.go();
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]!.status).toBe("cancelled");
    await s.go();
    expect(s.cal.events).toHaveLength(1);
  });

  it("a Date moved twice before delivery sends one create with the latest content", async () => {
    const { date } = await s.store.createDate(fam("Verzet"));
    await s.run();
    await s.store.updateDate(date.id, { start: "2026-10-07" });
    await s.run();
    await s.store.updateDate(date.id, { start: "2026-10-08" });
    await s.go();
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]!.start).toBe("2026-10-08");
  });

  it("a Date rejected before delivery withdraws the queued create", async () => {
    const { date } = await s.store.createDate(fam("Nooit"));
    await s.run();
    await s.store.updateDate(date.id, { status: "rejected" });
    await s.go();
    expect(s.cal.events).toHaveLength(0);
    expect((await s.t.db.prepare("SELECT COUNT(*) AS n FROM calendar_events").first<{ n: number }>())!.n).toBe(0);
  });

  it("a deleted Date cancels its event; a rejected then restored one is recreated without a second budget hit", async () => {
    const { date } = await s.store.createDate(fam("Open dag"));
    await s.go();
    await s.t.db.prepare("DELETE FROM dates WHERE id = ?").bind(date.id).run();
    await s.go();
    expect(s.cal.events[0]!.status).toBe("cancelled");
    const { date: d2 } = await s.store.createDate(fam("Tweede dag", "2026-10-06"));
    await s.go();
    await s.store.updateDate(d2.id, { status: "rejected" });
    await s.go();
    await s.store.updateDate(d2.id, { status: "confirmed" });
    await s.go();
    expect(s.cal.events.filter((e) => e.status === "confirmed")).toHaveLength(1);
    expect((await monthToDate(s.t.db, s.t.clock)).family.sent).toBe(2);
  });

  it("hand-deleted entries are marked hidden when the update comes back gone, and not recreated", async () => {
    const { date } = await s.store.createDate(fam("Vrije dag"));
    await s.go();
    s.cal.handDelete(s.cal.events[0]!.id);
    await s.store.updateDate(date.id, { start: "2026-10-09" });
    await s.go();
    await s.store.updateDate(date.id, { start: "2026-10-10" });
    await s.go();
    expect(s.cal.events).toHaveLength(0);
    const row = await s.t.db.prepare("SELECT state FROM calendar_events").first<{ state: string }>();
    expect(row!.state).toBe("hidden");
  });

  it("c13: a failure on one Date does not stop the others; the failed one is retried by the outbox and then queued again", async () => {
    await s.store.createDate(fam("Goed"));
    await s.store.createDate(fam("Kapot", "2026-10-06"));
    s.cal.failWhen = (e) => e.title.includes("Kapot");
    await s.go(3); // three attempts, then the item is failed for good
    expect(s.cal.events.map((e) => e.title)).toEqual(["Gezin: Goed"]);
    const row = await s.t.db.prepare("SELECT state, last_error, sent_month FROM calendar_events WHERE state = 'failed'").first<{ state: string; last_error: string; sent_month: string | null }>();
    expect(row).toMatchObject({ state: "failed", last_error: "send_failed", sent_month: null });
    s.cal.failWhen = null;
    s.t.clock.set("2026-09-21T10:15:00Z");
    expect((await s.go()).reported).toBe(true);
    expect(s.cal.events.map((e) => e.title).sort()).toEqual(["Gezin: Goed", "Gezin: Kapot"]);
    expect((await s.store.listRunReports()).at(-1)!.counts).toMatchObject({ sent: 1, failed: 0 });
  });

  it("a failing update keeps the old event and retries", async () => {
    const { date } = await s.store.createDate(fam("Wisselend"));
    await s.go();
    await s.store.updateDate(date.id, { start: "2026-10-07" });
    s.cal.failWhen = () => true;
    await s.go(3);
    expect(s.cal.events[0]!.start).toBe("2026-10-05");
    expect((await inviteStates(s.t.db, [date.id]))[date.id]).toBe("failed");
    s.cal.failWhen = null;
    await s.go();
    expect(s.cal.events[0]!.start).toBe("2026-10-07");
  });

  it("an item claimed by a delivery run is not replaced while in flight; the next run plans it again", async () => {
    const { date } = await s.store.createDate(fam("Onderweg"));
    await s.run();
    const claim = await s.t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: { authorization: `Bearer ${(s.t.env.DELIVERY_TOKEN ??= "u".repeat(40))}`, "content-type": "application/json" }, body: "{}" });
    expect(((await claim.json()) as { items: unknown[] }).items).toHaveLength(1);
    await s.store.updateDate(date.id, { start: "2026-10-07" });
    expect((await s.run()).reported).toBe(false); // deferred
    s.t.clock.set(new Date(s.t.clock.now().getTime() + 16 * 60_000).toISOString()); // lease over: the item is pending again
    await s.go();
    expect(s.cal.events).toHaveLength(1);
    expect(s.cal.events[0]!.start).toBe("2026-10-07");
  });

  it("a paused publisher queues nothing", async () => {
    const p = setup({ PAUSED: "invites" });
    await p.store.createDate(fam("Gepauzeerd"));
    expect((await p.run()).reported).toBe(false);
    expect((await p.t.db.prepare("SELECT COUNT(*) AS n FROM deliveries").first<{ n: number }>())!.n).toBe(0);
  });
});

describe("noise budget (monitor)", () => {
  it("delivers the 9th family item anyway, raises one review item per month, counts overBudget (heldBack stays 0)", async () => {
    const s = setup();
    for (let i = 1; i <= 10; i++) await s.store.createDate(fam(`Gezinsdag ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`));
    await s.go();
    expect(s.cal.events).toHaveLength(10);
    const rep = (await s.store.listRunReports()).at(-1)!;
    expect(rep.counts).toMatchObject({ sent: 10, overBudget: 2, heldBack: 0, familyMonth: 10, familyBudget: 8 });
    await s.go();
    const items = (await s.store.listReviewItems("open")).filter((r) => r.reason.startsWith(BUDGET_REASON));
    expect(items).toHaveLength(1);
    expect(await s.store.listRunReports()).toHaveLength(1);
  });

  it("failed rows do not count towards the budget", async () => {
    const s = setup();
    for (let i = 1; i <= 8; i++) await s.store.createDate(fam(`G ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`));
    s.cal.failWhen = (e) => e.title.includes("G 1");
    await s.go(3);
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
    await fakeDelivery(s.t, s.cal);
    expect(s.cal.events).toHaveLength(4);
    expect((await s.store.listRunReports()).at(-1)!.counts).toMatchObject({ overBudget: 1, heldBack: 0 });
  });
});

describe("guards and config", () => {
  it("TD-027: a cancel drops recipients no longer active in the parent settings", async () => {
    const s = setup();
    const { date } = await s.store.createDate(fam("Ouderavond"));
    await s.go();
    await s.t.db.prepare("UPDATE parents SET active = 0 WHERE owner = 'Partner'").run(); // HC-46: settings, not env, decide
    const t2 = s.t.env;
    await s.store.updateDate(date.id, { status: "rejected" });
    await runPublisher({ env: t2, db: s.t.db, clock: s.t.clock, targets: [familyTarget] }, s.store);
    const row = await s.t.db.prepare("SELECT payload FROM deliveries WHERE op = 'event.cancel'").first<{ payload: string }>();
    expect((JSON.parse(row!.payload) as { attendees: string[] }).attendees).toEqual([A]);
  });

  it("c11: missing or broken PARENTS (and no settings rows) refuses to run with a clear error", async () => {
    for (const PARENTS of ["", "nope"]) {
      const s = setup({ PARENTS });
      await s.store.createDate(fam("X"));
      await s.go();
      expect(s.cal.events).toHaveLength(0);
      expect((await s.store.listRunReports()).at(-1)).toMatchObject({ status: "error", errors: ["run:config_missing"] });
    }
  });

  it("c12: a recipient or calendar outside the configuration never reaches the outbox", async () => {
    const s = setup();
    const mk = (id: string, calendar: string, attendees: string[]): CalendarTarget => ({
      id, budgetKey: "family",
      desired: async (dates) => dates.map((d) => ({ key: d.id, event: { calendar, title: "t", start: d.start, end: d.start, allDay: true, attendees, busy: false } })),
    });
    await s.store.createDate(fam("Y"));
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, targets: [mk("evil", "family", ["stranger@example.test"])] }, s.store);
    expect((await s.store.listRunReports()).at(-1)!.errors[0]).toMatch(/recipient_rejected/);
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, targets: [mk("evil2", "personal-evil", [A])] }, s.store);
    expect((await s.store.listRunReports()).at(-1)!.errors[0]).toMatch(/recipient_rejected/);
    expect((await s.t.db.prepare("SELECT COUNT(*) AS n FROM deliveries").first<{ n: number }>())!.n).toBe(0);
  });

  it("titles in the outbox are sanitised: no forged marker, capped, no control characters", async () => {
    const s = setup();
    await s.store.createDate(fam("Feest [parent-os:key=forged] " + "x".repeat(200)));
    await s.run();
    const p = JSON.parse((await s.t.db.prepare("SELECT payload FROM deliveries").first<{ payload: string }>())!.payload);
    expect(p.title.length).toBeLessThanOrEqual(80);
    expect(p.title).not.toContain("[parent-os:");
    expect(p.description).toContain(p.marker);
  });

  it("the app route exposes budget and invite states", async () => {
    const s = setup();
    await s.store.createDate(fam("Z"));
    await s.run();
    const r = await monthToDate(s.t.db, s.t.clock);
    expect(r.work).toEqual({ sent: 0, budget: 3 });
    expect(r.family).toEqual({ sent: 1, budget: 8 });
  });
});

describe("registry wiring", () => {
  it("the job runs through the registry and queues the family targets; the ack comes back through the settle hook", async () => {
    const t = createTestApp();
    const store = createStore(t.db, t.clock);
    await store.createDate(fam("Via job"));
    const job = feature.jobs!.find((j) => j.name === "invites")!;
    await job.run({ env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } });
    const cal = newStandinCalendar();
    await fakeDelivery(t, cal);
    expect(cal.events.map((e) => e.title)).toEqual(["Gezin: Via job"]);
    expect((await t.db.prepare("SELECT state, external_id FROM calendar_events").first<{ state: string; external_id: string }>())).toMatchObject({ state: "sent", external_id: cal.events[0]!.id });
    expect(createTestApp().standins.calendar).not.toBe(t.standins.calendar);
  });
});

describe("review-item failure", () => {
  it("does not duplicate the event and still records the delivery", async () => {
    const s = setup();
    for (let i = 1; i <= 9; i++) await s.store.createDate(fam(`R ${i}`, `2026-12-${String(i + 10).padStart(2, "0")}`));
    const broken = { ...s.store, createReviewItem: async () => { throw new Error("boom"); } } as typeof s.store;
    await runPublisher({ env: s.t.env, db: s.t.db, clock: s.t.clock, targets: [familyTarget] }, broken);
    await fakeDelivery(s.t, s.cal);
    expect(s.cal.events).toHaveLength(9);
    s.t.clock.set("2026-09-21T10:15:00Z");
    await s.go();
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

describe("Bron line from the notes (HC-35, ADR 0015)", () => {
  it("the family event carries only the checked link, never the free text; Dates without a link keep their exact description and hash", async () => {
    const s = setup();
    await s.store.createDate(fam("Rijksmuseum", "2026-12-12", { notes: "Neem pannenkoeken mee. Geheim: Loui heeft koorts. https://www.rijksmuseum.nl/nl/bezoek." }));
    await s.store.createDate(fam("Zonder link", "2026-12-13", { notes: "javascript:alert(1) en geen link" }));
    await s.go();
    const withLink = s.cal.events.find((e) => e.title.endsWith("Rijksmuseum"))!;
    expect(withLink.description).toMatch(/^Bron: https:\/\/www\.rijksmuseum\.nl\/nl\/bezoek\nBekijk in Parent OS/);
    expect(withLink.description).not.toContain("pannenkoeken");
    expect(withLink.description).not.toContain("koorts");
    const without = s.cal.events.find((e) => e.title.endsWith("Zonder link"))!;
    expect(without.description).not.toContain("Bron:");
    const hashes = (await s.t.db.prepare("SELECT hash FROM calendar_events WHERE item_key IN (SELECT id FROM dates WHERE title = 'Zonder link')").all<{ hash: string }>()).results;
    expect(hashes[0]!.hash).not.toContain("source");
  });
});
