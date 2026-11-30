// Shared helpers for the HC-28 acceptance suite (PRD calendar-recurring-maillinks). Public surface only: createTestApp(), HTTP under
// /api/app, the src/core store API. JSON response shapes are not named in the PRD, so lists/ids are found by walking the JSON.
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

export const PARENT = "parent-a@example.test";
export const DAYS = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"] as const;

export async function setup(now = "2026-12-02T10:00:00+01:00") {
  const t = createTestApp({ now });
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, PARENT);
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const kids = await store.kids();
  const k = { loui: kids.find((x: any) => x.name === "Loui")!.id as string, edial: kids.find((x: any) => x.name === "Edial")!.id as string };
  const get = (path: string) => t.request(path, { headers: { cookie, accept: "application/json" } });
  const send = (method: string, path: string, body?: unknown) => t.request(path, { method, headers: hdr, body: body === undefined ? undefined : JSON.stringify(body) });
  /** Loui's week as the print page text (tags and styles stripped), week = any day in the wanted week. */
  const printWeek = async (week: string) => {
    const res = await t.request(`/api/app/loui-week/print?week=${week}`, { headers: { cookie } });
    return { status: res.status, text: strip(await res.text()) };
  };
  const jsonWeek = async (week: string) => (await t.request(`/api/app/loui-week?format=json&week=${week}`, { headers: { cookie, accept: "application/json" } })).text();
  return { t, store, k, cookie, hdr, get, send, printWeek, jsonWeek };
}
export type S = Awaited<ReturnType<typeof setup>>;

export const strip = (html: string) =>
  html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** Text of each weekday section (Maandag..Zondag) of a week page; Zondag ends at "Binnenkort" when present. "" = heading missing. */
export function daySlices(text: string): string[] {
  const idx: number[] = []; let from = 0;
  for (const d of DAYS) { const i = text.indexOf(d, from); idx.push(i); if (i >= 0) from = i + d.length; }
  const bink = text.indexOf("Binnenkort", Math.max(0, from));
  return DAYS.map((_, i) => {
    if (idx[i]! < 0) return "";
    const next = idx.slice(i + 1).find((x) => x >= 0);
    const end = next ?? (bink >= 0 ? bink : text.length);
    return text.slice(idx[i]!, end);
  });
}
/** A "School" line: the word School not as part of another word (Schoolvakantie, Schoolreis). */
export const SCHOOL = /\bSchool\b/;

export const walk = (x: unknown, f: (o: any) => void) => {
  if (Array.isArray(x)) x.forEach((c) => walk(c, f));
  else if (x && typeof x === "object") { f(x); Object.values(x).forEach((c) => walk(c, f)); }
};
/** First array of objects that carry a title: the schedule list, whatever it is wrapped in. */
export function entriesOf(json: unknown): any[] {
  let found: any[] | null = null;
  const look = (x: any): void => {
    if (found) return;
    if (Array.isArray(x) && x.length && x.every((o) => o && typeof o === "object" && "title" in o)) { found = x; return; }
    if (x && typeof x === "object") Object.values(x).forEach(look);
  };
  look(json);
  return found ?? [];
}
export const idOf = (json: any): string | null => {
  let id: string | null = null;
  walk(json, (o) => { if (id === null && typeof o.id === "string") id = o.id; });
  return id;
};

export interface Spec { kid: string; title: string; weekday: number; start?: string; end?: string; dayPart?: string; from: string; until?: string | null; skip?: boolean; place?: string }
/** The PRD names the fields (kid, title, place, weekday, start+end time or day part, valid_from, valid_until, skip_school_holidays) but not
 *  the JSON casing or whether kid is an id or a name: try the plausible bodies, remember the first one the API accepts. */
export function bodies(s: S, o: Spec): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const name = o.kid === s.k.loui ? "Loui" : o.kid === s.k.edial ? "Edial" : o.kid;
  for (const style of ["snake", "camel"] as const) for (const ref of ["id", "name"] as const) {
    const sn = style === "snake";
    const b: Record<string, unknown> = { title: o.title, weekday: o.weekday };
    if (ref === "id") b[sn ? "kid_id" : "kidId"] = o.kid; else b.kid = name;
    if (o.place !== undefined) b.place = o.place;
    if (o.start !== undefined) b[sn ? "start_time" : "startTime"] = o.start;
    if (o.end !== undefined) b[sn ? "end_time" : "endTime"] = o.end;
    if (o.dayPart !== undefined) b[sn ? "day_part" : "dayPart"] = o.dayPart;
    b[sn ? "valid_from" : "validFrom"] = o.from;
    if (o.until !== undefined) b[sn ? "valid_until" : "validUntil"] = o.until;
    if (o.skip !== undefined) b[sn ? "skip_school_holidays" : "skipSchoolHolidays"] = o.skip;
    out.push(b);
  }
  return out;
}
let winner = new WeakMap<object, number>();
export async function createEntry(s: S, o: Spec): Promise<{ status: number; id: string | null; body: any }> {
  const list = bodies(s, o);
  const known = winner.get(s.t);
  const order = known === undefined ? list.map((_, i) => i) : [known];
  let last = { status: 0, id: null as string | null, body: null as any };
  for (const i of order) {
    const res = await s.send("POST", "/api/app/schedule", list[i]);
    const body = await res.clone().json().catch(() => null);
    last = { status: res.status, id: idOf(body), body };
    if (res.status >= 200 && res.status < 300) { winner.set(s.t, i); return last; }
  }
  return last;
}
/** Same body shape as the accepted create, for updates and invalid input. */
export const shapedBody = (s: S, o: Spec) => bodies(s, o)[winner.get(s.t) ?? 0]!;
export const listSchedule = async (s: S) => entriesOf(await (await s.get("/api/app/schedule")).json().catch(() => null));
