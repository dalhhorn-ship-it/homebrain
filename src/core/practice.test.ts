import { describe, expect, it } from "vitest";
import { practiceMoments } from "./practice";

const T = "2026-11-30";
const dues = (test: string, today = T) => practiceMoments(test, today).map((m) => m.due);

describe("practiceMoments", () => {
  it("D >= 10 uses 10, 5 and 1 days before", () => {
    expect(dues("2026-12-20")).toEqual(["2026-12-10", "2026-12-15", "2026-12-19"]);
    expect(practiceMoments("2026-12-20", T).map((m) => m.label)).toEqual(["Oefenen", "Oefenen", "Herhalen"]);
    expect(dues("2026-12-10")).toEqual(["2026-11-30", "2026-12-05", "2026-12-09"]); // D = 10
  });
  it("squeezes D 3..9: today, middle, test - 1", () => {
    expect(dues("2026-12-07")).toEqual(["2026-11-30", "2026-12-03", "2026-12-06"]);
    expect(dues("2026-12-03")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(dues("2026-12-09")).toEqual(["2026-11-30", "2026-12-04", "2026-12-08"]);
  });
  it("gives fewer cards with fewer than three days", () => {
    expect(dues("2026-12-02")).toEqual(["2026-11-30", "2026-12-01"]);
    expect(dues("2026-12-01")).toEqual(["2026-11-30"]);
    expect(practiceMoments("2026-12-01", T)[0]!.label).toBe("Oefenen");
    expect(dues("2026-11-30")).toEqual([]);
    expect(dues("2026-11-20")).toEqual([]);
  });
  it("never lands in the past or on the test day, always distinct and ascending", () => {
    for (let n = 0; n < 40; n++) {
      const test = new Date(Date.parse(`${T}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
      const d = dues(test);
      expect(d.length).toBe(Math.min(3, n));
      expect(new Set(d).size).toBe(d.length);
      for (const x of d) { expect(x >= T).toBe(true); expect(x < test).toBe(true); }
      expect([...d].sort()).toEqual(d);
    }
  });
});
