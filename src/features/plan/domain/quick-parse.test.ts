import { describe, expect, it } from "vitest";
import { parseQuick, type QuickContext } from "./quick-parse";

// Wednesday 2026-11-25, 09:00.
const ctx: QuickContext = {
  today: "2026-11-25", now: "09:00",
  kids: [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }],
  types: ["toets", "verjaardag", "studiedag", "anders"],
};
const p = (s: string, c = ctx) => parseQuick(s, c);

describe("parseQuick", () => {
  it("weekdays: next occurrence, today only when the time is still ahead", () => {
    expect(p("zaterdag").date).toBe("2026-11-28");
    expect(p("woensdag 14:00").date).toBe("2026-11-25");
    expect(p("woensdag 08:00").date).toBe("2026-12-02");
    expect(p("dinsdag").date).toBe("2026-12-01");
  });
  it("vandaag, morgen, overmorgen", () => {
    expect([p("vandaag").date, p("morgen").date, p("overmorgen").date]).toEqual(["2026-11-25", "2026-11-26", "2026-11-27"]);
  });
  it("volgende week alone is Monday, with a weekday that day", () => {
    expect(p("volgende week").date).toBe("2026-11-30");
    expect(p("volgende week dinsdag").date).toBe("2026-12-01");
    expect(p("volgende week zondag").date).toBe("2026-12-06");
    expect(parseQuick("volgende week", { ...ctx, today: "2026-11-29" }).date).toBe("2026-11-30");
  });
  it("explicit dates roll to the next future occurrence", () => {
    for (const s of ["5 dec", "5 december", "05-12", "5/12"]) expect(p(s).date).toBe("2026-12-05");
    expect(p("5 nov").date).toBe("2027-11-05");
    expect(p("25 nov").date).toBe("2026-11-25");
    expect(p("31 feb").date).toBeUndefined();
  });
  it("times", () => {
    for (const s of ["14:00", "14.00", "14u", "14 u"]) expect(p(s).time).toBe("14:00");
    expect(p("14u30").time).toBe("14:30");
    expect(p("9:05").time).toBe("09:05");
    expect(p("25:00").time).toBeUndefined();
  });
  it("half N: hours 1-6 are afternoon, 7-11 stay unparsed", () => {
    expect(p("half 3").time).toBe("14:30");
    expect(p("half 6").time).toBe("17:30");
    const r = p("half 8");
    expect(r.time).toBeUndefined();
    expect(r.title).toBe("half 8");
  });
  it("kids and kind words", () => {
    expect(p("Edial").kidId).toBe("edial");
    expect(p("loui toets").kidId).toBe("loui");
    expect(p("toets").type).toBe("toets");
    expect(p("verjaardag oma").type).toBe("verjaardag");
    expect(p("studiedag").type).toBe("studiedag");
    expect(parseQuick("toets", { ...ctx, types: ["anders"] }).type).toBeUndefined();
  });
  it("removes recognised tokens from the title, keeps the rest", () => {
    expect(p("Zaterdag 14:00 naar oma")).toEqual({ title: "naar oma", date: "2026-11-28", time: "14:00" });
    expect(p("morgen 14:00 Loui toets")).toEqual({ title: "", date: "2026-11-26", time: "14:00", kidId: "loui", type: "toets" });
    expect(p("iets met oma")).toEqual({ title: "iets met oma" });
  });
  it("bare hours: 1-6 are afternoon, 7-11 stay unparsed, 'om 3' works, 'om 3 december' stays a date", () => {
    expect(p("3 uur").time).toBe("15:00");
    expect(p("om 3").time).toBe("15:00");
    expect(p("3u30").time).toBe("15:30");
    expect(p("14 uur").time).toBe("14:00");
    const r = p("9 uur");
    expect(r.time).toBeUndefined();
    expect(r.title).toBe("9 uur");
    expect(p("om 8").time).toBeUndefined();
    const d = p("om 3 december");
    expect(d.time).toBeUndefined();
    expect(d.date).toBe("2026-12-03");
  });
  it("vandaag/morgen follow the context given at parse time", () => {
    expect(p("morgen", { ...ctx, today: "2026-12-31" }).date).toBe("2027-01-01");
  });
});
