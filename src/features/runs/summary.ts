// Weekly run summary for the Sunday digest (HC-13): one line per automation.
import type { Store } from "../../core/store";
import type { Clock } from "../../platform/clock";
import { weeklyLines } from "./domain/runs";

export async function weeklyRunSummary(store: Store, clock: Clock, days = 7): Promise<string[]> {
  return weeklyLines(await store.listRunReports(), clock.now(), days);
}
