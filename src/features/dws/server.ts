// HC-59: loads Loui's "Day a Week School" Tuesdays of 2027 (data/dws/dws-2027.json) as quiet Dates of kind "dws". Add-only and idempotent:
// createDate merges on the de-dup key, so a re-run, a manual Date or a mail for the same day never doubles one, and a deleted/rejected
// DWS Date is not brought back. Runs from the 15-minute cron (so it reaches the live database without a manual step).
import data from "../../../data/dws/dws-2027.json";
import { createStore, type Store } from "../../core";
import type { Feature } from "../../platform/feature";

export interface DwsFile { title: string; kidId: string; rows: { date: string; start: string; end: string }[] }
export interface DwsResult { read: number; created: number; skipped: number; errors: string[] }

export async function importDws(store: Store, file: DwsFile): Promise<DwsResult> {
  const r: DwsResult = { read: 0, created: 0, skipped: 0, errors: [] };
  for (const row of file.rows) {
    r.read++;
    try {
      const { created } = await store.createDate({
        title: file.title, start: row.start, end: row.end, allDay: false, kind: "dws", kidId: file.kidId,
        visibility: "family", status: "confirmed", attend: false, source: { kind: "import", ref: `dws:${row.date}` },
      });
      if (created) r.created++; else r.skipped++;
    } catch (e) {
      r.errors.push(`dws ${row.date}: ${e instanceof Error ? e.message : "error"}`);
    }
  }
  return r;
}

export const feature: Feature = {
  jobs: [{
    name: "dws-import",
    minIntervalHours: 24, // static data: once a day is plenty; a failed run retries in an hour
    retryAfterHours: 1,
    async run({ db, clock }) {
      const store = createStore(db, clock);
      const report = await store.createRunReport({ automation: "dws-import" });
      const { errors, ...counts } = await importDws(store, data as DwsFile);
      await store.updateRunReport(report.id, { finishedAt: clock.now().toISOString(), status: errors.length ? "error" : "ok", counts, errors });
    },
  }],
};
