// Injectable clock plus Europe/Amsterdam helpers on Intl. Civil dates are YYYY-MM-DD strings.
export interface Clock { now(): Date }

export const systemClock: Clock = { now: () => new Date() };

export function fixedClock(iso: string): Clock & { set(iso: string): void } {
  let t = new Date(iso);
  return { now: () => new Date(t), set: (next: string) => { t = new Date(next); } };
}

export const TZ = "Europe/Amsterdam";

export interface LocalParts { date: string; time: string; hour: number; minute: number; weekday: number }

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short",
});
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Local Amsterdam wall-clock parts; weekday 1=Monday .. 7=Sunday. */
export function localParts(d: Date): LocalParts {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  const hour = Number(p.hour);
  const minute = Number(p.minute);
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
    hour,
    minute,
    weekday: WEEKDAYS.indexOf(String(p.weekday)) + 1,
  };
}

export const todayLocal = (c: Clock): string => localParts(c.now()).date;

/** Civil date arithmetic (no timezone involved). */
export function addDays(civil: string, days: number): string {
  const [y, m, d] = civil.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}
