import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import type { ScheduleEntry } from "./schedule";
import { holidaySpans, mondayOfWeek, studyDays, weekGrid } from "./week";

const e = (o: Partial<ScheduleEntry>): ScheduleEntry => ({
  id: "x", kid_id: "loui", title: "School", place: null, weekday: 1, start_time: "08:30", end_time: "14:30", day_part: null,
  valid_from: "2026-11-30", valid_until: null, skip_school_holidays: true, exceptions: [], ...o,
});
const kids = [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }];

describe("weekGrid (HC-35)", () => {
  it("always has Maandag to Zondag per kid, with empty days empty", () => {
    const g = weekGrid([e({})], [], "2026-11-30", kids);
    expect(g.map((k) => k.name)).toEqual(["Loui", "Edial"]);
    expect(g[0]!.days.map((d) => d.weekday)).toEqual(["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"]);
    expect(g[0]!.days.map((d) => d.date)[6]).toBe("2026-12-06");
    expect(g[0]!.days.map((d) => d.items.length)).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(g[1]!.days.every((d) => d.items.length === 0)).toBe(true); // Edial has no entries: all seven days still there
  });
  it("hides skip_school_holidays entries inside a holiday span, keeps the others", () => {
    const bso = e({ id: "b", title: "BSO", weekday: 3, start_time: null, end_time: null, day_part: "middag", skip_school_holidays: false, exceptions: [{ from: "12-24", until: "01-01" }] });
    const g = weekGrid([e({}), e({ id: "w", weekday: 3, end_time: "12:00" }), bso], [{ from: "2026-12-21", until: "2027-01-03" }], "2026-12-21", kids);
    expect(g[0]!.days.map((d) => d.items.map((o) => o.title))).toEqual([[], [], ["BSO"], [], [], [], []]);
    expect(weekGrid([bso], [], "2026-12-28", kids)[0]!.days[2]!.items).toHaveLength(0); // 30 Dec: inside 24 Dec - 1 Jan
  });
});

describe("holidaySpans and mondayOfWeek", () => {
  it("takes holidays only, not rejected, not work-only; all-day and timed", () => {
    const base = { status: "confirmed", end: null, all_day: true };
    expect(holidaySpans([
      { ...base, kind: "holiday", start: "2026-12-19", end: "2027-01-03" },
      { ...base, kind: "study_day", start: "2026-12-07" },
      { ...base, kind: "holiday", start: "2026-05-01", status: "rejected" },
      { ...base, kind: "holiday", start: "2026-04-27" },
      { ...base, kind: "holiday", start: "2026-02-20", visibility: "work" },
    ])).toEqual([{ from: "2026-12-19", until: "2027-01-03" }, { from: "2026-04-27", until: "2026-04-27" }]);
    expect(holidaySpans([{ kind: "holiday", status: "confirmed", start: "2026-12-18T23:00:00Z", end: null, all_day: false }])).toEqual([{ from: "2026-12-19", until: "2026-12-19" }]);
  });
  it("snaps to Monday", () => { expect(mondayOfWeek("2026-12-06")).toBe("2026-11-30"); expect(mondayOfWeek("2026-11-30")).toBe("2026-11-30"); });
});

describe("migration 0023_school_seed", () => {
  const sql = readFileSync("migrations/0023_school_seed.sql", "utf8");
  type R = { kid_id: string; weekday: number; start_time: string; end_time: string; skip: number };
  const school = (db: NodeSqliteDb) => db.raw.prepare("SELECT kid_id, weekday, start_time, end_time, skip_school_holidays AS skip FROM schedule_entries WHERE lower(title) = 'school' ORDER BY kid_id, weekday").all() as unknown as R[];
  it("seeds 08:30-14:30 (Wed 12:00) Mon-Fri for Loui and Edial, off in holidays, and a re-run adds nothing", () => {
    const db = new NodeSqliteDb();
    applyMigrations(db);
    const rows = school(db);
    expect(rows).toHaveLength(10);
    for (const kid of ["edial", "loui"]) expect(rows.filter((r) => r.kid_id === kid).map((r) => [r.weekday, r.start_time, r.end_time])).toEqual([[1, "08:30", "14:30"], [2, "08:30", "14:30"], [3, "08:30", "12:00"], [4, "08:30", "14:30"], [5, "08:30", "14:30"]]);
    expect(rows.every((r) => r.skip === 1)).toBe(true);
    db.exec(sql);
    expect(school(db)).toHaveLength(10);
  });
  it("leaves a School entry already typed in the app alone", () => {
    const db = new NodeSqliteDb();
    for (const f of ["0001_core.sql", "0019_schedule.sql"]) db.exec(readFileSync(`migrations/${f}`, "utf8"));
    db.exec("INSERT INTO schedule_entries (id, kid_id, title, weekday, start_time, end_time, valid_from, created_at, updated_at) VALUES ('mine', 'loui', 'school', 1, '09:00', '15:00', '2026-01-01', '', '')");
    db.exec(sql);
    expect(school(db).filter((r) => r.kid_id === "loui" && r.weekday === 1)).toHaveLength(1);
    expect(school(db).filter((r) => r.kid_id === "loui")).toHaveLength(5);
  });
});

describe("study days (HC-35 rev 1)", () => {
  const school = e({ weekday: 3 }), sport = e({ id: "v", title: "Voetbal", weekday: 3, start_time: "16:00", end_time: "17:00" });
  const wed = (g: ReturnType<typeof weekGrid>, i: number) => g[i]!.days[2]!.items.map((o) => o.title);
  it("a confirmed study day hides School for its kid (null = all), keeps other entries; unconfirmed changes nothing", () => {
    const entries = [school, sport, e({ id: "e2", kid_id: "edial", weekday: 3 })];
    expect(wed(weekGrid(entries, [], "2026-11-30", kids, [{ day: "2026-12-02", kidId: null }]), 0)).toEqual(["Voetbal"]);
    const one = weekGrid(entries, [], "2026-11-30", kids, [{ day: "2026-12-02", kidId: "loui" }]);
    expect(wed(one, 0)).toEqual(["Voetbal"]); expect(wed(one, 1)).toEqual(["School"]);
    expect(wed(weekGrid(entries, [], "2026-11-30", kids), 0)).toEqual(["School", "Voetbal"]);
    expect(weekGrid(entries, [], "2026-11-30", kids, [{ day: "2026-12-03", kidId: null }])[0]!.days[2]!.items).toHaveLength(2);
  });
  it("studyDays() takes confirmed, non-work study days only and expands a range", () => {
    const d = (o: object) => ({ kind: "study_day", status: "confirmed", start: "2026-12-02", end: null, all_day: true, kid_id: null, ...o });
    expect(studyDays([d({}), d({ status: "proposed" }), d({ kind: "holiday" }), d({ visibility: "work" }), d({ start: "2026-12-04", end: "2026-12-05", kid_id: "loui" })]))
      .toEqual([{ day: "2026-12-02", kidId: null }, { day: "2026-12-04", kidId: "loui" }, { day: "2026-12-05", kidId: "loui" }]);
  });
});
