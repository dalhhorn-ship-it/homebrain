// View models for the app shell (pure, no I/O). The server builds these from store rows; the UI filters them.
import { firstSafeUrl } from "../../../core/safe-url";
import { addDays, localParts } from "../../../platform/clock";
import { mailLinkOf, type MailLink, type MailSources } from "../../../core/mail-link";
import { isSchoolTitle, occurrences, whenLabel, type ScheduleEntry } from "../../schedule/domain/schedule";
import type { CardRow, DateKind, DateRow, Kid, Owner, SummaryRow, Visibility } from "../../../core/model";

export type Me = "Dan" | "Partner";
export const COLUMNS = ["inbox", "todo", "doing", "done"] as const;
export type Column = (typeof COLUMNS)[number];
export const COLUMN_LABELS: Record<Column, string> = { inbox: "Nieuw", todo: "Te doen", doing: "Bezig", done: "Klaar" };

export interface DateView {
  id: string; title: string; day: string; endDay: string | null; time: string | null; allDay: boolean;
  /** ISO start as stored (civil date for all-day). */ start?: string;
  kind: DateKind; kidId: string | null; layer: Visibility; status: DateRow["status"]; attend: boolean;
  /** HC-53: ISO instant the BSO/school approved this Date, or null. */
  approvedAt: string | null;
  mail: MailLink | null;
  /** First safe http/https link in the Date's notes (HC-35), shown as "Bron"; absent when there is none. */
  source?: string;
}
export interface CardView {
  id: string; title: string; notes: string; due: string | null; owner: Owner; column: Column; done: boolean;
  type: CardRow["type"]; kidId: string | null; testDateId: string | null;
  /** Civil Amsterdam day of the linked test (null: no test, or it is rejected or gone). */
  testDay: string | null;
  position: number; source: CardSource | null; mail: MailLink | null;
}
/** Where a card came from: a short label only, never a mail body. */
export interface CardSource { kind: string; label: string }
const SOURCE_LABELS: Record<string, string> = { mail: "Schoolmail", plan: "Plan", import: "Import" };
/** `sender`: address of the mail the summary came from (null for older rows). `subject`: reserved, the mail subject is not stored yet. */
export interface SummaryView { id: string; text: string; kidId: string | null; groupName: string | null; createdAt: string; sender?: string | null; subject?: string | null }

/** Civil Amsterdam day of a Date row (all-day rows already are civil). */
export function dayOf(iso: string, allDay: boolean): string {
  return allDay ? iso.slice(0, 10) : localParts(new Date(iso)).date;
}

export function toDateView(r: DateRow, mail?: MailSources): DateView {
  const p = r.all_day ? null : localParts(new Date(r.start));
  const source = firstSafeUrl(r.notes ?? "");
  return {
    ...(source ? { source } : {}),
    id: r.id, title: r.title, start: r.start, day: dayOf(r.start, r.all_day), endDay: r.end ? dayOf(r.end, r.all_day) : null,
    time: p ? p.time : null, allDay: r.all_day, kind: r.kind, kidId: r.kid_id, layer: r.visibility, status: r.status, attend: r.attend, approvedAt: r.approved_at ?? null,
    mail: mailLinkOf(mail instanceof Map ? mail.get(`date:${r.id}`) : null) // instanceof: callers may pass toDateView straight to Array.map,
  };
}

/**
 * HC-61 (PRD mobile-cockpit-dws c24): which agenda rows a parent may delete (swipe, sheet, Delete key; the server checks the same rule).
 * Not deletable: Schema rows (computed from a recurring entry; edit in Schema), holidays and study days (the school import), multi-day
 * items, and proposals (reject them in Controleren). Everything else is, mail-sourced and DWS Dates included.
 */
export const dateDeletable = (d: Pick<DateView, "id" | "kind" | "day" | "endDay" | "status">): boolean =>
  !d.id.startsWith("schedule:") && d.kind !== "holiday" && d.kind !== "study_day" && !(d.endDay && d.endDay > d.day) && d.status !== "proposed";

/** Done cards sit in Klaar; open cards keep their column, an unknown column falls back to To do. */
export function columnOf(c: Pick<CardRow, "column" | "status">): Column {
  if (c.status === "done") return "done";
  return (COLUMNS as readonly string[]).includes(c.column) && c.column !== "done" ? (c.column as Column) : "todo";
}

