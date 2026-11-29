// Echo tripwire (ADR 0007 T19): a delivery ack repeats where the run actually wrote or sent. If that differs from what the
// outbox item said, the run was fooled or misconfigured: the app refuses the ack and halts the outbox.
export interface Echo { calendarKey?: string; to?: string; attendees?: unknown[] }
type Payload = { calendarKey?: unknown; to?: unknown; attendees?: unknown };

const addr = (a: unknown): string => (typeof a === "string" ? a : String((a as { email?: unknown } | null)?.email ?? "")).trim().toLowerCase();
const addrs = (v: unknown): string[] => (Array.isArray(v) ? v.map(addr).sort() : []);

export const echoProvided = (echo: Echo | undefined): boolean => !!echo && Object.values(echo).some((v) => v !== undefined);

/** True when the echo names exactly the calendar and attendees (events) or the recipient (mail) of the item. */
export function echoMatches(op: string, payload: Payload, echo: Echo | undefined): boolean {
  if (!echo) return false;
  if (op === "mail.send") return typeof echo.to === "string" && echo.to.trim().toLowerCase() === addr(payload.to);
  const a = addrs(echo.attendees), b = addrs(payload.attendees);
  return echo.calendarKey === payload.calendarKey && a.length === b.length && a.every((x, i) => x === b[i]);
}
