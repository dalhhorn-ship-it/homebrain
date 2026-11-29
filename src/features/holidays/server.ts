import data from "../../../data/holidays/holidays.json";
import schoolCalendar from "../../../data/holidays/school-calendar.json";
import { createStore } from "../../core";
import type { Feature } from "../../platform/feature";
import { fixtureSource, holidayFile, importHolidays, importSchoolCalendar, validateHolidayFile, type ImportResult } from "./domain/import";

/** Yearly import job: reference holidays, then the school year calendar (study days, data/holidays/school-calendar.json). One Run report, counts summed. */
export const feature: Feature = {
  jobs: [{
    name: "holiday-import",
    async run({ db, clock }) {
      const store = createStore(db, clock);
      const report = await store.createRunReport({ automation: "holiday-import" });
      let res: ImportResult;
      try {
        const file = holidayFile.parse(data);
        const problems = validateHolidayFile(file);
        res = problems.length ? { read: 0, created: 0, updated: 0, skipped: 0, errors: problems } : await importHolidays(store, db, file);
        const cal = await importSchoolCalendar(store, db, fixtureSource(`school-${schoolCalendar.schoolYear}`, schoolCalendar.rows));
        res = {
          read: res.read + cal.read, created: res.created + cal.created, updated: res.updated + cal.updated,
          skipped: res.skipped + cal.skipped, errors: [...res.errors, ...cal.errors],
        };
      } catch (e) {
        res = { read: 0, created: 0, updated: 0, skipped: 0, errors: [e instanceof Error ? e.message : "import failed"] };
      }
      const { errors, ...counts } = res;
      await store.updateRunReport(report.id, {
        finishedAt: clock.now().toISOString(), status: errors.length ? "error" : "ok", counts, errors,
      });
    },
  }],
};