/** Test date id -> civil day, rejected dates left out (a rejected test is not advertised on a card). */
export const testDays = (dates: DateRow[]): Map<string, string> =>
  new Map(dates.filter((d) => d.status !== "rejected").map((d) => [d.id, dayOf(d.start, d.all_day)]));

export function toCardView(r: CardRow, source: { kind: string } | null = null, mail?: MailSources, days?: Map<string, string>): CardView {
  return {
    id: r.id, title: r.title, notes: r.notes, due: r.due, owner: r.owner, column: columnOf(r), done: r.status === "done",
    type: r.type, kidId: r.kid_id, testDateId: r.test_date_id, testDay: (r.test_date_id && days?.get(r.test_date_id)) || null,
    position: r.position, source: source ? { kind: source.kind, label: SOURCE_LABELS[source.kind] ?? source.kind } : null,
    mail: mailLinkOf(mail?.get(`card:${r.id}`)),
  };
}

export const toSummaryView = (r: SummaryRow & { sender?: string | null }): SummaryView => ({ id: r.id, text: r.text, kidId: r.kid_id, groupName: r.group_name, createdAt: r.created_at, sender: r.sender ?? null });

/** Monday of the week of `day` through the Sunday of the following week (this week + next). */
export function twoWeekRange(day: string): { from: string; to: string } {
  const weekday = localParts(new Date(`${day}T12:00:00Z`)).weekday; // noon UTC is the same civil day in Amsterdam
  const from = addDays(day, 1 - weekday);
  return { from, to: addDays(from, 13) };
}

const byWhen = (a: DateView, b: DateView) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title);
const visible = (d: DateView) => d.status !== "rejected";

/** ASSUMPTION pending the user's answer (ADR 0015): the seeded School entries (10 a week) stay out of Overzicht and Kalender; they show in Schema.
 *  Flip this one constant to `false` to list School in the agenda too. */
export const HIDE_SCHOOL_IN_AGENDA = true;

/** Schema occurrences in [from, to] as agenda rows (id "schedule:<entry>:<day>", family layer, confirmed); day-part entries carry no time. */
export function scheduleViews(entries: ScheduleEntry[], from: string, to: string, dates: DateRow[]): DateView[] {
  const spans = dates.filter((r) => r.kind === "holiday" && r.status !== "rejected").map((r) => ({ from: dayOf(r.start, r.all_day), until: r.end ? dayOf(r.end, r.all_day) : dayOf(r.start, r.all_day) }));
  const byId = new Map(entries.map((e) => [e.id, e]));
  return occurrences(entries, from, to, spans).filter((o) => !(HIDE_SCHOOL_IN_AGENDA && isSchoolTitle(o.title))).map((o) => ({
    id: `schedule:${o.entryId}:${o.date}`, title: o.dayPart ? `${o.title} - ${whenLabel(byId.get(o.entryId)!)}` : o.title, day: o.date, endDay: null,
    time: o.start, allDay: o.start === null, kind: "event" as const, kidId: o.kidId, layer: "family" as const, status: "confirmed" as const, attend: false, approvedAt: null, mail: null,
  }));
}

export interface Overview {
  me: Me; today: string; range: { from: string; to: string };
  dates: DateView[]; myCards: CardView[]; unassigned: CardView[]; news: SummaryView[]; reviewCount: number;
  /** Dates with an open review item: only their "Voorstel" chip leads somewhere (absent = unknown, treated as all). */
  reviewDateIds?: string[];
}

export const NEWS_DAYS = 14;

export function buildOverview(a: { me: Me; today: string; dates: DateRow[]; cards: CardRow[]; summaries: (SummaryRow & { sender?: string | null })[]; reviewOpen: number; reviewDates?: string[]; mail?: MailSources; entries?: ScheduleEntry[] }): Overview {
  const range = twoWeekRange(a.today);
  const days = testDays(a.dates);
  const open = a.cards.map((r) => toCardView(r, null, a.mail, days)).filter((c) => !c.done);
  const since = addDays(a.today, -NEWS_DAYS);
  return {
    me: a.me, today: a.today, range,
    dates: [...a.dates.map((r) => toDateView(r, a.mail)).filter(visible), ...scheduleViews(a.entries ?? [], range.from, range.to, a.dates)]
      .filter((d) => (d.endDay ?? d.day) >= range.from && d.day <= range.to).sort(byWhen),
    myCards: open.filter((c) => c.owner === a.me),
    unassigned: open.filter((c) => c.owner === "Unassigned"),
    news: a.summaries.filter((s) => dayOf(s.created_at, false) >= since).sort((x, y) => y.created_at.localeCompare(x.created_at)).map(toSummaryView),
    reviewCount: a.reviewOpen,
    ...(a.reviewDates ? { reviewDateIds: a.reviewDates } : {}),
  };
}

