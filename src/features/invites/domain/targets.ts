// Calendar target contract (ADR 0004). The registry collects `calendarTargets` from every feature: HC-11 supplies
// the Family master, HC-12 adds work targets by exporting more CalendarTarget objects. Targets only describe
// the wanted events; the publisher owns ids, idempotency, budgets and recipient guarding.
import type { DateRow } from "../../../core/model";
import { startDateOf } from "../../../core/dedup";
import { addDays } from "../../../platform/clock";
import type { Db } from "../../../platform/db";
import type { Env } from "../../../env";

export interface Parent { email: string; owner: "Dan" | "Partner" }
export interface DesiredEvent {
  calendar: string; title: string; description?: string; start: string; end: string; allDay: boolean;
  attendees: string[]; busy: boolean;
}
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

/** Only these kinds are calendar-level; tests, deadlines (to-dos) and "other" never become events. */
export const CALENDAR_KINDS = ["study_day", "holiday", "birthday", "event"] as const;
export const isCalendarLevel = (d: DateRow): boolean => d.status === "confirmed" && (CALENDAR_KINDS as readonly string[]).includes(d.kind);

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
    return dates
      .filter((d) => isCalendarLevel(d) && (d.visibility === "family" || d.visibility === "work"))
      .map((d) => {
        const prefix = ctx.kidName(d.kid_id) ?? "Gezin"; // first names only (ADR 0003)
        return {
          key: d.id, dateId: d.id,
          event: {
            calendar: FAMILY_CALENDAR, title: `${prefix}: ${d.title}`, description: `Bekijk in Home Copilot: ${ctx.appUrl}`,
            ...eventTimes(d), attendees: ctx.parents.map((p) => p.email), busy: false,
          },
        };
      });
  },
};
