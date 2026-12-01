import { describe, expect, it } from "vitest";
import type { CardRow, DateRow } from "../../../core/model";
import type { ScheduleEntry } from "../../schedule/domain/schedule";
import { buildMyWeek, isoWeekOf, weekLabel } from "./my-week";

const L = { id: "L", name: "Loui" }, E = { id: "E", name: "Edial" };
const MON = "2026-12-07"; // week 50
const entry = (o: Partial<ScheduleEntry>): ScheduleEntry => ({ id: "e", kid_id: "L", title: "School", place: "geheim", weekday: 1, start_time: "08:30", end_time: "14:30", day_part: null, valid_from: "2026-01-01", valid_until: null, skip_school_holidays: true, exceptions: [], ...o });
const date = (o: Partial<DateRow>): DateRow => ({ id: "d", title: "t", start: "2026-12-09", end: null, all_day: true, kind: "event", kid_id: "L", visibility: "family", dedup_key: "k", confidence: null, status: "confirmed", attend: true, created_at: "x", ...o });
const card = (o: Partial<CardRow>): CardRow => ({ id: "c", system_key: null, title: "c", notes: "geheim", due: "2026-12-08", owner: "Dan", status: "open", column: "todo", type: "taak", test_date_id: null, kid_id: "L", created_at: "x", position: 0, ...o });
const build = (o: object = {}) => buildMyWeek({ monday: MON, today: "2026-12-09", kid: L, kids: [L, E], dates: [], cards: [], entries: [], ...o });

describe("week header", () => {
  it("numbers and labels the week", () => {
    expect(isoWeekOf("2026-12-07")).toBe(50);
    expect(isoWeekOf("2027-01-01")).toBe(53);
    expect(isoWeekOf("2026-12-28")).toBe(53);
    expect(weekLabel("2026-12-07")).toBe("7 t/m 13 december");
    expect(weekLabel("2026-11-30")).toBe("30 november t/m 6 december");
    const w = build();
    expect(w.week).toEqual({ monday: MON, sunday: "2026-12-13", isoWeek: 50, label: "7 t/m 13 december" });
    expect(w.days.map((d) => d.date)[6]).toBe("2026-12-13");
    expect(w.prev).toBe("2026-11-30"); expect(w.next).toBe("2026-12-14");
  });
  it("prev and next are null at the bounds", () => {
    const w = build({ bounds: { min: MON, max: MON } });
    expect(w.prev).toBeNull(); expect(w.next).toBeNull();
  });
});

