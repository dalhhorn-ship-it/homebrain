// HC-35 slice 1 data (PRD top-tabs-schema-nieuws-things, criteria 3-4): the seeded School entries and the regular entries, read through
// the public API GET /api/app/schedule and (BSO holiday gap) Loui's week page, as in the HC-28 suite. JSON casing is not named by the PRD:
// fields are found by key pattern. How a "school holiday day" or the BSO gap is stored is not named either (manifest questions): only the
// flag "Niet in schoolvakanties" (skip_school_holidays) on School and the observable week text are checked.
import { describe, expect, it } from "vitest";
import { daySlices, entriesOf, setup } from "../calendar-recurring-maillinks/helpers";

const text = (e: unknown) => JSON.stringify(e);
const wd = (e: any) => Object.entries(e).find(([k]) => /weekday/i.test(k))?.[1];
const skips = (e: any) => Object.entries(e).find(([k]) => /skip.*holiday/i.test(k))?.[1];
async function list() {
  const s = await setup();
  const res = await s.get("/api/app/schedule");
  expect(res.status).toBe(200);
  return { s, entries: entriesOf(await res.json()) };
}
const ofKid = (s: any, e: any, kid: "loui" | "edial") => text(e).includes(s.k[kid]) || text(e).includes(kid === "loui" ? "Loui" : "Edial");

describe("HC-35 slice 1: seeded schedule data", () => {
  for (const kid of ["loui", "edial"] as const) {
    it(`c3: ${kid} has School 08:30-14:30 on Mon, Tue, Thu, Fri and 08:30-12:00 on Wed, each with 'Niet in schoolvakanties' on`, async () => {
      const { s, entries } = await list();
      const school = entries.filter((e) => e.title === "School" && ofKid(s, e, kid));
      for (const day of [1, 2, 4, 5]) {
        const e = school.find((x) => wd(x) === day);
        expect(e, `School on weekday ${day}`).toBeTruthy();
        expect(text(e)).toContain("08:30"); expect(text(e)).toContain("14:30");
        expect(skips(e), "Niet in schoolvakanties").toBe(true);
      }
      const wed = school.find((x) => wd(x) === 3);
      expect(wed, "School on Wednesday").toBeTruthy();
      expect(text(wed)).toContain("08:30"); expect(text(wed)).toContain("12:00"); expect(text(wed)).not.toContain("14:30");
      expect(skips(wed), "Niet in schoolvakanties").toBe(true);
      for (const day of [6, 7]) expect(school.find((x) => wd(x) === day), `no School on weekday ${day}`).toBeFalsy();
    });
  }

  it("c4: BSO Hoenstraat (Mon), BSO CompaNanny (Wed), Karate (Loui, Sat) and Judo (Edial, Sat) are still listed on their weekdays", async () => {
    const { s, entries } = await list();
    const by = (t: string) => entries.find((e) => String(e.title).includes(t));
    expect([wd(by("BSO Hoenstraat")), wd(by("BSO CompaNanny")), wd(by("Karate")), wd(by("Judo"))]).toEqual([1, 3, 6, 6]);
    expect(ofKid(s, by("Karate"), "loui")).toBe(true);
    expect(ofKid(s, by("Judo"), "edial")).toBe(true);
  });

  it("c4: BSO shows in Loui's week before 24 Dec and again after 1 Jan, and is absent from 24 Dec to 1 Jan", async () => {
    const { s } = await list();
    const before = daySlices((await s.printWeek("2026-12-21")).text);
    expect(before[0]).toContain("BSO Hoenstraat"); // Mon 21 Dec
    expect(before[2]).toContain("BSO CompaNanny"); // Wed 23 Dec
    const gap = daySlices((await s.printWeek("2026-12-28")).text);
    expect(gap[0], "Mon 28 Dec").not.toContain("BSO Hoenstraat");
    expect(gap[2], "Wed 30 Dec").not.toContain("BSO CompaNanny");
    const after = daySlices((await s.printWeek("2027-01-04")).text);
    expect(after[0], "Mon 4 Jan").toContain("BSO Hoenstraat");
    expect(after[2], "Wed 6 Jan").toContain("BSO CompaNanny");
  });
});
