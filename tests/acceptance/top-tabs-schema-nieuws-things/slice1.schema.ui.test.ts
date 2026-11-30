// HC-35 slice 1 UI (PRD top-tabs-schema-nieuws-things, criteria 1-4, 6): the Schema top tab shows Maandag to Zondag per kid. Through the
// Shell (laptop) with the real feature UIs; the /schedule poll fixture has the shape of GET /api/app/schedule as used by the earlier
// suites (entries with kid_id, title, weekday 1=Mon..7=Sun, start_time/end_time or day_part, valid_from/valid_until,
// skip_school_holidays, exceptions). "This week" = the week of the frozen clock (Wed 2026-11-25, or the date set per test).
// Approximated: the week sits above the entry list (PRD: "the entry list ... stays below the week"), so the first 14 weekday names in the
// page text are two Monday..Sunday runs (one per kid).
// Not locked (manifest questions): where holiday knowledge for the week view comes from (see slice1.schema.api.test.ts for the data),
// the exact time format in a day, the hint text of the empty Schema, how add/change forms are labelled.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubFetch, fixtures } from "../ipad-kanban-layout/harness";
import { load } from "../ipad-kanban-layout/data";
import { deepLink, gotoTop, isCurrent, meerHas, mountShell, tabBtn } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

const DAYS = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];
const E = (id: string, kid: string, title: string, weekday: number, o: Record<string, unknown> = {}) => ({
  id, kid_id: kid, kid_name: kid === "loui" ? "Loui" : "Edial", title, place: null, weekday, start_time: null, end_time: null, day_part: null,
  valid_from: "2026-09-01", valid_until: null, skip_school_holidays: false, exceptions: [], ...o,
});
const school = (kid: string) => [1, 2, 4, 5].map((d) => E(`${kid}-sch${d}`, kid, "School", d, { start_time: "08:30", end_time: "14:30", skip_school_holidays: true }))
  .concat([E(`${kid}-sch3`, kid, "School", 3, { start_time: "08:30", end_time: "12:00", skip_school_holidays: true })]);
const BSO = E("l-bso", "loui", "BSO Hoenstraat", 1, { day_part: "middag" });
const KARATE = E("l-kar", "loui", "Karate", 6, { start_time: "09:45", end_time: "10:45" });
const JUDO = E("e-judo", "edial", "Judo", 6, { start_time: "09:45", end_time: "10:45" });

function schedule(entries: unknown[]) { fixtures["/schedule"] = { entries }; }
beforeEach(() => { stubFetch(); load(); schedule([]); });
afterEach(() => { vi.unstubAllGlobals(); });

async function schema(layout: "laptop" | "tablet" = "laptop") {
  const m = await mountShell(layout);
  await gotoTop(m, "Schema");
  return m;
}
const dayTokens = (t: string) => [...t.matchAll(/Maandag|Dinsdag|Woensdag|Donderdag|Vrijdag|Zaterdag|Zondag/g)].map((x) => x[0]);
const count = (hay: string, re: RegExp) => (hay.match(new RegExp(re.source, "g")) ?? []).length;

