import { describe, expect, it } from "vitest";
import type { CardRow, DateRow, SummaryRow } from "../../../core/model";
import {
  buildCalendar, buildOverview, buildTasks, buildTests, columnOf, datesOnDay, filterCards, filterDates, groupByColumn, kidName,
  HIDE_SCHOOL_IN_AGENDA, layoutFor, monthGrid, scheduleViews, statusFor, toCardView, toDateView, twoWeekRange, weekDays,
} from "./views";

const date = (o: Partial<DateRow>): DateRow => ({
  notes: "", id: "d", title: "Titel", start: "2026-09-21", end: null, all_day: true, kind: "event", kid_id: null, visibility: "cockpit",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-09-01T00:00:00Z", ...o,
});
const card = (o: Partial<CardRow>): CardRow => ({ position: 0,
  id: "c", system_key: null, title: "Kaart", notes: "", due: null, owner: "Unassigned", status: "open", column: "todo",
  type: "taak", test_date_id: null, kid_id: null, created_at: "2026-09-01T00:00:00Z", ...o,
});
const summary = (o: Partial<SummaryRow>): SummaryRow => ({ id: "s", text: "Nieuws", kid_id: null, group_name: null, created_at: "2026-09-20T10:00:00Z", ...o });

describe("ranges and layout", () => {
  it("covers this week and next, Monday to Sunday", () => {
    expect(twoWeekRange("2026-09-23")).toEqual({ from: "2026-09-21", to: "2026-10-04" });
    expect(twoWeekRange("2026-09-27")).toEqual({ from: "2026-09-21", to: "2026-10-04" }); // Sunday
  });
  it("picks layouts by width", () => {
    expect([320, 743, 744, 1179, 1180, 1600].map(layoutFor)).toEqual(["phone", "phone", "tablet", "tablet", "laptop", "laptop"]);
  });
  it("builds whole-week month grids starting on Monday", () => {
    const g = monthGrid(2026, 9);
    expect(g[0]).toBe("2026-08-31");
    expect(g.at(-1)).toBe("2026-10-04");
    expect(g.length % 7).toBe(0);
    expect(monthGrid(2026, 12).at(-1)).toBe("2027-01-03");
    expect(weekDays("2026-09-27")[0]).toBe("2026-09-21");
  });
});

describe("date views", () => {
  it("shows timed dates on the Amsterdam day and time", () => {
    const v = toDateView(date({ start: "2026-09-21T22:30:00Z", all_day: false }));
    expect(v.day).toBe("2026-09-22");
    expect(v.time).toBe("00:30");
    expect(toDateView(date({ end: "2026-09-23" })).endDay).toBe("2026-09-23");
  });
  it("hides rejected dates from calendar and overview", () => {
    const rows = [date({ id: "a" }), date({ id: "b", status: "rejected" })];
    expect(buildCalendar(rows).map((d) => d.id)).toEqual(["a"]);
    const o = buildOverview({ me: "Dan", today: "2026-09-21", dates: rows, cards: [], summaries: [], reviewOpen: 0 });
    expect(o.dates.map((d) => d.id)).toEqual(["a"]);
  });
  it("a holiday or study day without a kid shows for every kid; other null-kid dates do not", () => {
    const v = [toDateView(date({ id: "h", kind: "holiday", kid_id: null, visibility: "family" })), toDateView(date({ id: "s", kind: "study_day", kid_id: null, visibility: "family" })), toDateView(date({ id: "e", kind: "event", kid_id: null, visibility: "family" }))];
    expect(filterDates(v, { kidId: "loui", layers: ["family"] }).map((d) => d.id)).toEqual(["h", "s"]);
  });
  it("finds multi-day dates on each day and filters by child and layer", () => {
    const v = [toDateView(date({ id: "a", start: "2026-09-21", end: "2026-09-23", kid_id: "loui", visibility: "family" })), toDateView(date({ id: "b" }))];
    expect(datesOnDay(v, "2026-09-22").map((d) => d.id)).toEqual(["a"]);
    expect(filterDates(v, { kidId: "loui", layers: ["family", "cockpit"] }).map((d) => d.id)).toEqual(["a"]);
    expect(filterDates(v, { kidId: null, layers: ["cockpit"] }).map((d) => d.id)).toEqual(["b"]);
    expect(filterDates(v, { kidId: null, layers: [] })).toEqual([]);
  });
});

