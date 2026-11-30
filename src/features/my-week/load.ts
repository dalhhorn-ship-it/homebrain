// DB reads for the "Mijn week" model (HC-37, ADR 0016), shared by the wall, the print page and the Saturday mail.
import type { CardRow, DateRow } from "../../core/model";
import { createStore } from "../../core/store";
import { addDays, todayLocal, type Clock } from "../../platform/clock";
import type { Db } from "../../platform/db";
import type { ScheduleEntry } from "../schedule/domain/schedule";
import { mondayOfWeek } from "../schedule/domain/week";
import { listEntries } from "../schedule/server";
import { buildMyWeek, type KidRef, type MyWeek } from "./domain/my-week";

export const WEEKS_BACK = 4;
export const WEEKS_AHEAD = 8;

export interface MyWeekData { today: string; kids: KidRef[]; dates: DateRow[]; cards: CardRow[]; entries: ScheduleEntry[] }

export const isCivilDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** The Mondays a wall viewer may reach: current week -4 to +8. */
export function weekBounds(today: string): { min: string; max: string } {
  const cur = mondayOfWeek(today);
  return { min: addDays(cur, -7 * WEEKS_BACK), max: addDays(cur, 7 * WEEKS_AHEAD) };
}

export async function loadMyWeekData(db: Db, clock: Clock): Promise<MyWeekData> {
  const s = createStore(db, clock);
  const [dates, cards, kids, entries] = await Promise.all([s.listDates(), s.listCards(), s.kids(), listEntries(db)]);
  const refs = kids.map((k) => ({ id: k.id, name: k.name })).sort((a, b) => a.name.localeCompare(b.name));
  return { today: todayLocal(clock), kids: refs, dates, cards, entries };
}

/** The week of `kidId` (unknown or missing = first kid by name) starting at the Monday of `day`; null when there are no kids. */
export function weekFor(data: MyWeekData, kidId: string | undefined, day: string, bounded = true): MyWeek | null {
  const kid = data.kids.find((k) => k.id === kidId) ?? data.kids[0];
  if (!kid) return null;
  return buildMyWeek({ ...data, kid, monday: mondayOfWeek(day), bounds: bounded ? weekBounds(data.today) : undefined });
}
