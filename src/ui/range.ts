// Date-range state of the top-bar switcher (HC-24): Overzicht shows 14 days, Kalender its month or week.
import { twoWeekRange, weekDays } from "../features/views/domain/views";
import { addDays } from "../platform/clock";
import { formatDay, formatMonth } from "./format";

export type CalMode = "maand" | "week";

/** Overzicht range for `offset` steps of 14 days from the current two-week window. */
export function overviewRange(today: string, offset: number): { from: string; to: string } {
  const base = twoWeekRange(today);
  return { from: addDays(base.from, 14 * offset), to: addDays(base.to, 14 * offset) };
}

/** Anchor after stepping `n` units (existing Kalender behaviour: week = 7 days, month = 30 days from the 15th). */
export function stepAnchor(anchor: string, mode: CalMode, n: number): string {
  if (mode === "week") return addDays(anchor, 7 * n);
  return addDays(`${anchor.slice(0, 7)}-15`, 30 * n);
}

export const rangeLabel = (from: string, to: string): string => `${formatDay(from)} - ${formatDay(to)}`;

export function calendarLabel(anchor: string, mode: CalMode): string {
  if (mode === "maand") return formatMonth(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)));
  const days = weekDays(anchor);
  return rangeLabel(days[0]!, days[6]!);
}