describe("blocks", () => {
  it("tags Schema entries and sorts them by start, untimed last", () => {
    const w = build({ entries: [
      entry({ id: "s" }), entry({ id: "b", title: "BSO", start_time: null, end_time: null, day_part: "middag" }),
      entry({ id: "v", title: "Voetbal", start_time: "16:00", end_time: "17:00" }), entry({ id: "x", title: "Bsoep", start_time: "07:00", end_time: "07:30" }),
    ] });
    expect(w.days[0]!.blocks).toEqual([
      { start: "07:00", end: "07:30", title: "Bsoep", tag: "BSO" },
      { start: "08:30", end: "14:30", title: "School", tag: "School" },
      { start: "16:00", end: "17:00", title: "Voetbal", tag: "Sport" },
      { start: null, end: null, title: "BSO", tag: "BSO" },
    ]);
  });
  it("orders untimed blocks after timed ones by day part, then title", () => {
    const un = (id: string, title: string, day_part: string) => entry({ id, title, start_time: null, end_time: null, day_part: day_part as never });
    const w = build({ entries: [
      un("1", "BSO Hockey", "middag"), un("2", "BSO Computer", "middag"), un("3", "Zwemmen", "ochtend"), un("4", "Overig", "hele dag"), entry({ id: "s" }),
    ] });
    expect(w.days[0]!.blocks.map((b) => b.title)).toEqual(["School", "Zwemmen", "BSO Computer", "BSO Hockey", "Overig"]);
    expect(JSON.stringify(w)).not.toContain("geheim");
  });
  it("shows only the kid's confirmed family dates: his test, his or family-wide attended events", () => {
    const w = build({ dates: [
      date({ id: "1", title: "Toets", kind: "test", start: "2026-12-09" }),
      date({ id: "2", title: "Edial toets", kind: "test", kid_id: "E" }),
      date({ id: "3", title: "Gezin", kind: "event", kid_id: null, start: "2026-12-09T15:00:00Z", all_day: false, end: "2026-12-09T16:00:00Z" }),
      date({ id: "4", title: "Edial event", kid_id: "E" }),
      date({ id: "5", title: "Niet gaan", attend: false }),
      date({ id: "6", title: "Voorstel", status: "proposed" }),
      date({ id: "7", title: "Werk", visibility: "work" }),
      date({ id: "8", title: "Deadline", kind: "deadline" }),
      date({ id: "9", title: "Volgende week", start: "2026-12-14" }),
    ] });
    expect(w.days[2]!.blocks).toEqual([
      { start: "16:00", end: "17:00", title: "Gezin", tag: "Event" },
      { start: null, end: null, title: "Toets", tag: "Toets" },
    ]);
    expect(w.days.flatMap((d) => d.blocks).length).toBe(2);
  });
  it("hides skip_school_holidays entries in a holiday and notes the day; a study day hides School too (rev 2)", () => {
    const hol = date({ id: "h", kind: "holiday", title: "Kerstvakantie", start: "2026-12-09", end: "2026-12-10" });
    const study = date({ id: "s", kind: "study_day", title: "Studiedag", start: "2026-12-11" });
    const w = build({ dates: [hol, study], entries: [entry({ weekday: 3 }), entry({ id: "f", weekday: 5 })] });
    expect(w.days[2]!.blocks).toEqual([]); expect(w.days[2]!.note).toBe("Kerstvakantie"); expect(w.days[3]!.note).toBe("Kerstvakantie");
    expect(w.days[4]!.note).toBe("Studiedag"); expect(w.days[4]!.blocks).toHaveLength(0);
    expect(w.days[0]!.note).toBeNull();
  });
  it("another kid's Schema never shows", () => {
    expect(build({ entries: [entry({ kid_id: "E" })] }).days.every((d) => d.blocks.length === 0)).toBe(true);
  });
});

describe("tasks", () => {
  it("takes the kid's taak, oefenen and meenemen cards due in the week; others stay out", () => {
    const w = build({ cards: [
      card({ id: "1", type: "taak" }), card({ id: "2", type: "oefenen" }), card({ id: "3", type: "meenemen" }),
      card({ id: "4", type: "afspraak" as any }), card({ id: "5", kid_id: null }), card({ id: "6", kid_id: "E" }),
      card({ id: "7", due: null }), card({ id: "8", due: "2026-12-14" }), card({ id: "9", due: "2026-12-06", status: "done" }),
    ] });
    expect(w.tasks.map((t) => t.id)).toEqual(["1", "2", "3"]);
    expect(JSON.stringify(w)).not.toContain("geheim");
  });
  it("shows open overdue ones as late, but not done ones, and not when due is today or later", () => {
    const w = build({ cards: [card({ id: "late", due: "2026-12-01" }), card({ id: "doneold", due: "2026-12-01", status: "done" }), card({ id: "wk", due: "2026-12-08" }), card({ id: "now", due: "2026-12-09" })] });
    expect(w.tasks.map((t) => [t.id, t.late])).toEqual([["late", true], ["wk", true], ["now", false]]);
  });
  it("a future week does not pull overdue cards that are not yet late", () => {
    const w = build({ monday: "2026-12-14", today: "2026-12-09", cards: [card({ id: "a", due: "2026-12-10" }), card({ id: "b", due: "2026-12-15" })] });
    expect(w.tasks.map((t) => t.id)).toEqual(["b"]);
  });
  it("orders by due date then title (not by done), limits to 7 with a +N note", () => {
    const cards = Array.from({ length: 9 }, (_, i) => card({ id: `c${i}`, title: `T${i}`, due: i < 4 ? "2026-12-10" : "2026-12-08", status: i === 8 ? "done" : "open" }));
    const w = build({ cards });
    expect(w.tasks).toHaveLength(7);
    expect(w.more).toBe(2);
    expect(w.tasks.map((t) => t.id)).toEqual(["c4", "c5", "c6", "c7", "c8", "c0", "c1"]);
    expect(w.progress).toEqual({ done: 1, total: 7 });
  });
  it("9 tasks: ticking the first keeps the same 7 tiles in the same order; progress 1 / 7 (shown tasks only, PRD)", () => {
    const mk = (done: string[]) => Array.from({ length: 9 }, (_, i) => card({ id: `c${i}`, title: `T${i}`, due: "2026-12-10", status: done.includes(`c${i}`) ? "done" : "open" }));
    const before = build({ cards: mk([]) });
    const after = build({ cards: mk(["c0"]) });
    const ids = (w: ReturnType<typeof build>) => w.tasks.map((t) => t.id);
    expect(ids(after)).toEqual(ids(before));
    expect(after.tasks[0]!.done).toBe(true);
    expect(after.more).toBe(2);
    expect(after.progress).toEqual({ done: 1, total: 7 });
    expect(ids(build({ cards: mk(["c6", "c0"]) }))).toEqual(ids(before)); // unticking later restores the same order too
  });
  it("an unconfirmed holiday or study day never becomes a day note", () => {
    const w = build({ dates: [date({ id: "p", kind: "study_day", title: "Studiedag?", start: "2026-12-11", status: "proposed" }), date({ id: "r", kind: "holiday", title: "Afgewezen", start: "2026-12-10", status: "rejected" })] });
    expect(w.days.every((d) => d.note === null)).toBe(true);
  });
  it("counts progress over the shown tasks", () => {
    const w = build({ cards: [card({ id: "1" }), card({ id: "2" }), card({ id: "3" }), card({ id: "4", status: "done" })] });
    expect(w.tasks.map((t) => t.done)).toEqual([false, false, false, true]);
    expect(w.progress).toEqual({ done: 1, total: 4 });
    expect(w.more).toBe(0);
  });
});

