// Shared helpers for the HC-23 acceptance suite (PRD calendar-kind-settings). Public surface only: createTestApp(), HTTP under /api/app
// (GET/PUT /settings/calendars), the invite feature jobs + fake delivery run, the src/core store API. The PRD names no JSON shape for
// the settings API (calendar ids, body, response): reads walk the JSON, writes try the plausible bodies and keep the first accepted one.
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { drainOutbox } from "../hc-connectors-delivery/fakes";

export const A = "parent-a@example.test"; // Dan
export const B = "parent-b@example.test"; // Partner
export const WORK = "dan-work@example.test";
export const ALL_KINDS = ["test", "study_day", "holiday", "birthday", "event", "deadline", "other"] as const;
export const DEFAULT_ON = ["study_day", "holiday", "birthday", "event"] as const;
export const DEFAULT_OFF = ["test", "deadline", "other"] as const;
export type Cal = "family" | "dan" | "partner";
const ALIASES: Record<Cal, string[]> = { family: ["family", "gezin"], dan: ["dan"], partner: ["partner"] };
const calOf = (s: string): Cal | null => { const l = s.toLowerCase(); return (Object.keys(ALIASES) as Cal[]).find((c) => ALIASES[c].includes(l)) ?? null; };

/** Normalise a settings response to "cal|kind" -> enabled. Accepts rows, {cal:{kind:bool}} and {cal:[enabledKinds]}. */
export function readSettings(json: unknown): Map<string, boolean> {
  const out = new Map<string, boolean>();
  const set = (c: string, k: string, v: boolean) => { const cal = calOf(c); if (cal && (ALL_KINDS as readonly string[]).includes(k)) out.set(`${cal}|${k}`, v); };
  const visit = (x: any, hint?: string): void => {
    if (Array.isArray(x)) {
      if (hint && x.every((e) => typeof e === "string")) { for (const k of ALL_KINDS) set(hint, k, x.includes(k)); return; }
      x.forEach((e) => visit(e, hint)); return;
    }
    if (!x || typeof x !== "object") return;
    const cal = x.calendar ?? x.calendarKey ?? x.key ?? x.id;
    if (typeof cal === "string" && calOf(cal)) {
      if (typeof x.kind === "string" && typeof x.enabled === "boolean") { set(cal, x.kind, x.enabled); return; }
      const m = x.kinds ?? x.settings ?? x;
      if (Array.isArray(m)) { visit(m, cal); if (m.every((e: any) => e && typeof e === "object")) m.forEach((e: any) => { if (typeof e.kind === "string") set(cal, e.kind, !!e.enabled); }); return; }
      if (m && typeof m === "object") for (const [k, v] of Object.entries(m)) if (typeof v === "boolean") set(cal, k, v);
    }
    for (const [k, v] of Object.entries(x)) {
      if (calOf(k) && v && typeof v === "object") {
        if (Array.isArray(v)) visit(v, k);
        else for (const [kk, vv] of Object.entries(v as any)) { if (typeof vv === "boolean") set(k, kk, vv); else if (vv && typeof vv === "object" && typeof (vv as any).enabled === "boolean") set(k, kk, (vv as any).enabled); else visit(vv, k); }
      } else visit(v, hint);
    }
  };
  visit(json);
  return out;
}

export async function setup(now = "2026-11-29T10:00:00+01:00", env: Record<string, string> = {}) {
  const t = createTestApp({ now, env: { WORK_EMAIL_DAN: WORK, ...env } });
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  const pub = jobs.filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`));
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  const publish = async () => {
    if (pub.length === 0) throw new Error("no registered feature job whose name contains invite/publish/calendar");
    for (const j of pub) await j.run(ctx as any);
    await drainOutbox(t);
  };
  const store = createStore(t.db, t.clock);
  const cookieA = await signIn(t, A);
  const cookieB = await signIn(t, B);
  const hdr = (cookie?: string) => ({ ...(cookie ? { cookie } : {}), origin: "http://localhost", "content-type": "application/json", accept: "application/json" });
  const get = (cookie?: string) => t.request("/api/app/settings/calendars", { headers: hdr(cookie) });
  const settings = async (cookie = cookieA) => readSettings(await (await get(cookie)).json().catch(() => null));
  const on = (m: Map<string, boolean>, cal: Cal, kind: string) => m.get(`${cal}|${kind}`);
  let winner = 0;
  const bodies = (cal: Cal, kind: string, enabled: boolean, id: string) => [
    { calendar: id, kind, enabled },
    { calendar: id, kinds: { [kind]: enabled } },
    { calendars: { [id]: { [kind]: enabled } } },
    { calendar: id, kinds: [kind], enabled },
  ];
  /** PUT one checkbox. Tries id aliases and body shapes until the API stops answering 400 (shape guess) . */
  const put = async (cookie: string | undefined, cal: Cal, kind: string, enabled: boolean, rawCal?: string) => {
    let last: Response | null = null;
    for (const id of rawCal ? [rawCal] : ALIASES[cal]) {
      const list = bodies(cal, kind, enabled, id);
      for (const i of [winner, ...list.map((_, n) => n).filter((n) => n !== winner)]) {
        const res = await t.request("/api/app/settings/calendars", { method: "PUT", headers: hdr(cookie), body: JSON.stringify(list[i]) });
        last = res;
        if (res.status !== 400 && res.status !== 404 && res.status !== 405) { winner = i; return res; }
      }
    }
    return last!;
  };
  const events = (title: string) => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(title));
  const workEvents = () => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(WORK));
  return { t, store, cookieA, cookieB, get, settings, on, put, publish, events, workEvents, hdr };
}
export type S = Awaited<ReturnType<typeof setup>>;
export const dateOf = (title: string, start: string, kind: string, extra: any = {}) =>
  ({ title, start, allDay: true, kind, visibility: "family" as const, status: "confirmed" as const, kidId: "loui", ...extra });
