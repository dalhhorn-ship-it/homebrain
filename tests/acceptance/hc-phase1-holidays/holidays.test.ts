// HC-5 acceptance (PRD hc-phase1-holidays). Public surface only: createTestApp(), registered feature jobs, src/core store API.
// Criteria 4, 5, 7, 8, 9, 10, 11 are NOT tested: the PRD does not say how the school-year fixture is supplied or where/how the data file is laid out (see manifest questions).
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";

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

const day = (s: string) => s.slice(0, 10);
const find = (rows: any[], re: RegExp, pred: (d: any) => boolean = () => true) => rows.filter((d) => re.test(d.title) && pred(d));

describe("HC-5 holiday import (public store API, registered import job)", () => {
  it("c1: school holidays of 2026-27 and 2027-28 (region noord) exist as all-day multi-day holiday Dates with visibility work", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const holidays = (await store.listDates()).filter((d) => d.kind === "holiday" && d.visibility === "work");
    for (const [from, to] of [["2026-08-01", "2027-08-31"], ["2027-08-01", "2028-08-31"]]) {
      const inYear = holidays.filter((d) => day(d.start) >= from && day(d.start) <= to);
      expect(inYear.length, `school holidays starting ${from}..${to}`).toBe(5);
      for (const d of inYear) {
        expect(d.all_day).toBe(true);
        expect(d.end, d.title).toBeTruthy();
        expect(day(d.end!) > day(d.start), `${d.title} is one multi-day range`).toBe(true);
      }
      for (const re of [/herfst/i, /kerst/i, /voorjaar/i, /mei/i, /zomer/i]) {
        expect(find(inYear, re), `${re} in ${from}`).toHaveLength(1);
      }
    }
  });

  it("c2: Kerstvakantie 2026-27 starts 2026-12-19 and its end covers 3 Jan 2027, all-day, no day shift", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const kerst = find(await store.listDates(), /kerstvakantie/i, (d) => d.kind === "holiday" && day(d.start) >= "2026-12-01" && day(d.start) <= "2026-12-31");
    expect(kerst).toHaveLength(1);
    expect(kerst[0]!.all_day).toBe(true);
    expect(kerst[0]!.start).toBe("2026-12-19");
    expect(kerst[0]!.end! >= "2027-01-03").toBe(true);
    expect(kerst[0]!.end! <= "2027-01-04").toBe(true); // inclusive last day (3 Jan) or exclusive end (4 Jan); never earlier or later
  });

  it("c3: Koningsdag 2027, Hemelvaart 2027 and Tweede Kerstdag 2026 exist with visibility family; no school vacation is family", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const all = await store.listDates();
    const k = find(all, /koningsdag/i, (d) => day(d.start) === "2027-04-27");
    const h = find(all, /hemelvaart/i, (d) => day(d.start) === "2027-05-06");
    const k2 = find(all, /tweede kerstdag/i, (d) => day(d.start) === "2026-12-26");
    for (const [name, rows] of [["Koningsdag", k], ["Hemelvaart", h], ["Tweede Kerstdag", k2]] as const) {
      expect(rows, name).toHaveLength(1);
      expect(rows[0]!.kind).toBe("holiday");
      expect(rows[0]!.visibility).toBe("family");
    }
    for (const d of find(all, /vakantie/i)) expect(d.visibility, d.title).not.toBe("family");
  });

  it("c6: a second run with the same files creates nothing and the run report shows 0 created", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const first = await store.listDates();
    expect(first.length).toBeGreaterThan(10);
    await runImport();
    const second = await store.listDates();
    expect(second).toHaveLength(first.length);
    expect(new Set(second.map((d) => d.dedup_key)).size).toBe(second.length);
    expect(second.map((d) => d.id).sort()).toEqual(first.map((d) => d.id).sort());
    const reports = (await store.listRunReports()).filter((r) => /holiday|import/i.test(r.automation));
    expect(reports).toHaveLength(2);
    const created = reports.map((r) => r.counts.created).sort((a, b) => a! - b!);
    expect(created[0]).toBe(0);
    expect(created[1]).toBeGreaterThan(0);
  });

  it("c12: imported Dates carry only import source links and no mail body or personal data", async () => {
    const { store, runImport } = await setup();
    await runImport();
    const all = await store.listDates();
    expect(all.length).toBeGreaterThan(10);
    for (const d of all) {
      expect(d.title.length, d.title).toBeLessThanOrEqual(80);
      expect(d.title).not.toMatch(/@/);
      const links = await store.sourceLinks("date", d.id);
      expect(links.length).toBeGreaterThan(0);
      for (const l of links) { expect(l.kind).toBe("import"); expect(l.ref).not.toMatch(/@/); }
    }
  });
});