describe("overview", () => {
  it("lists the dates that have an open review item (reviewDates), so only those Voorstel chips can be tapped", () => {
    const rows = [date({ id: "a", status: "proposed" }), date({ id: "b", status: "proposed" })];
    const o = buildOverview({ me: "Dan", today: "2026-09-21", dates: rows, cards: [], summaries: [], reviewOpen: 1, reviewDates: ["a"] });
    expect(o.reviewDateIds).toEqual(["a"]);
  });
  const dates = [
    date({ id: "in", start: "2026-10-02" }), date({ id: "out", start: "2026-10-05" }), date({ id: "past", start: "2026-09-20" }),
    date({ id: "span", start: "2026-09-18", end: "2026-09-22" }),
  ];
  it("lists this week and next, my open cards, unassigned and new news", () => {
    const cards = [
      card({ id: "mine", owner: "Dan" }), card({ id: "theirs", owner: "Partner" }), card({ id: "free" }),
      card({ id: "done", owner: "Dan", status: "done", column: "done" }),
    ];
    const news = [summary({ id: "new" }), summary({ id: "old", created_at: "2026-08-01T10:00:00Z" })];
    const o = buildOverview({ me: "Dan", today: "2026-09-21", dates, cards, summaries: news, reviewOpen: 3 });
    expect(o.dates.map((d) => d.id)).toEqual(["span", "in"]);
    expect(o.myCards.map((c) => c.id)).toEqual(["mine"]);
    expect(o.unassigned.map((c) => c.id)).toEqual(["free"]);
    expect(o.news.map((s) => s.id)).toEqual(["new"]);
    expect(o.reviewCount).toBe(3);
  });
  it("is relative to the signed-in parent", () => {
    const cards = [card({ id: "mine", owner: "Dan" }), card({ id: "p", owner: "Partner" })];
    const o = buildOverview({ me: "Partner", today: "2026-09-21", dates: [], cards, summaries: [], reviewOpen: 0 });
    expect(o.myCards.map((c) => c.id)).toEqual(["p"]);
  });
});

describe("tests tab", () => {
  it("groups practise moments per test and counts the ticked ones", () => {
    const rows = [date({ id: "t1", kind: "test", start: "2026-09-30", title: "Toets rekenen" }), date({ id: "e", kind: "event" })];
    const cards = [
      card({ id: "m1", type: "oefenen", test_date_id: "t1", due: "2026-09-28", status: "done", column: "done" }),
      card({ id: "m2", type: "oefenen", test_date_id: "t1", due: "2026-09-26" }),
      card({ id: "x" }),
    ];
    const t = buildTests(rows, cards, "2026-09-21");
    expect(t).toHaveLength(1);
    expect(t[0]!.moments.map((m) => m.id)).toEqual(["m2", "m1"]);
    expect(t[0]!.doneCount).toBe(1);
  });
  it("drops finished past tests but keeps past ones with open moments", () => {
    const rows = [date({ id: "p1", kind: "test", start: "2026-09-10" }), date({ id: "p2", kind: "test", start: "2026-09-11" })];
    const cards = [card({ id: "o", test_date_id: "p2", type: "oefenen" })];
    expect(buildTests(rows, cards, "2026-09-21").map((t) => t.test.id)).toEqual(["p2"]);
  });
});

describe("tasks", () => {
  it("maps columns and status consistently", () => {
    expect(columnOf({ column: "doing", status: "open" })).toBe("doing");
    expect(columnOf({ column: "doing", status: "done" })).toBe("done");
    expect(columnOf({ column: "weird", status: "open" })).toBe("todo");
    expect(columnOf({ column: "done", status: "open" })).toBe("todo");
    expect(statusFor("done")).toBe("done");
    expect(statusFor("inbox")).toBe("open");
  });
  const cards = [
    toCardView(card({ id: "a", owner: "Dan", kid_id: "loui", column: "doing", due: "2026-09-25" })),
    toCardView(card({ id: "b", owner: "Partner", column: "inbox" })),
    toCardView(card({ id: "c", due: "2026-09-22" })),
    toCardView(card({ id: "d", due: "2026-09-23" })),
  ];
  it("filters by owner relative to me, and by child", () => {
    const ids = (f: Parameters<typeof filterCards>[1], me: "Dan" | "Partner" = "Dan") => filterCards(cards, f, me).map((c) => c.id);
    expect(ids({ owner: "all", kidId: null })).toEqual(["a", "b", "c", "d"]);
    expect(ids({ owner: "mine", kidId: null })).toEqual(["a"]);
    expect(ids({ owner: "partner", kidId: null })).toEqual(["b"]);
    expect(ids({ owner: "mine", kidId: null }, "Partner")).toEqual(["b"]);
    expect(ids({ owner: "partner", kidId: null }, "Partner")).toEqual(["a"]);
    expect(ids({ owner: "unassigned", kidId: null })).toEqual(["c", "d"]);
    expect(ids({ owner: "all", kidId: "loui" })).toEqual(["a"]);
  });
  it("groups into four columns sorted by due date", () => {
    const g = groupByColumn(cards);
    expect(g.todo.map((c) => c.id)).toEqual(["c", "d"]);
    expect(g.doing.map((c) => c.id)).toEqual(["a"]);
    expect(g.inbox).toHaveLength(1);
    expect(g.done).toEqual([]);
  });
  it("resolves kid names", () => {
    expect(kidName([{ id: "loui", name: "Loui" }], "loui")).toBe("Loui");
    expect(kidName([], null)).toBeNull();
    expect(kidName([], "zzz")).toBeNull();
  });
});