/** Calendar rows; Schema occurrences cover [today - 62 days, today + 400 days]. */
export const buildCalendar = (dates: DateRow[], mail?: MailSources, entries: ScheduleEntry[] = [], today?: string): DateView[] =>
  [...dates.map((r) => toDateView(r, mail)).filter(visible), ...(today ? scheduleViews(entries, addDays(today, -62), addDays(today, 400), dates) : [])].sort(byWhen);

export interface TestView { test: DateView; moments: CardView[]; doneCount: number }

export function buildTests(dates: DateRow[], cards: CardRow[], today: string, mail?: MailSources): TestView[] {
  const days = testDays(dates);
  const moments = cards.map((r) => toCardView(r, null, mail, days)).filter((c) => c.testDateId);
  return dates.map((r) => toDateView(r, mail)).filter((d) => d.kind === "test" && visible(d))
    .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title))
    .map((test) => {
      const m = moments.filter((c) => c.testDateId === test.id).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? "") || a.title.localeCompare(b.title));
      return { test, moments: m, doneCount: m.filter((c) => c.done).length };
    })
    // keep past tests that still have open practise moments, drop finished history
    .filter((t) => t.test.day >= today || t.moments.some((c) => !c.done));
}

/** Cards ordered by column (board order), then manual position. */
export const buildTasks = (cards: CardRow[], sources: Map<string, { kind: string }> = new Map(), mail?: MailSources, dates: DateRow[] = []): CardView[] => {
  const days = testDays(dates);
  return cards.map((c) => toCardView(c, sources.get(c.id) ?? null, mail, days))
    .sort((a, b) => COLUMNS.indexOf(a.column) - COLUMNS.indexOf(b.column) || a.position - b.position || a.id.localeCompare(b.id));
};

// ---- UI filters (shared with the browser bundle) ----
export type OwnerFilter = "all" | "mine" | "partner" | "unassigned";

export function filterCards(cards: CardView[], f: { owner: OwnerFilter; kidId: string | null }, me: Me): CardView[] {
  return cards.filter((c) => {
    if (f.kidId && c.kidId !== f.kidId) return false;
    switch (f.owner) {
      case "mine": return c.owner === me;
      case "partner": return c.owner !== me && c.owner !== "Unassigned";
      case "unassigned": return c.owner === "Unassigned";
      default: return true;
    }
  });
}

export function groupByColumn(cards: CardView[]): Record<Column, CardView[]> {
  const g: Record<Column, CardView[]> = { inbox: [], todo: [], doing: [], done: [] };
  for (const c of cards) g[c.column].push(c);
  for (const k of COLUMNS) g[k].sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.title.localeCompare(b.title));
  return g;
}

export function filterDates(dates: DateView[], f: { kidId: string | null; layers: Visibility[] }): DateView[] {
  return dates.filter((d) => (!f.kidId || d.kidId === f.kidId || (d.kidId === null && (d.kind === "holiday" || d.kind === "study_day"))) && f.layers.includes(d.layer));
}

const weekdayOf = (day: string) => localParts(new Date(`${day}T12:00:00Z`)).weekday;

/** Monday-first grid of civil days for a month (always whole weeks). */
export function monthGrid(year: number, month: number): string[] {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const start = addDays(first, 1 - weekdayOf(first));
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const last = addDays(next, -1);
  const end = addDays(last, 7 - weekdayOf(last));
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export const weekDays = (day: string): string[] => {
  const from = addDays(day, 1 - weekdayOf(day));
  return Array.from({ length: 7 }, (_, i) => addDays(from, i));
};

export const datesOnDay = (dates: DateView[], day: string): DateView[] => dates.filter((d) => d.day <= day && (d.endDay ?? d.day) >= day);

export const LAYERS: Visibility[] = ["cockpit", "family", "work"];
export type Layout = "phone" | "tablet" | "laptop";
export const layoutFor = (width: number): Layout => (width < 744 ? "phone" : width < 1180 ? "tablet" : "laptop");

export function kidName(kids: Kid[], id: string | null): string | null {
  return id ? kids.find((k) => k.id === id)?.name ?? null : null;
}

/** The status that goes with a kanban column. */
export const statusFor = (column: Column): "open" | "done" => (column === "done" ? "done" : "open");