describe("HC-35 slice 1: Schema week view", () => {
  it("c6: Schema sits in the top bar between Kalender and Toetsen and is no longer listed in Meer", async () => {
    const m = await mountShell("laptop");
    expect(tabBtn(m, "Schema"), "Schema in the top bar").toBeTruthy();
    await gotoTop(m, "Schema");
    expect(isCurrent(tabBtn(m, "Schema")!)).toBe(true);
    await gotoTop(m, "Meer");
    expect(meerHas(m, /^Schema/), "Meer menu entry Schema").toBe(false);
  });

  it("c6: the section id 'schema' (onOpenSection, as used by the Loui week link) opens the Schema top tab", async () => {
    schedule([BSO]);
    const m = await mountShell("laptop");
    await deepLink(m, "schema");
    expect(isCurrent(tabBtn(m, "Schema")!), "Schema tab current").toBe(true);
    expect(m.text()).toContain("Niets gepland");
  });

  it("c6: the 'Schema' link in Week van Loui opens the Schema top tab", async () => {
    schedule([BSO]);
    fixtures["/loui-week"] = { weekStart: "2026-11-23", icons: false, days: DAYS.map((d, i) => ({ date: `2026-11-${23 + i}`, weekday: d, label: `${23 + i} nov`, school: i < 5 ? "School" : null, holiday: null, schedule: [], events: [], tests: [], practise: [], bring: [] })), soon: [], soonMore: 0 };
    const m = await mountShell("laptop");
    await gotoTop(m, "Meer");
    const b = m.buttons().find((x) => /^Week van Loui/.test(m.text([x])));
    expect(b, "Meer entry Week van Loui").toBeTruthy();
    await m.click(b!);
    const link = m.buttons().find((x) => m.text([x]) === "Schema" && !m.buttons(m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0]?.kids).includes(x));
    expect(link, "the Schema link in the week").toBeTruthy();
    await m.click(link!);
    expect(isCurrent(tabBtn(m, "Schema")!), "Schema tab current").toBe(true);
  });

  for (const now of ["2026-11-25T09:00:00+01:00", "2027-01-06T09:00:00+01:00"]) {
    it(`c1: the Schema tab shows Maandag to Zondag in order for each kid (${now.slice(0, 10)})`, async () => {
      schedule([...school("loui"), ...school("edial"), BSO, KARATE, JUDO]);
      vi.setSystemTime(new Date(now));
      const m = await schema();
      const toks = dayTokens(m.text()).slice(0, 14);
      expect(toks).toEqual([...DAYS, ...DAYS]);
    });
  }

  it("c1: with no entries at all the seven days still show for each kid", async () => {
    const m = await schema();
    expect(dayTokens(m.text()).slice(0, 14)).toEqual([...DAYS, ...DAYS]);
  });

  it("c2: a day without an occurrence for a kid shows 'Niets gepland' (Loui only Monday BSO, Edial nothing: 6 + 7)", async () => {
    schedule([BSO]);
    const m = await schema();
    expect(count(m.text(), /Niets gepland/)).toBe(13);
  });

  it("c2: with School Mon-Fri for both kids only Saturday and Sunday are 'Niets gepland' (2 per kid)", async () => {
    schedule([...school("loui"), ...school("edial")]);
    const m = await schema();
    expect(count(m.text(), /Niets gepland/)).toBe(4);
  });

  it("c3: School shows 08:30-14:30 on four days and 08:30-12:00 on Wednesday for Loui and Edial", async () => {
    schedule([...school("loui"), ...school("edial")]);
    const m = await schema();
    const t = m.text();
    expect(count(t, /08:30\s*[-–—]\s*14:30/), "4 days x 2 kids (the entry list below may repeat them)").toBeGreaterThanOrEqual(8);
    expect(count(t, /08:30\s*[-–—]\s*12:00/), "Wednesday x 2 kids").toBeGreaterThanOrEqual(2);
    expect(count(t, /\bSchool\b/)).toBeGreaterThanOrEqual(10);
  });

  it("c4: BSO, Karate and Judo show in the week with their times (Karate and Judo 09:45-10:45)", async () => {
    schedule([BSO, KARATE, JUDO]);
    const m = await schema();
    const t = m.text();
    expect(t).toContain("BSO Hoenstraat");
    expect(count(t, /Karate/)).toBeGreaterThanOrEqual(1);
    expect(count(t, /Judo/)).toBeGreaterThanOrEqual(1);
    expect(count(t, /09:45\s*[-–—]\s*10:45/)).toBeGreaterThanOrEqual(2);
    // Loui has two occupied days (Mon, Sat), Edial one (Sat): 5 + 6 empty days
    expect(count(t, /Niets gepland/)).toBe(11);
  });

  it("c1: the entry list with '+ Afspraak' stays on the page below the week", async () => {
    schedule([BSO]);
    const m = await schema();
    expect(m.button(/\+ Afspraak/), "+ Afspraak").toBeTruthy();
    expect(m.buttons().some((b) => /^Wijzig/.test(m.text([b]))), "Wijzig").toBe(true);
    expect(m.buttons().some((b) => /^Beëindig/.test(m.text([b]))), "Beëindig").toBe(true);
  });
});
