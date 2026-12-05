// Calendar target contract (ADR 0004). The registry collects `calendarTargets` from every feature: HC-11 supplies
// the Family master, HC-12 adds work targets by exporting more CalendarTarget objects. Targets only describe
// the wanted events; the publisher owns ids, idempotency, budgets and recipient guarding.
import { channelAllows, loadChannelSettings } from "../../../core/channels";
import { DATE_KINDS, type DateRow } from "../../../core/model";
import { startDateOf } from "../../../core/dedup";
import { addDays, localParts } from "../../../platform/clock";
import type { Db } from "../../../platform/db";
import { DEFAULT_OFFICE_HOURS, type Env } from "../../../env";
import { canReachWorkCalendar } from "../../../core/model";
import { firstSafeUrl } from "../../../core/safe-url";
import { DEFAULT_ENABLED } from "./settings";

export interface Parent { email: string; owner: "Dan" | "Partner" }
export interface DesiredEvent {
  calendar: string; title: string; description?: string; start: string; end: string; allDay: boolean;
  attendees: string[]; busy: boolean;
  /** Family target only (ADR 0015): the first safe http/https link of the Date's notes; set only when there is one, so other events hash as before. */
  source?: string;
  /** False: create/update/delete must not notify anyone (always false for quiet kinds). Left out of the item hash. */
  notify?: boolean;
}
/** Date kinds published to the Family calendar without attendees and without any notification (incident 2026-12-03). */
export const QUIET_KINDS: readonly string[] = ["holiday", "study_day", "dws"];
export const isQuietKind = (kind: string | null | undefined): boolean => !!kind && QUIET_KINDS.includes(kind);
/** `key` is stable per published item (a Date id, or e.g. a holiday period id); `dateId` links back for display. */
export interface DesiredItem { key: string; dateId?: string; event: DesiredEvent }
export interface PlanContext { env: Env; db: Db; parents: Parent[]; kidName: (id: string | null) => string | null; appUrl: string }
export interface CalendarTarget {
  /** Unique target id (stored with every published item). */
  id: string;
  /** Noise budget bucket: invites per month. */
  budgetKey: "family" | "work";
  desired(dates: DateRow[], ctx: PlanContext): Promise<DesiredItem[]>;
}

/** Default calendar-level kinds (HC-23: now configurable per calendar in Instellingen, see settings.ts); cards never become events. */
export const CALENDAR_KINDS = DEFAULT_ENABLED;
export const isCalendarLevel = (d: DateRow, enabled: readonly string[] = CALENDAR_KINDS): boolean => d.status === "confirmed" && enabled.includes(d.kind);

/** Event times: all-day end is exclusive (Google convention); timed events default to one hour. */
export function eventTimes(d: DateRow): { start: string; end: string; allDay: boolean } {
  if (d.all_day) {
    const last = d.end ? startDateOf(d.end) : d.start;
    return { start: d.start, end: addDays(last, 1), allDay: true };
  }
  return { start: d.start, end: d.end ?? new Date(Date.parse(d.start) + 3_600_000).toISOString().replace(".000Z", "Z"), allDay: false };
}

export const FAMILY_CALENDAR = "family";

export const familyTarget: CalendarTarget = {
  id: FAMILY_CALENDAR,
  budgetKey: "family",
  async desired(dates, ctx) {
    const settings = await loadChannelSettings(ctx.db); // HC-38: the Agenda column, through the shared predicate
    const enabled = DATE_KINDS.filter((k) => channelAllows(settings, "agenda", k));
    // Unticking a kind leaves invites already sent as they are (HC-23): they stay desired, so nothing is cancelled.
    const sent = new Set((await ctx.db.prepare("SELECT item_key FROM calendar_events WHERE target = ? AND state = 'sent'").bind(FAMILY_CALENDAR).all<{ item_key: string }>()).results.map((r) => r.item_key));
    return dates
      .filter((d) => (isCalendarLevel(d, enabled) || (d.status === "confirmed" && sent.has(d.id))) && (d.visibility === "family" || d.visibility === "work"))
      .map((d) => {
        const prefix = ctx.kidName(d.kid_id) ?? "Gezin"; // first names only (ADR 0003)
        const source = firstSafeUrl(d.notes ?? ""); // only a checked link; the notes text itself never goes out
        const quiet = isQuietKind(d.kind);
        return {
          key: d.id, dateId: d.id,
          event: {
            calendar: FAMILY_CALENDAR, title: `${prefix}: ${d.title}`, description: `Bekijk in Parent OS: ${ctx.appUrl}`,
            ...eventTimes(d), attendees: quiet ? [] : ctx.parents.map((p) => p.email), busy: false, ...(source ? { source } : {}), ...(quiet ? { notify: false } : {}),
          },
        };
      });
  },
};

