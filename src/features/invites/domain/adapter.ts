// Calendar adapter interface, offline stand-in and the (parked) real Google adapter. ADR 0004 / 0003 T10, T15.
import { standinAdaptersInProduction, type Env } from "../../../env";
import type { DesiredEvent } from "./targets";

export class ConfigError extends Error {
  constructor(message: string, readonly code = "config_missing") { super(message); }
}
export class RecipientRejected extends Error {}

export interface CalendarAdapter {
  createEvent(ev: DesiredEvent): Promise<string>;
  updateEvent(id: string, ev: DesiredEvent): Promise<void>;
  cancelEvent(id: string): Promise<void>;
  /** False when the event was deleted by hand (the app never recreates those). */
  exists(id: string): Promise<boolean>;
}

export interface StoredEvent extends DesiredEvent { id: string; status: "confirmed" | "cancelled" }
export interface StandinCalendar {
  events: StoredEvent[];
  /** Simulates a person deleting the entry in Google. */
  handDelete(id: string): void;
  /** Test hook: make matching create/update calls fail. */
  failWhen: ((ev: DesiredEvent) => boolean) | null;
  nextId: number;
  owner: unknown;
}

export function newStandinCalendar(): StandinCalendar {
  const cal: StandinCalendar = {
    events: [], failWhen: null, nextId: 1, owner: null,
    handDelete(id) { const i = cal.events.findIndex((e) => e.id === id); if (i >= 0) cal.events.splice(i, 1); },
  };
  return cal;
}
/** The shared object createTestApp hands to tests (same object the adapter writes to). */
export const standinCalendar = newStandinCalendar();

export function standinAdapter(cal: StandinCalendar, owner: unknown): CalendarAdapter {
  if (cal.owner !== owner) { cal.events.length = 0; cal.nextId = 1; cal.failWhen = null; cal.owner = owner; } // a new test app = a new world
  const check = (ev: DesiredEvent) => { if (cal.failWhen?.(ev)) throw new Error("standin_failure"); };
  return {
    async createEvent(ev) { check(ev); const id = `ev-${cal.nextId++}`; cal.events.push({ ...ev, attendees: [...ev.attendees], id, status: "confirmed" }); return id; },
    async updateEvent(id, ev) {
      check(ev);
      const i = cal.events.findIndex((e) => e.id === id);
      if (i < 0) throw new Error("not_found");
      cal.events[i] = { ...ev, attendees: [...ev.attendees], id, status: "confirmed" };
    },
    async cancelEvent(id) { const e = cal.events.find((x) => x.id === id); if (e) e.status = "cancelled"; },
    async exists(id) { return cal.events.some((e) => e.id === id); },
  };
}

/**
 * Skeleton for the real adapter (scope calendar.events only). PARKED until the assistant account and its refresh
 * token exist: every call fails loudly rather than pretending to publish.
 */
export class GoogleCalendarAdapter implements CalendarAdapter {
  constructor(env: Env) {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_ASSISTANT_REFRESH_TOKEN) throw new ConfigError("Google Calendar secrets ontbreken");
  }
  private parked(): never { throw new Error("google_calendar_adapter_parked"); }
  createEvent(): Promise<string> { return this.parked(); }
  updateEvent(): Promise<void> { return this.parked(); }
  cancelEvent(): Promise<void> { return this.parked(); }
  exists(): Promise<boolean> { return this.parked(); }
}

export function createAdapter(env: Env): CalendarAdapter {
  if (standinAdaptersInProduction(env)) throw new ConfigError("stand-in adapters zijn niet toegestaan in productie", "standin_in_production");
  if (env.ADAPTERS === "google") return new GoogleCalendarAdapter(env);
  return standinAdapter(standinCalendar, env.DB);
}

/** T10: the only recipients are the configured addresses; anything else is rejected before it reaches the adapter. */
export function guardAdapter(inner: CalendarAdapter, allowed: ReadonlySet<string>): CalendarAdapter {
  const guard = (ev: DesiredEvent) => {
    for (const a of ev.attendees) if (!allowed.has(a.toLowerCase())) throw new RecipientRejected("recipient not configured");
  };
  return {
    createEvent: async (ev) => { guard(ev); return inner.createEvent(ev); },
    updateEvent: async (id, ev) => { guard(ev); return inner.updateEvent(id, ev); },
    cancelEvent: (id) => inner.cancelEvent(id),
    exists: (id) => inner.exists(id),
  };
}
