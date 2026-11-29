import data from "../../../data/holidays/holidays.json";
import { createStore } from "../../core";
import type { Feature } from "../../platform/feature";
import { holidayFile, importHolidays, validateHolidayFile, type ImportResult } from "./domain/import";

/** Yearly import job. The school year calendar joins once Dan supplies the real file (importSchoolCalendar). */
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
