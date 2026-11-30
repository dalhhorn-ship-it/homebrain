import data from "../../../data/holidays/holidays.json";
import schoolCalendar from "../../../data/holidays/school-calendar.json";
import { createStore, type Store } from "../../core";
import type { Db } from "../../platform/db";
import type { Feature } from "../../platform/feature";
import { fixtureSource, holidayFile, importHolidays, importSchoolCalendar, validateHolidayFile, type ImportResult } from "./domain/import";

export interface CalendarData { schoolYear: string; rows: unknown[] }
const sum = (a: ImportResult, b: ImportResult): ImportResult => ({
  read: a.read + b.read, created: a.created + b.created, updated: a.updated + b.updated,
  skipped: a.skipped + b.skipped, errors: [...a.errors, ...b.errors],
});

/** Reference holidays, then the school calendar; each in its own try/catch so one failing keeps the other's counts. */
export async function runImport(store: Store, db: Db, holidays: unknown, calendar: CalendarData): Promise<ImportResult> {
  let res: ImportResult = { read: 0, created: 0, updated: 0, skipped: 0, errors: [] };
  try {
    const file = holidayFile.parse(holidays);
    const problems = validateHolidayFile(file);
    res = problems.length ? { ...res, errors: problems } : await importHolidays(store, db, file);
  } catch (e) {
    res = { ...res, errors: [e instanceof Error ? e.message : "import failed"] };
  }
  try {
    res = sum(res, await importSchoolCalendar(store, db, fixtureSource(`school-${calendar.schoolYear}`, calendar.rows)));
  } catch (e) {
    res = { ...res, errors: [...res.errors, e instanceof Error ? e.message : "school calendar import failed"] };
  }
  return res;
}

/** Yearly import job: reference holidays, then the school year calendar (study days, data/holidays/school-calendar.json). One Run report, counts summed. */
export const feature: Feature = {
  jobs: [{
    name: "holiday-import",
    async run({ db, clock }) {
      // The cron fires every 15 min for all jobs; the reference data changes a few times a year, so run at most once a day.
      const dayStart = new Date(clock.now().getTime() - 24 * 3600 * 1000).toISOString();
      const recent = await db.prepare("SELECT id FROM run_reports WHERE automation = 'holiday-import' AND started_at > ? LIMIT 1").bind(dayStart).first();
      if (recent) return;
      const store = createStore(db, clock);
      const report = await store.createRunReport({ automation: "holiday-import" });
      const { errors, ...counts } = await runImport(store, db, data, schoolCalendar);
      await store.updateRunReport(report.id, {
        finishedAt: clock.now().toISOString(), status: errors.length ? "error" : "ok", counts, errors,
      });
    },
  }],
};
