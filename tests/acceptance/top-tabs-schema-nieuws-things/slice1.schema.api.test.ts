// HC-35 slice 1 data (PRD top-tabs-schema-nieuws-things, criteria 3-4): the seeded School entries and the regular entries, read through
// the public API GET /api/app/schedule. JSON casing is not named by the PRD: fields are found by key pattern. How a "school holiday day"
// is excluded is not named (manifest questions): only the flag "Niet in schoolvakanties" (skip_school_holidays) on School is checked.
// c4's BSO/Karate/Judo weekdays and the BSO gap 24 Dec-1 Jan already hold today (HC-28 c5, c9): a test of them would pass without the
// feature, so only the Schema week UI test (slice1.schema.ui.test.ts, c4) is locked for c4.
import { describe, expect, it } from "vitest";
import { entriesOf, setup } from "../calendar-recurring-maillinks/helpers";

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
});
