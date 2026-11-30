// HC-33 review point 7: moving a timed event to another day keeps its local wall-clock time (Europe/Amsterdam).
import { describe, expect, it } from "vitest";
import { localParts, localToUtc, moveToLocalDay } from "./clock";

describe("moveToLocalDay", () => {
  it("28 -> 30 March 2027 (DST starts that Sunday): 10:00 local stays 10:00 local, and 00:30 local on the 28th (still 27th in UTC) too", () => {
    expect(moveToLocalDay("2027-03-28T08:00:00Z", "2027-03-30")).toBe("2027-03-30T08:00:00Z"); // 10:00 CEST both days
    const early = moveToLocalDay("2027-03-27T23:30:00Z", "2027-03-30"); // 00:30 CET on the 28th
    expect(localParts(new Date(early))).toMatchObject({ date: "2027-03-30", time: "00:30" });
  });
  it("across the DST change: Friday 26 March 10:00 CET -> Tuesday 30 March is 10:00 CEST", () => {
    const moved = moveToLocalDay("2027-03-26T09:00:00Z", "2027-03-30");
    expect(moved).toBe("2027-03-30T08:00:00Z");
    expect(localParts(new Date(moved)).time).toBe("10:00");
  });
  it("a 23:30 local event keeps its day and time", () => {
    const moved = moveToLocalDay("2026-12-03T22:30:00Z", "2026-12-04"); // 23:30 CET
    expect(moved).toBe("2026-12-04T22:30:00Z");
    expect(localParts(new Date(moved))).toMatchObject({ date: "2026-12-04", time: "23:30" });
    const summer = moveToLocalDay("2026-07-03T21:30:00Z", "2026-07-06"); // 23:30 CEST
    expect(localParts(new Date(summer))).toMatchObject({ date: "2026-07-06", time: "23:30" });
  });
  it("a 00:30 local event (the previous day in UTC) moves to the picked local day", () => {
    const moved = moveToLocalDay("2026-07-04T22:30:00Z", "2026-07-08"); // 00:30 CEST on the 5th
    expect(localParts(new Date(moved))).toMatchObject({ date: "2026-07-08", time: "00:30" });
  });
  it("leaves an unreadable value alone", () => { expect(moveToLocalDay("nope", "2026-12-04")).toBe("nope"); });
});

describe("localToUtc", () => {
  it("converts winter and summer wall-clock time", () => {
    expect(localToUtc("2026-12-03", "10:00").toISOString()).toBe("2026-12-03T09:00:00.000Z");
    expect(localToUtc("2026-07-03", "10:00").toISOString()).toBe("2026-07-03T08:00:00.000Z");
  });
});
