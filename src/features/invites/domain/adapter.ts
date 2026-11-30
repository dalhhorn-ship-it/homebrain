// Calendar adapter interface and the offline stand-in calendar. ADR 0004 / 0003 T10. (The parked Google adapter was removed, TD-023.)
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
