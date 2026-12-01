import { jobDue } from "../../../platform/feature";
import { describe, expect, it } from "vitest";
import data from "../../../../data/holidays/holidays.json";
import calendarFile from "../../../../data/holidays/school-calendar.json";
import fixture from "../fixtures/school-calendar.json";
import { createStore } from "../../../core";
import { fixedClock } from "../../../platform/clock";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import { feature, runImport } from "../server";
import { fixtureSource, holidayFile, importHolidays, importSchoolCalendar, validateHolidayFile } from "./import";

function setup() {
  const db = new NodeSqliteDb();
  applyMigrations(db);
  const clock = fixedClock("2026-11-29T10:00:00Z");
  return { db, clock, store: createStore(db, clock) };
}
const file = holidayFile.parse(data);

describe("holiday data file", () => {
  it("is valid, records source and retrieval date, and flags verification", () => {
    expect(validateHolidayFile(file)).toEqual([]);
    expect(file.source).toMatch(/^https:\/\/www\.rijksoverheid\.nl/);
    expect(file.retrieved).toBe("2026-11-29");
  });
  it("has the exact verified 2026-27 holiday dates, and stays unverified for 2027-28", () => {
    const y = file.schoolHolidays.filter((h) => h.schoolYear === "2026-27").map((h) => [h.id, h.start, h.end]);
    expect(y).toEqual([
      ["2026-27:herfst", "2026-10-10", "2026-10-18"], ["2026-27:kerst", "2026-12-19", "2027-01-03"],
      ["2026-27:voorjaar", "2027-02-19", "2027-02-28"], ["2026-27:mei", "2027-04-24", "2027-05-09"],
      ["2026-27:zomer", "2027-07-10", "2027-08-22"],
    ]);
    expect(file.verified).toBe(false);
  });
  it("has the 7 study days, none inside a holiday period", () => {
    const days = calendarFile.rows.map((r) => r.date);
    expect(days).toEqual(["2026-09-16", "2026-11-17", "2027-01-04", "2027-02-18", "2027-03-30", "2027-04-23", "2027-06-11"]);
    for (const d of days) {
      expect(file.schoolHolidays.filter((h) => d >= h.start && d <= h.end).map((h) => h.id)).toEqual([]);
    }
  });
  it("updates moved holidays in place when the real file follows an older one", async () => {
    const { store, db } = setup();
    const old: Record<string, { start?: string; end?: string }> = {
      "2026-27:herfst": { start: "2026-10-17", end: "2026-10-25" },
      "2026-27:voorjaar": { start: "2027-02-20", end: "2027-02-28" },
      "2026-27:zomer": { start: "2027-07-17", end: "2027-08-29" },
    };
    const older = { ...file, schoolHolidays: file.schoolHolidays.map((h) => ({ ...h, ...(old[h.id] ?? {}) })) };
    await importHolidays(store, db, older);
    const before = (await store.listDates()).filter((d) => ["Herfstvakantie", "Voorjaarsvakantie", "Zomervakantie"].includes(d.title) && d.start < "2027-09-01");
    const r = await importHolidays(store, db, file);
    expect(r).toMatchObject({ updated: 3, created: 0, errors: [] });
    const after = await store.listDates();
    expect(after).toHaveLength(43);
    for (const [id, name, start, end] of [["2026-27:herfst", "Herfstvakantie", "2026-10-10", "2026-10-18"], ["2026-27:voorjaar", "Voorjaarsvakantie", "2027-02-19", "2027-02-28"], ["2026-27:zomer", "Zomervakantie", "2027-07-10", "2027-08-22"]] as const) {
      const was = before.find((d) => d.title === name && d.start === old[id]!.start)!;
      const now = after.filter((d) => d.title === name && d.start === start);
      expect(now).toHaveLength(1);
      expect(now[0]).toMatchObject({ id: was.id, end });
      expect(after.filter((d) => d.title === name && d.start === old[id]!.start)).toHaveLength(0);
    }
  });
  it("re-import over existing rows (NULL end/kid/notes) binds no undefined, like D1", async () => {
    const { store, db } = setup();
    await runImport(store, db, data, calendarFile);
    await db.prepare("UPDATE dates SET status = 'proposed'").run(); // force the update path on every row
    const r = await runImport(store, db, data, calendarFile);
    expect(r.errors).toEqual([]);
    expect(r).toMatchObject({ created: 0, updated: r.read });
  });
  it("KNOWN: import flips a rejected Date back to confirmed (status is in the update)", async () => {
    const { store, db } = setup();
    await importHolidays(store, db, file);
    const d = (await store.listDates())[0]!;
    await store.updateDate(d.id, { status: "rejected" });
    await importHolidays(store, db, file);
    expect((await store.getDate(d.id))!.status).toBe("confirmed");
  });
  it("detects bad ranges, overlaps and wrong counts", () => {
    const bad = { ...file, schoolHolidays: [
      { id: "a", schoolYear: "2026-27", name: "A", start: "2026-10-20", end: "2026-10-10" },
      { id: "b", schoolYear: "2026-27", name: "B", start: "2026-10-05", end: "2026-10-22" },
    ] };
    const errs = validateHolidayFile(bad).join("|");
    expect(errs).toContain("start after end");
    expect(errs).toContain("expected 5");
    expect(errs).toContain("overlaps");
  });
});