describe("revision 2: tests of every layer, study days (HC-37 c25, c26)", () => {
  it("shows confirmed tests of the kid and kid-less ones whatever the layer; hides other cockpit items, unconfirmed and the other kid's", () => {
    const w = build({ dates: [
      date({ id: "1", title: "Toets cockpit", kind: "test", visibility: "cockpit" }),
      date({ id: "2", title: "Toets zonder kind", kind: "test", visibility: "cockpit", kid_id: null }),
      date({ id: "3", title: "Toets Edial", kind: "test", visibility: "cockpit", kid_id: "E" }),
      date({ id: "4", title: "Toets open", kind: "test", visibility: "cockpit", status: "proposed" }),
      date({ id: "5", title: "Afspraak cockpit", kind: "event", visibility: "cockpit" }),
      date({ id: "6", title: "Deadline", kind: "deadline", visibility: "cockpit" }),
    ] });
    expect(w.days[2]!.blocks.map((b) => b.title).sort()).toEqual(["Toets cockpit", "Toets zonder kind"]);
    expect(w.days[2]!.blocks.every((b) => b.tag === "Toets")).toBe(true);
  });
  it("a confirmed study day hides School that day, keeps the note and other blocks; unconfirmed or another kid's changes nothing", () => {
    const entries = [entry({ weekday: 3 }), entry({ id: "v", title: "Voetbal", weekday: 3, start_time: "16:00", end_time: "17:00" })];
    const titles = (dates: DateRow[]) => build({ entries, dates }).days[2]!.blocks.map((b) => b.title);
    const sd = (o: Partial<DateRow>) => date({ kind: "study_day", title: "Studiedag", ...o });
    expect(titles([sd({ kid_id: null })])).toEqual(["Voetbal"]);
    expect(titles([sd({})])).toEqual(["Voetbal"]);
    expect(build({ entries, dates: [sd({})] }).days[2]!.note).toBe("Studiedag");
    expect(titles([sd({ status: "proposed" })])).toEqual(["School", "Voetbal"]);
    expect(titles([sd({ kid_id: "E" })])).toEqual(["School", "Voetbal"]);
  });
});

