// Wall selection (pure): next key dates for the wall screen. Family-visible, confirmed, today or later; nothing else.
import type { CardRow, DateKind, DateRow, Kid } from "../../../core/model";
import { addDays, localParts } from "../../../platform/clock";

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

export interface WallTest { title: string; start: string; allDay: boolean }
export interface WallPractise { title: string; due: string }
export const WALL_EXTRA_MAX = 8;

/** Monday and Sunday of the week that holds the civil day `today`. */
export function weekOf(today: string): { monday: string; sunday: string } {
  const monday = addDays(today, 1 - localParts(new Date(`${today}T12:00:00Z`)).weekday);
  return { monday, sunday: addDays(monday, 6) };
}

/**
 * What the "Alleen Loui" wall shows on top of the next dates (HC-32 criterion 38): all his upcoming tests and the practise
 * moments due this week (Monday to Sunday) that are not done yet and belong to such a test. Only his own confirmed tests, whatever their
 * visibility except "work" (HC-33 A1, locked test A1.5: a work-visibility date never shows); card titles only (no notes, owners or mail). Tests already in `shown` are not repeated.
 */
export function selectLouiExtras(dates: DateRow[], cards: CardRow[], kids: Kid[], today: string, shown: WallDate[] = []): { tests: WallTest[]; practise: WallPractise[] } {
  const loui = kids.find((k) => k.name.toLowerCase() === "loui");
  if (!loui) return { tests: [], practise: [] };
  const seen = new Set(shown.map((d) => `${d.title}|${d.start}`));
  const { monday, sunday } = weekOf(today);
  const tests = dates
    .filter((d) => d.kind === "test" && d.kid_id === loui.id && d.status === "confirmed" && d.visibility !== "work" && (d.end ?? d.start).slice(0, 10) >= today && !seen.has(`${d.title}|${d.start}`))
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))
    .slice(0, WALL_EXTRA_MAX)
    .map((d) => ({ title: d.title, start: d.start, allDay: d.all_day }));
  // A practise card has no visibility of its own: it only shows when the test it belongs to is Loui's and confirmed
  // (not work-visibility). A card without a (known) test is left out.
  const open = new Set(dates.filter((d) => d.kind === "test" && d.kid_id === loui.id && d.status === "confirmed" && d.visibility !== "work").map((d) => d.id));
  const practise = cards
    .filter((c) => c.type === "oefenen" && c.kid_id === loui.id && !!c.test_date_id && open.has(c.test_date_id) && c.status !== "done" && !!c.due && c.due >= monday && c.due <= sunday)
    .sort((a, b) => a.due!.localeCompare(b.due!) || a.title.localeCompare(b.title))
    .slice(0, WALL_EXTRA_MAX)
    .map((c) => ({ title: c.title, due: c.due! }));
  return { tests, practise };
}
