// Schema (HC-28): fixed weekly appointments per kid. Pure: entries + a date window + holiday spans in, occurrences out.
import { z } from "zod";

export const DAY_PARTS = ["ochtend", "middag", "hele dag"] as const;
export type DayPart = (typeof DAY_PARTS)[number];

const real = (iso: string): boolean => { const t = Date.parse(`${iso}T00:00:00Z`); return !Number.isNaN(t) && new Date(t).toISOString().startsWith(iso); };
const civil = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(real, "invalid date");
const mmdd = z.string().regex(/^\d{2}-\d{2}$/).refine((s) => real(`2024-${s}`), "invalid date");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** An exception period (no occurrences inside, ends inclusive): "MM-DD" pair repeats every year, "YYYY-MM-DD" pair is one period. */
export const exceptionSchema = z.union([
  z.object({ from: mmdd, until: mmdd }).strict(),
  z.object({ from: civil, until: civil }).strict().refine((p) => p.until >= p.from, "until before from"),
]);
export type ExceptionPeriod = z.infer<typeof exceptionSchema>;

export const entryInput = z.object({
  kid_id: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  place: z.string().trim().max(120).nullish(),
  weekday: z.number().int().min(1).max(7),
  start_time: hhmm.nullish(),
  end_time: hhmm.nullish(),
  day_part: z.enum(DAY_PARTS).nullish(),
  valid_from: civil,
  valid_until: civil.nullish(),
  skip_school_holidays: z.boolean().default(false),
  exceptions: z.array(exceptionSchema).max(20).default([]),
}).strict().superRefine((v, ctx) => {
  const timed = v.start_time != null || v.end_time != null;
  if (v.day_part != null && timed) ctx.addIssue({ code: "custom", message: "time and day part are exclusive" });
  else if (v.day_part == null && (v.start_time == null || v.end_time == null)) ctx.addIssue({ code: "custom", message: "give start and end time, or a day part" });
  else if (v.start_time != null && v.end_time != null && v.end_time <= v.start_time) ctx.addIssue({ code: "custom", message: "end before start" });
  if (v.valid_until != null && v.valid_until < v.valid_from) ctx.addIssue({ code: "custom", message: "valid_until before valid_from" });
});
export type EntryInput = z.infer<typeof entryInput>;

export interface ScheduleEntry {
  id: string; kid_id: string; title: string; place: string | null; weekday: number;
  start_time: string | null; end_time: string | null; day_part: DayPart | null;
  valid_from: string; valid_until: string | null; skip_school_holidays: boolean; exceptions: ExceptionPeriod[];
}
export interface Occurrence {
  entryId: string; kidId: string; title: string; place: string | null; date: string;
  start: string | null; end: string | null; dayPart: DayPart | null;
}
/** Inclusive civil-date span (e.g. a school holiday Date). Only used by entries with skip_school_holidays. */
export interface HolidaySpan { from: string; until: string }

/** ISO weekday of a civil date, 1 = Monday .. 7 = Sunday. */
export function weekdayOf(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
export function inException(p: ExceptionPeriod, date: string): boolean {
  if (p.from.length === 10) return date >= p.from && date <= p.until;
  const md = date.slice(5);
  return p.from <= p.until ? md >= p.from && md <= p.until : md >= p.from || md <= p.until;
}

/** Occurrences of `entries` on every day in [from, to] (inclusive, civil dates), ordered by date, then timed (by start) before day-part
 *  (ochtend, middag, hele dag), then title. Holiday spans only hide entries with skip_school_holidays. */
export function occurrences(entries: ScheduleEntry[], from: string, to: string, holidays: HolidaySpan[] = []): Occurrence[] {
  const out: Occurrence[] = [];
  for (const e of entries) {
    const lo = e.valid_from > from ? e.valid_from : from;
    let d = addDays(lo, (e.weekday - weekdayOf(lo) + 7) % 7);
    for (; d <= to && (e.valid_until === null || d <= e.valid_until); d = addDays(d, 7)) {
      if (e.exceptions.some((p) => inException(p, d))) continue;
      if (e.skip_school_holidays && holidays.some((h) => d >= h.from && d <= h.until)) continue;
      out.push({ entryId: e.id, kidId: e.kid_id, title: e.title, place: e.place, date: d, start: e.start_time, end: e.end_time, dayPart: e.day_part });
    }
  }
  const rank = (o: Occurrence) => (o.start ? `0${o.start}` : `1${DAY_PARTS.indexOf(o.dayPart!)}`);
  return out.sort((a, b) => a.date.localeCompare(b.date) || rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title));
}

/** School hours are seeded as Schema entries titled "School" (migration 0023, ADR 0015). */
export const isSchoolTitle = (title: string): boolean => title.trim().toLowerCase() === "school";

/** "doorlopend" or "t/m <date>" for the Schema list. */
export const validityLabel = (e: Pick<ScheduleEntry, "valid_until">): string => (e.valid_until ? `t/m ${e.valid_until}` : "doorlopend");
export const whenLabel = (e: Pick<ScheduleEntry, "start_time" | "end_time" | "day_part">): string =>
  e.day_part ? (e.day_part === "middag" ? "middag (na school)" : e.day_part) : `${e.start_time}-${e.end_time}`;
