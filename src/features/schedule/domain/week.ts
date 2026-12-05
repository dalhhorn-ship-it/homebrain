// Schema week (HC-35 slice 1, ADR 0015): a Monday-to-Sunday grid per kid on top of occurrences(). Pure; the Schema tab and
// (later) the wallboard "my week" draft share it.
import { localParts } from "../../../platform/clock";
import { addDays, isSchoolTitle, occurrences, type HolidaySpan, type Occurrence, type ScheduleEntry } from "./schedule";

export const WEEKDAY_NAMES = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"] as const;

export interface WeekCell { date: string; weekday: string; items: Occurrence[] }
export interface KidWeek { kidId: string; name: string; days: WeekCell[] }

/** The seven days (Monday first) for every kid; a day without occurrences has an empty `items` (the UI says "Niets gepland"). */
export interface StudyDay { day: string; kidId: string | null }

/** `studyDays` (confirmed only, see studyDays()) hide that day's School entry for the kid they apply to (kidId null = every kid): one rule for the Schema tab and the wall. */
export function weekGrid(entries: ScheduleEntry[], holidays: HolidaySpan[], monday: string, kids: { id: string; name: string }[], studyDays: StudyDay[] = []): KidWeek[] {
  const sunday = addDays(monday, 6);
  return kids.map((k) => {
    const mine = occurrences(entries.filter((e) => e.kid_id === k.id), monday, sunday, holidays);
    return { kidId: k.id, name: k.name, days: WEEKDAY_NAMES.map((weekday, i) => { const date = addDays(monday, i); return { date, weekday, items: mine.filter((o) => o.date === date && !(isSchoolTitle(o.title) && studyDays.some((s) => s.day === date && (s.kidId === null || s.kidId === k.id)))) }; }) };
  });
}

interface HolidayDate { kind: string; status: string; start: string; end: string | null; all_day: boolean | number; visibility?: string }
const dayOf = (iso: string, allDay: boolean | number) => (allDay ? iso.slice(0, 10) : localParts(new Date(iso)).date);

/** School holidays (kind "holiday", not rejected) as inclusive civil-date spans. Study days are not holidays. */
export function holidaySpans(dates: HolidayDate[]): HolidaySpan[] {
  return dates.filter((d) => d.kind === "holiday" && d.status !== "rejected" && d.visibility !== "work")
    .map((d) => ({ from: dayOf(d.start, d.all_day), until: d.end ? dayOf(d.end, d.all_day) : dayOf(d.start, d.all_day) }));
}

/** Confirmed study days (kind "study_day", and "dws" = Day a Week School, HC-59; a range counts every day) as { day, kidId|null }. Unconfirmed ones change nothing. */
export function studyDays(dates: (HolidayDate & { kid_id?: string | null })[]): StudyDay[] {
  return dates.filter((d) => (d.kind === "study_day" || d.kind === "dws") && d.status === "confirmed" && d.visibility !== "work").flatMap((d) => {
    const from = dayOf(d.start, d.all_day), until = d.end ? dayOf(d.end, d.all_day) : from;
    const out: StudyDay[] = [];
    for (let day = from, n = 0; day <= until && n < 62; day = addDays(day, 1), n++) out.push({ day, kidId: d.kid_id ?? null });
    return out;
  });
}

/** HC-59: a confirmed Day a Week School (kind "dws") day for a kid, with its local times ("08:45", "14:45"; null when all-day). */
export interface DwsDay { day: string; kidId: string | null; from: string | null; until: string | null }
export function dwsDays(dates: (HolidayDate & { kid_id?: string | null })[]): DwsDay[] {
  return dates.filter((d) => d.kind === "dws" && d.status === "confirmed" && d.visibility !== "work")
    .map((d) => ({ day: dayOf(d.start, d.all_day), kidId: d.kid_id ?? null, from: d.all_day ? null : localParts(new Date(d.start)).time, until: d.all_day || !d.end ? null : localParts(new Date(d.end)).time }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** Monday (civil date) of the week that contains `day`. */
export function mondayOfWeek(day: string): string {
  const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, 1 - (wd === 0 ? 7 : wd));
}