describe("scheduleViews (HC-28)", () => {
  const entry = (o: object) => ({ id: "e1", kid_id: "L", title: "Karate", place: null, weekday: 6, start_time: "09:45", end_time: "10:45", day_part: null, valid_from: "2026-11-30", valid_until: null, skip_school_holidays: false, exceptions: [], ...o }) as never;
  it("turns occurrences into confirmed family agenda rows, day-part entries without a time", () => {
    const v = scheduleViews([entry({}), entry({ id: "e2", title: "BSO", weekday: 1, start_time: null, end_time: null, day_part: "middag" })], "2026-12-05", "2026-12-07", []);
    expect(v.map((x) => [x.day, x.title, x.time, x.kidId])).toEqual([["2026-12-05", "Karate", "09:45", "L"], ["2026-12-07", "BSO - middag (na school)", null, "L"]]);
    expect(v[0]).toMatchObject({ layer: "family", status: "confirmed", id: "schedule:e1:2026-12-05" });
  });
  it("keeps seeded School entries out of the agenda while HIDE_SCHOOL_IN_AGENDA is on (one-line flip)", () => {
    expect(HIDE_SCHOOL_IN_AGENDA).toBe(true);
    const v = scheduleViews([entry({ id: "s", title: "School", weekday: 1, start_time: "08:30", end_time: "14:30" }), entry({ weekday: 1, title: "Judo" })], "2026-12-07", "2026-12-07", []);
    expect(v.map((x) => x.title)).toEqual(["Judo"]);
  });
  it("skip_school_holidays hides the occurrence inside a holiday Date", () => {
    const hol = date({ kind: "holiday", start: "2026-12-05", end: "2026-12-06" });
    expect(scheduleViews([entry({ skip_school_holidays: true })], "2026-12-05", "2026-12-12", [hol]).map((x) => x.day)).toEqual(["2026-12-12"]);
  });
  it("buildCalendar and buildOverview merge them in", () => {
    expect(buildCalendar([], undefined, [entry({})], "2026-12-02").some((x) => x.day === "2026-12-05")).toBe(true);
    const o = buildOverview({ me: "Dan", today: "2026-12-02", dates: [], cards: [], summaries: [], reviewOpen: 0, entries: [entry({})] });
    expect(o.dates.map((x) => x.day)).toEqual(["2026-12-05", "2026-12-12"]);
  });
});

describe("testDay on card views (HC-34)", () => {
  const dates = [
    date({ id: "t1", kind: "test", start: "2026-12-08", all_day: true }),
    date({ id: "t2", kind: "test", start: "2026-12-09T08:30:00Z", all_day: false }), // 09:30 Amsterdam
    date({ id: "t3", kind: "test", start: "2026-12-10", status: "rejected" }),
    date({ id: "t4", kind: "test", start: "2026-11-01" }), // in the past
  ];
  const cards = [
    card({ id: "a", owner: "Dan", test_date_id: "t1" }), card({ id: "b", owner: "Dan", test_date_id: "t2" }),
    card({ id: "c", owner: "Dan", test_date_id: "t3" }), card({ id: "d", owner: "Dan", test_date_id: "gone" }),
    card({ id: "e", owner: "Dan" }), card({ id: "f", owner: "Dan", test_date_id: "t4" }),
    card({ id: "g", owner: "Dan", test_date_id: "t1", status: "done", column: "done" }),
  ];
  const days = (cs: { id: string; testDay: string | null }[]) => Object.fromEntries(cs.map((c) => [c.id, c.testDay]));
  const want = { a: "2026-12-08", b: "2026-12-09", c: null, d: null, e: null, f: "2026-11-01" };
  it("is the Amsterdam civil day, null without a usable test, and keeps testDateId", () => {
    expect(toCardView(cards[0]).testDay).toBeNull(); // no dates given
    const t = buildTasks(cards, new Map(), undefined, dates);
    expect(days(t)).toMatchObject(want);
    expect(t.find((c) => c.id === "a")!.testDateId).toBe("t1");
    expect(t.find((c) => c.id === "g")!.testDay).toBe("2026-12-08"); // done cards too
  });
  it("is set in the overview and the tests view", () => {
    const o = buildOverview({ me: "Dan", today: "2026-12-02", dates, cards, summaries: [], reviewOpen: 0 });
    expect(days(o.myCards)).toMatchObject(want);
    const tv = buildTests(dates, cards, "2026-11-01");
    expect(tv.find((x) => x.test.id === "t1")!.moments.map((m) => m.testDay)).toEqual(["2026-12-08", "2026-12-08"]);
  });
});

describe("toDateView source link (HC-35)", () => {
  it("shows the first safe http(s) link of the notes as source, nothing for other text", () => {
    expect(toDateView(date({ notes: "Neem mee. Bron: https://www.artis.nl/nl, tot dan https://b.test" })).source).toBe("https://www.artis.nl/nl");
    expect("source" in toDateView(date({ notes: "javascript:alert(1) of ftp://x.test" }))).toBe(false);
    expect("source" in toDateView(date({}))).toBe(false);
  });
});