// ---- Work calendar (HC-12): Dan's work address only, neutral titles, no child detail (ADR 0004, PRD hc-phase1b-invites).

export const WORK_FREE_TARGET = "work-free";
export const WORK_BUSY_TARGET = "work-busy";

const workAddress = (ctx: PlanContext): string[] => (ctx.env.WORK_EMAIL_DAN ? [ctx.env.WORK_EMAIL_DAN] : []);

/** "HH:MM-HH:MM" in minutes since midnight; a broken value falls back to the default. */
export function parseOfficeHours(v: string | undefined): [number, number] {
  const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec((v ?? "").trim()) ?? /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(DEFAULT_OFFICE_HOURS)!;
  return [Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4])];
}

/** Weekday (Mon-Fri) and local start time inside office hours. All-day Dates are never "busy". */
export function inOfficeHours(d: DateRow, officeHours: string | undefined): boolean {
  if (d.all_day) return false;
  const [open, close] = parseOfficeHours(officeHours);
  const p = localParts(new Date(d.start));
  const mins = p.hour * 60 + p.minute;
  return p.weekday <= 5 && mins >= open && mins < close;
}

/**
 * Weekday (Mon-Fri, by the start day) and the event overlaps office hours: it starts before close and ends after open, so an
 * event running past close, or starting before open and running into the day, is busy; one starting at/after close is not.
 * Without an end it is a point at its start time (same as inOfficeHours). All-day Dates never.
 */
export function overlapsOfficeHours(d: DateRow, officeHours: string | undefined): boolean {
  if (d.all_day) return false;
  if (!d.end) return inOfficeHours(d, officeHours);
  const [open, close] = parseOfficeHours(officeHours);
  const s = localParts(new Date(d.start));
  const e = localParts(new Date(d.end));
  const startMin = s.hour * 60 + s.minute;
  const endMin = e.date === s.date ? e.hour * 60 + e.minute : Infinity; // ends on a later day: runs through the whole start day
  return s.weekday <= 5 && startMin < close && endMin > open;
}

/** Study days and school holiday periods (one event per holiday Date, i.e. per period) as free, neutral all-day events. */
export const workFreeTarget: CalendarTarget = {
  id: WORK_FREE_TARGET,
  budgetKey: "work",
  async desired(dates, ctx) {
    const to = workAddress(ctx);
    if (!to.length) return [];
    return dates
      .filter((d) => d.status === "confirmed" && canReachWorkCalendar(d.visibility) && (d.kind === "study_day" || d.kind === "holiday"))
      .map((d) => ({
        key: d.id, dateId: d.id,
        event: {
          calendar: "work", title: d.kind === "study_day" ? "Vrij: studiedag" : "Vrij: schoolvakantie",
          ...eventTimes({ ...d, all_day: true }), attendees: to, busy: false,
        },
      }));
  },
};

/** Attended events in office hours as busy, only while the "Wie gaat er?" card (attend|<dateId>) is owned by Dan. */
export const workBusyTarget: CalendarTarget = {
  id: WORK_BUSY_TARGET,
  budgetKey: "work",
  async desired(dates, ctx) {
    const to = workAddress(ctx);
    if (!to.length) return [];
    const out: DesiredItem[] = [];
    for (const d of dates) {
      if (!(d.status === "confirmed" && d.kind === "event" && d.attend && canReachWorkCalendar(d.visibility) && overlapsOfficeHours(d, ctx.env.OFFICE_HOURS))) continue;
      // Only the "Wie gaat er?" card counts; test_date_id links practise cards to tests and must not make an event busy.
      const card = await ctx.db.prepare(`SELECT owner FROM cards WHERE system_key = ? AND "column" != 'deleted'`).bind(`attend|${d.id}`).first<{ owner: string }>();
      if (card?.owner !== "Dan") continue;
      out.push({ key: d.id, dateId: d.id, event: { calendar: "work", title: "Afspraak", ...eventTimes(d), attendees: to, busy: true } });
    }
    return out;
  },
};

export const workTargets: CalendarTarget[] = [workFreeTarget, workBusyTarget];