describe("HC-38 Wandscherm switches (allow)", () => {
  const ALL_KINDS = ["study_day", "holiday", "birthday", "event", "deadline", "test", "other"] as const;
  const fixture = () => ({
    dates: [
      ...ALL_KINDS.map((k) => date({ id: `own-${k}`, title: `own ${k}`, kind: k, start: "2026-12-09", attend: true })),
      ...ALL_KINDS.map((k) => date({ id: `none-${k}`, title: `none ${k}`, kind: k, start: "2026-12-10", kid_id: null })),
      ...ALL_KINDS.map((k) => date({ id: `other-${k}`, title: `other ${k}`, kind: k, start: "2026-12-11", kid_id: "E" })),
    ],
    cards: [card({ id: "t", type: "taak" }), card({ id: "o", type: "oefenen" }), card({ id: "m", type: "meenemen" })],
    entries: [entry({ weekday: 1 }), entry({ id: "v", title: "Voetbal", weekday: 4, start_time: "16:00", end_time: "17:00" })],
  });
  const noneOf = (...rows: string[]) => (row: string) => !rows.includes(row);

  it("regression: without allow the output is the Wandscherm defaults and identical to an explicit default allow", () => {
    const a = build(fixture());
    const b = build({ ...fixture(), allow: (r: string) => !["birthday", "deadline", "other"].includes(r) });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const titles = a.days.flatMap((d) => d.blocks.map((x) => x.title));
    expect(titles).toContain("own test"); expect(titles).toContain("own event"); expect(titles).toContain("none test");
    expect(titles.some((t) => /birthday|deadline|other/.test(t))).toBe(false);
    expect(a.tasks).toHaveLength(3);
  });
  it("switching Toetsen off hides every test block and nothing else", () => {
    const w = build({ ...fixture(), allow: noneOf("test") });
    expect(w.days.flatMap((d) => d.blocks).some((b) => b.tag === "Toets")).toBe(false);
    expect(w.days.flatMap((d) => d.blocks).some((b) => b.tag === "Event")).toBe(true);
    expect(w.days[0]!.blocks.map((b) => b.title)).toContain("School");
  });
  it("Afspraken off hides all events; on keeps the attended-only rule", () => {
    expect(build({ ...fixture(), allow: noneOf("event") }).days.flatMap((d) => d.blocks).some((b) => b.tag === "Event")).toBe(false);
    const w = build({ dates: [date({ id: "a", title: "Gaat", kind: "event" }), date({ id: "b", title: "Gaat niet", kind: "event", attend: false })] });
    expect(w.days[2]!.blocks.map((b) => b.title)).toEqual(["Gaat"]);
  });
  it("Schema off hides schedule blocks; a task type off hides those tiles", () => {
    const w = build({ ...fixture(), allow: noneOf("schedule", "oefenen") });
    expect(w.days[0]!.blocks.map((b) => b.title)).not.toContain("School");
    expect(w.tasks.map((t) => t.id).sort()).toEqual(["m", "t"]);
  });
  it("Vakanties off hides the note only: school blocks do not come back", () => {
    const hol = date({ id: "h", kind: "holiday", title: "Kerstvakantie", start: "2026-12-09", end: "2026-12-10" });
    const w = build({ dates: [hol], entries: [entry({ weekday: 3 })], allow: noneOf("holiday") });
    expect(w.days[2]!.note).toBeNull(); expect(w.days[2]!.blocks).toEqual([]);
    const s = build({ dates: [date({ id: "s", kind: "study_day", title: "Studiedag", start: "2026-12-09" })], entries: [entry({ weekday: 3 })], allow: noneOf("study_day") });
    expect(s.days[2]!.note).toBeNull(); expect(s.days[2]!.blocks).toEqual([]);
  });
  it("Verjaardagen, Deadlines, Overig on: own kid and kid-less items with their own tags; other kids never", () => {
    const w = build({ ...fixture(), allow: () => true });
    const tagged = (day: number) => w.days[day]!.blocks.filter((b) => ["Verjaardag", "Deadline", "Overig"].includes(b.tag)).map((b) => `${b.tag}:${b.title}`).sort();
    expect(tagged(2)).toEqual(["Deadline:own deadline", "Overig:own other", "Verjaardag:own birthday"]);
    expect(tagged(3)).toEqual(["Deadline:none deadline", "Overig:none other", "Verjaardag:none birthday"]);
    expect(tagged(4)).toEqual([]);
    expect(w.days[4]!.blocks.map((b) => b.title).some((t) => t.startsWith("other "))).toBe(false);
  });
  it("a parent-only (cockpit) birthday, deadline or other stays off the wall even when its switch is on; a cockpit test still shows", () => {
    const dates = (["birthday", "deadline", "other", "test"] as const).map((k) => date({ id: `c-${k}`, title: `cockpit ${k}`, kind: k, start: "2026-12-09", visibility: "cockpit" }));
    const titles = build({ dates, allow: () => true }).days.flatMap((d) => d.blocks.map((b) => b.title));
    expect(titles).toEqual(["cockpit test"]);
  });
});
