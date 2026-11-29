// Deterministic resolution of the model's structured `when` against the mail's sent date (Europe/Amsterdam).
import { z } from "zod";
import { isRealCivil } from "../../../core/model";
import { addDays, localParts } from "../../../platform/clock";

export const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;

export const whenSchema = z.object({
  day: z.number().int().min(1).max(31).optional(),
  month: z.number().int().min(1).max(12).optional(),
  year: z.number().int().min(2000).max(2100).optional(),
  weekday: z.enum(WEEKDAYS).optional(),
  relative: z.enum(["tomorrow", "this_week", "next_week"]).optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  endDay: z.number().int().min(1).max(31).optional(),
}).strict();
export type When = z.infer<typeof whenSchema>;

export type Resolved =
  | { status: "ok" | "ambiguous"; date: string; endDate: string | null; time: string | null }
  | { status: "unresolved" };

const pad = (n: number) => String(n).padStart(2, "0");
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
const isoWeekday = (civil: string) => ((new Date(`${civil}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // Mon=1

/** Local Amsterdam wall-clock to a UTC ISO instant (handles DST by iterating). */
export function amsterdamToUtc(date: string, time: string): string {
  const target = Date.parse(`${date}T${time}:00Z`);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const lp = localParts(new Date(guess));
    guess -= Date.parse(`${lp.date}T${lp.time}:00Z`) - target;
  }
  return new Date(guess).toISOString();
}

function monthDay(year: number, month: number, day: number): string | null {
  const s = `${year}-${pad(month)}-${pad(day)}`;
  return isRealCivil(s) ? s : null;
}

function withEnd(date: string, endDay: number | undefined): string | null {
  if (endDay == null) return null;
  const [y, m] = date.split("-").map(Number) as [number, number];
  const same = monthDay(y, m, endDay);
  const end = same && same >= date ? same : monthDay(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, endDay);
  return end && end >= date ? end : null;
}

export function resolveWhen(w: When, sentAt: string): Resolved {
  const sent = localParts(new Date(sentAt)).date;
  const [sy, sm] = sent.split("-").map(Number) as [number, number];
  const done = (date: string | null, status: "ok" | "ambiguous" = "ok"): Resolved => {
    if (!date) return { status: "unresolved" };
    const endDate = withEnd(date, w.endDay);
    return { status, date, endDate, time: w.time && !endDate ? w.time : null };
  };

  if (w.day != null && w.month != null) {
    if (w.year != null) return done(monthDay(w.year, w.month, w.day));
    const c = monthDay(sy, w.month, w.day);
    if (!c) return done(monthDay(sy + 1, w.month, w.day)); // 29 Feb in a non-leap year
    const d = diffDays(c, sent);
    if (d >= -14 && d <= 300) return done(c);
    if (d < -14) return d >= -60 ? done(c, "ambiguous") : done(monthDay(sy + 1, w.month, w.day) ?? c);
    return diffDays(monthDay(sy - 1, w.month, w.day) ?? c, sent) >= -60 ? done(c, "ambiguous") : done(c);
  }
  if (w.relative === "tomorrow") return done(addDays(sent, 1));
  if (w.weekday) {
    const wd = WEEKDAYS.indexOf(w.weekday) + 1;
    const monday = addDays(sent, 1 - isoWeekday(sent));
    if (w.relative === "this_week") return done(addDays(monday, wd - 1));
    if (w.relative === "next_week") return done(addDays(monday, 7 + wd - 1));
    const delta = ((wd - isoWeekday(sent) + 6) % 7) + 1; // first such weekday strictly after the sent date
    return done(addDays(sent, delta));
  }
  if (w.relative === "this_week" || w.relative === "next_week") {
    const monday = addDays(addDays(sent, 1 - isoWeekday(sent)), w.relative === "next_week" ? 7 : 0);
    return { status: "ok", date: monday, endDate: addDays(monday, 6), time: null };
  }
  if (w.day != null) {
    const c = monthDay(sy, sm, w.day);
    if (c && c >= sent) return done(c);
    return done(monthDay(sm === 12 ? sy + 1 : sy, sm === 12 ? 1 : sm + 1, w.day));
  }
  return { status: "unresolved" };
}
