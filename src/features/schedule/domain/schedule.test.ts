import { describe, expect, it } from "vitest";
import { entryInput, occurrences, validityLabel, whenLabel, type ScheduleEntry } from "./schedule";

const e = (o: Partial<ScheduleEntry>): ScheduleEntry => ({
  id: "x", kid_id: "loui", title: "T", place: null, weekday: 6, start_time: "09:45", end_time: "10:45", day_part: null,
  valid_from: "2026-11-30", valid_until: null, skip_school_holidays: false, exceptions: [], ...o,
});

describe("occurrences", () => {
  it("lists the weekday inside the window, inclusive, never before valid_from", () => {
    const r = occurrences([e({})], "2026-11-01", "2026-12-13");
    expect(r.map((o) => o.date)).toEqual(["2026-12-05", "2026-12-12"]);
  });
  it("stops after valid_until (inclusive)", () => {
    const r = occurrences([e({ valid_until: "2027-02-27" })], "2027-02-20", "2027-03-10");
    expect(r.map((o) => o.date)).toEqual(["2027-02-20", "2027-02-27"]);
  });
  it("skips yearly exception periods that wrap the new year, and one-off periods", () => {
    const bso = e({ weekday: 3, start_time: null, end_time: null, day_part: "middag", exceptions: [{ from: "12-24", until: "01-01" }] });
    expect(occurrences([bso], "2026-12-16", "2027-01-10").map((o) => o.date)).toEqual(["2026-12-16", "2026-12-23", "2027-01-06"]);
    const once = e({ exceptions: [{ from: "2026-12-05", until: "2026-12-05" }] });
    expect(occurrences([once], "2026-12-01", "2026-12-13").map((o) => o.date)).toEqual(["2026-12-12"]);
  });
  it("hides in holidays only when skip_school_holidays is on", () => {
    const h = [{ from: "2026-12-19", until: "2027-01-03" }];
    expect(occurrences([e({ weekday: 1 })], "2026-12-21", "2026-12-21", h)).toHaveLength(1);
    expect(occurrences([e({ weekday: 1, skip_school_holidays: true })], "2026-12-21", "2026-12-21", h)).toHaveLength(0);
  });
  it("orders timed before day-part on one day", () => {
    const r = occurrences([e({ title: "BSO", weekday: 1, start_time: null, end_time: null, day_part: "middag" }), e({ title: "Les", weekday: 1, start_time: "16:00", end_time: "17:00" })], "2026-12-07", "2026-12-07");
    expect(r.map((o) => o.title)).toEqual(["Les", "BSO"]);
  });
  it("returns nothing for an empty or inverted window", () => {
    expect(occurrences([e({})], "2026-12-10", "2026-12-01")).toEqual([]);
  });
});

describe("entryInput", () => {
  const ok = { kid_id: "loui", title: "Z", weekday: 4, start_time: "16:00", end_time: "17:00", valid_from: "2026-12-01" };
  it("accepts time or day part, rejects both/neither/unknown fields/bad dates", () => {
    expect(entryInput.safeParse(ok).success).toBe(true);
    expect(entryInput.safeParse({ ...ok, start_time: undefined, end_time: undefined, day_part: "hele dag" }).success).toBe(true);
    expect(entryInput.safeParse({ ...ok, day_part: "middag" }).success).toBe(false);
    expect(entryInput.safeParse({ ...ok, start_time: undefined, end_time: undefined }).success).toBe(false);
    expect(entryInput.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(entryInput.safeParse({ ...ok, valid_from: "2026-02-30" }).success).toBe(false);
    expect(entryInput.safeParse({ ...ok, valid_until: "2026-11-01" }).success).toBe(false);
    expect(entryInput.safeParse({ ...ok, exceptions: [{ from: "13-01", until: "01-01" }] }).success).toBe(false);
  });
});

describe("labels", () => {
  it("doorlopend / t/m and time / day part", () => {
    expect(validityLabel({ valid_until: null })).toBe("doorlopend");
    expect(validityLabel({ valid_until: "2027-02-27" })).toBe("t/m 2027-02-27");
    expect(whenLabel({ start_time: "09:45", end_time: "10:45", day_part: null })).toBe("09:45-10:45");
    expect(whenLabel({ start_time: null, end_time: null, day_part: "middag" })).toBe("middag (na school)");
  });
});