describe("importHolidays", () => {
  it("imports school holidays as work and national ones as family, no day shift", async () => {
    const { store, db } = setup();
    const r = await importHolidays(store, db, file);
    expect(r).toMatchObject({ read: 43, created: 43, updated: 0, skipped: 0, errors: [] });
    const dates = await store.listDates();
    const kerst = dates.find((d) => d.title === "Kerstvakantie" && d.start === "2026-12-19")!;
    expect(kerst).toMatchObject({ end: "2027-01-03", all_day: true, kind: "holiday", visibility: "work", status: "confirmed" });
    expect(dates.filter((d) => d.visibility === "work")).toHaveLength(10);
    for (const [t, s] of [["Koningsdag", "2027-04-27"], ["Hemelvaartsdag", "2027-05-06"], ["Tweede Kerstdag", "2026-12-26"]]) {
      expect(dates.find((d) => d.title === t && d.start === s)?.visibility).toBe("family");
    }
    expect(dates.filter((d) => d.visibility === "family").map((d) => d.title)).not.toContain("Zomervakantie");
  });
  it("is idempotent", async () => {
    const { store, db } = setup();
    await importHolidays(store, db, file);
    const r = await importHolidays(store, db, file);
    expect(r).toMatchObject({ created: 0, updated: 0, skipped: 43 });
    expect(await store.listDates()).toHaveLength(43);
  });
  it("updates a changed entry instead of duplicating, and reports the clash of an impossible one", async () => {
    const { store, db } = setup();
    await importHolidays(store, db, file);
    const changed = { ...file, schoolHolidays: file.schoolHolidays.map((h) => h.id === "2026-27:herfst" ? { ...h, start: "2026-10-18" } : h) };
    const r = await importHolidays(store, db, changed);
    expect(r).toMatchObject({ created: 0, updated: 1 });
    const dates = await store.listDates();
    expect(dates).toHaveLength(43);
    expect(dates.filter((d) => d.title === "Herfstvakantie" && d.start === "2026-10-18")).toHaveLength(1);
    // moving onto another entry's key is an error row, not a crash
    const clash = { ...file, nationalHolidays: file.nationalHolidays.map((h) => h.id === "2026:koningsdag" ? { ...h, name: "Tweede Paasdag", date: "2026-04-06" } : h) };
    const r2 = await importHolidays(store, db, clash);
    expect(r2.errors).toHaveLength(1);
    expect(r2.errors[0]).toContain("2026:koningsdag");
  });
  it("merges a later triage Date with the same key (two source links)", async () => {
    const { store, db } = setup();
    await importSchoolCalendar(store, db, fixtureSource("fx", fixture));
    const { date, created } = await store.createDate({
      title: "Studiedag", start: "2026-11-17", allDay: true, kind: "study_day", kidId: "loui", source: { kind: "mail", ref: "msg-1" },
    });
    expect(created).toBe(false);
    expect(await store.sourceLinks("date", date.id)).toHaveLength(2);
  });
});

describe("importSchoolCalendar", () => {
  it("maps group to kid, no group to both kids, and is idempotent", async () => {
    const { store, db } = setup();
    const r = await importSchoolCalendar(store, db, fixtureSource("fx", fixture));
    expect(r).toMatchObject({ read: 3, created: 3, errors: [] });
    const dates = await store.listDates();
    expect(dates.find((d) => d.start === "2026-11-17")).toMatchObject({ kind: "study_day", kid_id: "loui", visibility: "work", title: "Studiedag" });
    expect(dates.find((d) => d.start === "2026-12-04")).toMatchObject({ kid_id: null, title: "Studiedag" });
    expect(dates.find((d) => d.start === "2027-03-05")).toMatchObject({ kid_id: "edial", title: "Margedag" });
    const again = await importSchoolCalendar(store, db, fixtureSource("fx", fixture));
    expect(again).toMatchObject({ created: 0, updated: 0, skipped: 3 });
    expect(await store.listDates()).toHaveLength(3);
  });
  it("updates a moved study day", async () => {
    const { store, db } = setup();
    await importSchoolCalendar(store, db, fixtureSource("fx", fixture));
    const moved = fixture.map((x) => x.id === "fx-2" ? { ...x, date: "2026-12-07" } : x);
    expect(await importSchoolCalendar(store, db, fixtureSource("fx", moved))).toMatchObject({ updated: 1, created: 0 });
    expect((await store.listDates()).map((d) => d.start)).toContain("2026-12-07");
  });
  it("skips bad rows with row references and imports the rest", async () => {
    const { store, db } = setup();
    const rows = [{ id: "a", date: "2026-13-45" }, { id: "b", date: "2026-11-17", end: "2026-11-10" }, "junk", { id: "c", date: "2026-11-18" }, { date: "2026-11-19" }];
    const r = await importSchoolCalendar(store, db, fixtureSource("bad", rows));
    expect(r.created).toBe(1);
    expect(r.errors).toHaveLength(4);
    expect(r.errors[3]).toContain("bad row 5");
    expect(r.errors[0]).toContain("bad row a");
    expect(r.errors[1]).toContain("bad row b");
  });
  it("proposes a Date for an unknown group and raises one review item", async () => {
    const { store, db } = setup();
    const rows = [{ id: "u", date: "2026-11-20", group: "Groep 9Z" }];
    await importSchoolCalendar(store, db, fixtureSource("u", rows));
    await importSchoolCalendar(store, db, fixtureSource("u", rows));
    const [d] = await store.listDates();
    expect(d).toMatchObject({ status: "proposed", kid_id: null });
    expect(await store.listReviewItems("open")).toHaveLength(1);
  });
});

