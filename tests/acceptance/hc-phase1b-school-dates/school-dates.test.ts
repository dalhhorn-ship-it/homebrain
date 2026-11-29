// HC-5b acceptance (PRD hc-phase1b-school-dates). Public surface only: createTestApp(), registered holiday-import job, store API, data files.
// Not locked (see manifest questions): c4 (no way to seed old government dates), c7 (no way to inject a bad row).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";

const json = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const HOL = "data/holidays/holidays.json";
const SCH = "data/holidays/school-calendar.json";
const STUDY = ["2026-09-16", "2026-11-17", "2027-01-04", "2027-02-18", "2027-03-30", "2027-04-23", "2027-06-11"];
const day = (s: string) => s.slice(0, 10);
const nextDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

async function setup() {
  const t = createTestApp({ now: "2026-09-21T10:00:00Z" });
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  const importJobs = jobs.filter((j) => /holiday/i.test(`${j.feature} ${j.name}`));
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  const runImport = async () => {
    if (importJobs.length === 0) throw new Error("no registered feature job whose name contains 'holiday'");
    for (const j of importJobs) await j.run(ctx as any);
  };
  return { t, store: createStore(t.db, t.clock), runImport };
}
const endsOn = (d: any, last: string) => d.end === last || d.end === nextDay(last); // inclusive or exclusive end

describe("HC-5b school calendar (Ter Cleeff 2026-27)", () => {
  it("c1: Herfst, Voorjaar and Zomer 2026-27 start and end on the school's dates, all-day, holiday, work", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const all = await store.listDates();
    for (const [re, start, last] of [[/herfst/i, "2026-10-10", "2026-10-18"], [/voorjaar/i, "2027-02-19", "2027-02-28"], [/zomer/i, "2027-07-10", "2027-08-22"]] as const) {
      const rows = all.filter((d: any) => re.test(d.title) && d.kind === "holiday" && day(d.start) >= "2026-08-01" && day(d.start) <= "2027-08-31");
      expect(rows, String(re)).toHaveLength(1);
      expect(rows[0]!.start).toBe(start);
      expect(endsOn(rows[0], last), `${re} end ${rows[0]!.end}`).toBe(true);
      expect(rows[0]!.all_day).toBe(true);
      expect(rows[0]!.visibility).toBe("work");
    }
  });

  it("c3: exactly 7 study-day Dates on the listed dates, work, applying to both kids", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const sd = (await store.listDates()).filter((d: any) => d.kind === "study_day");
    expect(sd.map((d: any) => day(d.start)).sort()).toEqual(STUDY);
    for (const d of sd as any[]) {
      expect(d.visibility).toBe("work");
      expect(d.all_day).toBe(true);
      expect(d.kid_id ?? null, "no kid: applies to both").toBeNull();
    }
  });

  it("c5: running the import again creates 0 and updates 0", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const first = await store.listDates();
    await runImport();
    const second = await store.listDates();
    expect(second.filter((d: any) => d.kind === "study_day")).toHaveLength(7); // the combined import covers the study days too
    expect(second).toHaveLength(first.length);
    expect(new Set(second.map((d: any) => d.dedup_key)).size).toBe(second.length);
    const reports = (await store.listRunReports()).filter((r: any) => /holiday|import|school/i.test(r.automation));
    // report order within one fixed-clock instant is not defined: judge the pair, not "the last"
    expect(reports).toHaveLength(2);
    const created = reports.map((r: any) => r.counts.created as number);
    expect(created.reduce((a: number, b: number) => a + b, 0)).toBe(second.length); // all Dates came from run one
    expect(Math.min(...created)).toBe(0);
    expect(reports.map((r: any) => r.counts.updated ?? 0)).toEqual([0, 0]);
  });

  it("c6: one Run report per job run, counts are the sum of the holiday and school-calendar parts", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const reports = (await store.listRunReports()).filter((r: any) => /holiday|import|school/i.test(r.automation));
    expect(reports).toHaveLength(1);
    const c = reports[0]!.counts as any;
    const total = (await store.listDates()).length;
    expect((await store.listDates()).filter((d: any) => d.kind === "study_day")).toHaveLength(7);
    expect(c.created).toBe(total); // empty store: every Date, holidays and study days, was created in this one run
    expect(c.read).toBeGreaterThanOrEqual(total);
    expect(c.updated ?? 0).toBe(0);
  });

  it("c8: data files validate: start<=end, no overlap, five periods per year, no study day inside a holiday, 2027-28 unverified", () => {
    const hol = json(HOL);
    const sch = json(SCH);
    const byYear = new Map<string, any[]>();
    for (const h of hol.schoolHolidays) byYear.set(h.schoolYear, [...(byYear.get(h.schoolYear) ?? []), h]);
    expect([...byYear.keys()].sort()).toEqual(["2026-27", "2027-28"]);
    for (const [y, rows] of byYear) {
      expect(rows, y).toHaveLength(5);
      const sorted = [...rows].sort((a, b) => a.start.localeCompare(b.start));
      sorted.forEach((r, i) => {
        expect(r.start <= r.end, r.id).toBe(true);
        if (i > 0) expect(sorted[i - 1]!.end < r.start, `${sorted[i - 1]!.id} overlaps ${r.id}`).toBe(true);
      });
    }
    const studyRows = Object.values(sch).find((v) => Array.isArray(v)) as any[];
    expect(studyRows.map((r) => r.date).sort()).toEqual(STUDY);
    expect(sch.schoolYear).toBe("2026-27");
    for (const r of studyRows) {
      expect(r.id).toBe(`2026-27:studiedag:${r.date}`);
      for (const h of hol.schoolHolidays) expect(r.date >= h.start && r.date <= h.end, `${r.date} inside ${h.id}`).toBe(false);
    }
    for (const r of byYear.get("2027-28")!) expect(r.verified ?? hol.verified).toBe(false);
  });

  it("c9: the data files contain no child name, address or personal data", () => {
    for (const p of [HOL, SCH]) {
      const s = readFileSync(p, "utf8");
      expect(s, p).not.toMatch(/@/);
      expect(s, p).not.toMatch(/Loui|Edial/i);
    }
  });
});
