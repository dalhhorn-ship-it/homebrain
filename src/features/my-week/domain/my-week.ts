// "Mijn week" read model (HC-37, ADR 0016): one kid's Monday-to-Sunday week as the wall, the A4 print and the Saturday mail show it.
// Pure: rows in, a model out. Titles only: no notes, owners, source links, mail text or other kids' items. Card ids are the only ids
// exposed (the wall needs one to tick).
import { channelAllows, DEFAULTS, type Row } from "../../../core/channels";
import type { CardRow, DateRow } from "../../../core/model";
import { addDays, localParts } from "../../../platform/clock";
import type { ScheduleEntry } from "../../schedule/domain/schedule";
import { holidaySpans, studyDays, weekGrid } from "../../schedule/domain/week";

export type Tag = "School" | "BSO" | "Sport" | "Toets" | "Event" | "Verjaardag" | "Deadline" | "Overig";
const KIND_TAG = { test: "Toets", event: "Event", birthday: "Verjaardag", deadline: "Deadline", other: "Overig" } as const;
/** The Wandscherm defaults (HC-38): what the wall showed before there were settings. */
export const WALL_DEFAULT_ALLOW = (row: Row): boolean => channelAllows(DEFAULTS, "wandscherm", row);
export interface Block { start: string | null; end: string | null; title: string; tag: Tag }
export interface DayView { date: string; note: string | null; blocks: Block[] }
export interface TaskView { id: string; title: string; due: string; done: boolean; late: boolean }
export interface KidRef { id: string; name: string }
export interface MyWeek {
  kid: KidRef; kids: KidRef[];
  week: { monday: string; sunday: string; isoWeek: number; label: string };
  today: string; prev: string | null; next: string | null;
  days: DayView[]; tasks: TaskView[]; more: number; progress: { done: number; total: number };
}

export const TASK_MAX = 7;
export const TASK_TYPES = ["taak", "oefenen", "meenemen"] as const;
const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

export interface MyWeekInput {
  monday: string; today: string; kid: KidRef; kids: KidRef[];
  dates: DateRow[]; cards: CardRow[]; entries: ScheduleEntry[];
  /** First and last Monday the caller allows; prev/next are null beyond them. */
  bounds?: { min: string; max: string };
  /** HC-38 kind gate per row (default: the Wandscherm defaults). Only a gate: status, visibility, kid and attend rules stay here. */
  allow?: (row: Row) => boolean;
}

const dateOf = (d: DateRow) => (d.all_day ? d.start.slice(0, 10) : localParts(new Date(d.start)).date);
const endDayOf = (d: DateRow) => (d.end ? (d.all_day ? d.end.slice(0, 10) : localParts(new Date(d.end)).date) : dateOf(d));
const timeOf = (iso: string) => localParts(new Date(iso)).time;

/** ISO 8601 week number of a civil date. */
export function isoWeekOf(day: string): number {
  const t = new Date(`${day}T00:00:00Z`);
  const wd = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - wd); // the Thursday of this week decides the year
  const jan1 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - jan1) / 86_400_000 + 1) / 7);
}

/** "7 t/m 13 december", or "30 november t/m 6 december" across a month change. */
export function weekLabel(monday: string): string {
  const sunday = addDays(monday, 6);
  const [, m1, d1] = monday.split("-").map(Number);
  const [, m2, d2] = sunday.split("-").map(Number);
  return m1 === m2 ? `${d1} t/m ${d2} ${MONTHS[m2! - 1]}` : `${d1} ${MONTHS[m1! - 1]} t/m ${d2} ${MONTHS[m2! - 1]}`;
}

const tagOf = (title: string, dayPart: unknown): Tag =>
  /^school/i.test(title.trim()) ? "School" : dayPart || /^bso/i.test(title.trim()) ? "BSO" : "Sport";