describe("unknown group later becomes known", () => {
  it("confirms the proposed Date and assigns the kid via store.updateDate", async () => {
    const { store, db } = setup();
    const rows = [{ id: "u", date: "2026-11-20", group: "Groep 9Z" }];
    await importSchoolCalendar(store, db, fixtureSource("u", rows));
    await db.prepare("INSERT INTO groups (name, kid_id) VALUES ('Groep 9Z', 'loui')").run();
    const r = await importSchoolCalendar(store, db, fixtureSource("u", rows));
    expect(r.updated).toBe(1);
    expect(r.errors).toEqual([]);
    const [d] = await store.listDates();
    expect(d).toMatchObject({ status: "confirmed", kid_id: "loui" });
    expect(await store.listReviewItems("open")).toEqual([]);
  });
});

describe("holiday-import job", () => {
  it("a successful import holds for 30 days; a failed run is retried after a day", async () => {
    const { db, clock } = setup();
    const log = { info() {}, warn() {}, error() {} } as never;
    const job = feature.jobs![0]!;
    expect(job.minIntervalHours).toBe(24 * 30);
    expect(job.retryAfterHours).toBe(24);
    expect(await jobDue(job, db, clock.now())).toBe(true);
    await job.run({ env: {} as never, db, clock, log });
    clock.set("2026-12-15T10:00:00Z");
    expect(await jobDue(job, db, clock.now())).toBe(false);
    clock.set("2026-12-29T10:01:00Z");
    expect(await jobDue(job, db, clock.now())).toBe(true);
  });
  it("a failed run blocks only for a day", async () => {
    const { db, clock } = setup();
    const job = feature.jobs![0]!;
    await db.prepare("INSERT INTO run_reports (id, automation, started_at, status) VALUES ('f1', 'holiday-import', ?, 'error')").bind(clock.now().toISOString()).run();
    clock.set("2026-11-29T22:00:00Z");
    expect(await jobDue(job, db, clock.now())).toBe(false);
    clock.set("2026-11-30T10:01:00Z");
    expect(await jobDue(job, db, clock.now())).toBe(true);
  });
  it("re-running the job changes nothing", async () => {
    const { db, clock, store } = setup();
    const log = { info() {}, warn() {}, error() {} } as never;
    await feature.jobs![0]!.run({ env: {} as never, db, clock, log });
    const firstId = (await store.listRunReports())[0]!.id;
    const n = (await store.listDates()).length;
    clock.set("2026-11-30T10:01:00Z");
    await feature.jobs![0]!.run({ env: {} as never, db, clock, log });
    expect((await store.listDates()).length).toBe(n);
    const reports = await store.listRunReports();
    expect(reports).toHaveLength(2);
    const latest = reports.find((r) => r.id !== firstId)!;
    expect(latest.counts).toMatchObject({ created: 0, updated: 0 });
  });
  it("a bad school-calendar row surfaces in the run report without zeroing holiday counts", async () => {
    const { db, store } = setup();
    const res = await runImport(store, db, data, { schoolYear: "bad", rows: [{ id: "x1", date: "2026-13-45" }, { id: "ok", date: "2026-11-18" }] });
    expect(res.created).toBe(44);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toContain("school-bad row x1");
  });
  it("imports and writes a Run report; carries no personal data", async () => {
    const { db, clock, store } = setup();
    const log = { info() {}, warn() {}, error() {} } as never;
    await feature.jobs![0]!.run({ env: {} as never, db, clock, log });
    const [rep] = await store.listRunReports();
    expect(rep).toMatchObject({ automation: "holiday-import", status: "ok", counts: { read: 50, created: 50 } });
    const study = (await store.listDates()).filter((d) => d.kind === "study_day");
    expect(study.map((d) => d.start).sort()).toEqual(["2026-09-16", "2026-11-17", "2027-01-04", "2027-02-18", "2027-03-30", "2027-04-23", "2027-06-11"]);
    expect(study.every((d) => d.kid_id === null && d.visibility === "work")).toBe(true);
    expect(JSON.stringify(await store.listDates())).not.toMatch(/@/);
  });
});
