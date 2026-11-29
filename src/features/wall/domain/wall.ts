// Wall selection (pure): next key dates for the wall screen. Family-visible, confirmed, today or later; nothing else.
import type { DateKind, DateRow, Kid } from "../../../core/model";

export type WallMode = "family" | "loui";
export interface WallDate { title: string; start: string; end: string | null; allDay: boolean; kind: DateKind; kid: string | null }

export const WALL_MAX = 5;

/** Next WALL_MAX key dates sorted by start. "loui" drops dates tied to any other child; family-wide dates stay. */
export function selectWallDates(dates: DateRow[], kids: Kid[], mode: WallMode, today: string, max = WALL_MAX): WallDate[] {
  const loui = kids.find((k) => k.name.toLowerCase() === "loui");
  const name = new Map(kids.map((k) => [k.id, k.name]));
  return dates
    .filter((d) => d.status === "confirmed" && d.visibility === "family" && (d.end ?? d.start).slice(0, 10) >= today)
    .filter((d) => mode === "family" || d.kid_id === null || d.kid_id === loui?.id)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))
    .slice(0, max)
    .map((d) => ({ title: d.title, start: d.start, end: d.end, allDay: d.all_day, kind: d.kind, kid: mode === "family" && d.kid_id ? name.get(d.kid_id) ?? null : null }));
}