/** HC-51: timed blocks by start; then untimed ones by day part (ochtend, middag, avond, none such as all-day), then by title. One rule for the wall, print and mail. */
const PART_RANK: Record<string, number> = { ochtend: 0, middag: 1, avond: 2 };
type Keyed = { b: Block; part: number };
const partOf = (dayPart: unknown): number => PART_RANK[String(dayPart)] ?? 3;
const byStart = (x: Keyed, y: Keyed) => {
  const a = x.b, b = y.b;
  if (a.start && b.start) return a.start.localeCompare(b.start) || a.title.localeCompare(b.title);
  if (a.start || b.start) return a.start ? -1 : 1;
  return x.part - y.part || a.title.localeCompare(b.title);
};

export function buildMyWeek(input: MyWeekInput): MyWeek {
  const { monday, today, kid, dates, cards } = input;
  const allow = input.allow ?? WALL_DEFAULT_ALLOW;
  const sunday = addDays(monday, 6);
  const grid = weekGrid(input.entries, holidaySpans(dates), monday, [kid], studyDays(dates))[0]!;
  // holidaySpans/studyDays above are not gated: hiding the Vakanties note never brings School back.
  const breaks = dates.filter((d) => (d.kind === "holiday" || d.kind === "study_day") && allow(d.kind) && d.status === "confirmed" && d.visibility !== "work");
  const days: DayView[] = grid.days.map((cell) => {
    const keyed: Keyed[] = (allow("schedule") ? cell.items : []).map((o) => ({ b: { start: o.start, end: o.end, title: o.title, tag: tagOf(o.title, o.dayPart) }, part: partOf(o.dayPart) }));
    for (const d of dates) {
      if (d.status !== "confirmed" || d.visibility === "work" || dateOf(d) !== cell.date) continue;
      const own = d.kid_id === kid.id;
      const tag = (KIND_TAG as Record<string, Tag>)[d.kind];
      if (!tag || !allow(d.kind)) continue;
      // tests of every layer (family, cockpit) show: the kid's own and the kid-less ones; events only when family and attended;
      // birthdays, deadlines and "overig" (off by default) need the family layer too (a parent-only item never reaches the wall), for the own kid and kid-less items
      const mine = own || d.kid_id === null;
      if (d.kind === "event" ? !(d.visibility === "family" && d.attend && mine) : d.kind === "test" ? !mine : !(d.visibility === "family" && mine)) continue;
      const end = d.end && !d.all_day && endDayOf(d) === cell.date ? timeOf(d.end) : null;
      keyed.push({ b: { start: d.all_day ? null : timeOf(d.start), end, title: d.title, tag }, part: 3 });
    }
    const blocks = keyed.sort(byStart).map((k) => k.b);
    const note = breaks.find((d) => dateOf(d) <= cell.date && endDayOf(d) >= cell.date)?.title ?? null;
    return { date: cell.date, note, blocks };
  });

  const pool = cards
    .filter((c) => c.kid_id === kid.id && (TASK_TYPES as readonly string[]).includes(c.type) && allow(c.type as Row) && c.due
      && ((c.due >= monday && c.due <= sunday) || (c.status === "open" && c.due < monday && c.due < today)))
    .map((c): TaskView => ({ id: c.id, title: c.title, due: c.due!, done: c.status === "done", late: c.status === "open" && c.due! < today }))
    .sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)); // not by done: ticking never moves or drops a tile
  const tasks = pool.slice(0, TASK_MAX);
  const inRange = (m: string) => (!input.bounds || (m >= input.bounds.min && m <= input.bounds.max) ? m : null);
  return {
    kid: { id: kid.id, name: kid.name }, kids: input.kids.map((k) => ({ id: k.id, name: k.name })),
    week: { monday, sunday, isoWeek: isoWeekOf(monday), label: weekLabel(monday) },
    today, prev: inRange(addDays(monday, -7)), next: inRange(addDays(monday, 7)),
    days, tasks, more: pool.length - tasks.length, progress: { done: tasks.filter((t) => t.done).length, total: tasks.length },
  };
}
