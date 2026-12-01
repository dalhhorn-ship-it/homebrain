// HC-38 acceptance helpers (PRD settings-channel-toggles). Public surface only: createTestApp(), the src/core store API, the registered feature
// jobs (invites, digest, weekmail) with the stand-in calendar and the HTTP outbox claim, the wall week JSON and the print page (ADR 0016),
// the HC-23 settings route for seeding old data.
//
// The PRD names no route, JSON shape, channel id or UI data path; ADR 0017 (accepted 2026-11-30) does: GET/PUT /api/app/settings/channels,
// POST .../restore, ids agenda|wandscherm|weekmail, row ids = DATE_KINDS + schedule + taak|oefenen|meenemen. Everything that depends on the ADR
// lives ONLY in the ADAPTERS at the bottom (one place to edit if the ADR changes). The tests speak a logical vocabulary:
//   kind    : study_day | holiday | birthday | event | test | deadline | other | schedule | taak | oefenen | meenemen   (date kinds = DATE_KINDS)
//   channel : agenda | wall | weekmail
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { drainOutbox } from "../hc-connectors-delivery/fakes";
import { createEntry } from "../calendar-recurring-maillinks/helpers";
import { claimMail, DELIVERY, flat, printKidRequest, strip, wallWeek } from "../wallboard-my-week/helpers";

export { flat, strip, DELIVERY };
export const A = "parent-a@example.test"; // Dan
export const B = "parent-b@example.test"; // Partner
export const WORK = "dan-work@example.test";

export type Channel = "agenda" | "wall" | "weekmail" | "kanban";
export type Kind = "study_day" | "holiday" | "birthday" | "event" | "test" | "deadline" | "other" | "schedule" | "taak" | "oefenen" | "meenemen";
export const CHANNELS: readonly Channel[] = ["agenda", "wall", "weekmail", "kanban"]; // HC-51: Kanban is the fourth channel
export const DATE_KINDS: readonly Kind[] = ["study_day", "holiday", "birthday", "event", "test", "deadline", "other"];
export const CARD_KINDS: readonly Kind[] = ["taak", "oefenen", "meenemen"];
export const ALL_KINDS: readonly Kind[] = [...DATE_KINDS, "schedule", ...CARD_KINDS];
/** PRD table: Schema and the three card kinds are not applicable to Agenda (cards never become calendar events, HC-23). */
export const NOT_APPLICABLE: readonly [Kind, Channel][] = [["schedule", "agenda"], ["taak", "agenda"], ["oefenen", "agenda"], ["meenemen", "agenda"], ...[...DATE_KINDS, "schedule" as Kind].map((k) => [k, "kanban"] as [Kind, Channel])]; // HC-51: Kanban applies to the three card rows only
export const isApplicable = (k: Kind, c: Channel) => !NOT_APPLICABLE.some(([a, b]) => a === k && b === c);
export const APPLICABLE: readonly [Kind, Channel][] = ALL_KINDS.flatMap((k) => CHANNELS.filter((c) => isApplicable(k, c)).map((c) => [k, c] as [Kind, Channel]));

/** PRD rev 1 default table: every applicable cell. Wandscherm off for Verjaardagen, Deadlines, Overig; Weekmail all on; Agenda = HC-23 seed. */
export const DEFAULTS: readonly [Kind, Channel, boolean][] = APPLICABLE.map(([k, c]) => {
  const agenda = ["study_day", "holiday", "birthday", "event"].includes(k);
  const wallOff = ["birthday", "deadline", "other"].includes(k);
  return [k, c, c === "agenda" ? agenda : c === "wall" ? !wallOff : true] as [Kind, Channel, boolean]; // weekmail and kanban: all on
});
export const KNOWN_DEFAULTS = DEFAULTS;

export const NOW = "2026-11-29T10:00:00+01:00";
export const WALL_NOW = "2026-12-02T10:00:00+01:00"; // Wednesday; wall week Mon 30 Nov - Sun 6 Dec
export const WALL_DAY = "2026-12-03"; // a Thursday of that week
export const MAIL_DAY = "2026-12-09"; // inside Mon 7 - Sun 13 Dec, the week both mails cover when sent on Sat 5 / Sun 6 Dec
export const PLAN_DAY = "2026-12-10";

export async function setup(now = NOW, env: Record<string, string> = {}) {
  const t = createTestApp({ now, env: { WORK_EMAIL_DAN: WORK, ...env } as any });
  t.standins.outbox.sent.length = 0; // shared between apps in one process
  (t.env as any).DELIVERY_TOKEN ??= DELIVERY;
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const store = createStore(t.db, t.clock);
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  const pick = (re: RegExp) => jobs.filter((j) => re.test(`${j.feature} ${j.name}`));
  const errors: string[] = [];
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error: (...a: unknown[]) => { errors.push(a.map(String).join(" ")); } } };
  const runJobs = async (re: RegExp, what: string) => {
    const js = pick(re);
    if (js.length === 0) throw new Error(`no registered feature job whose feature or name matches ${what}`);
    for (const j of js) { try { await j.run(ctx as any); } catch { /* a job error is not what these tests assert */ } }
  };
  const kids = await store.kids();
  const k = { loui: kids.find((x: any) => x.name === "Loui")!.id as string, edial: kids.find((x: any) => x.name === "Edial")!.id as string };
  const cookieA = await signIn(t, A);
  const cookieB = await signIn(t, B);
  const hdr = (cookie?: string) => ({ ...(cookie ? { cookie } : {}), origin: "http://localhost", "content-type": "application/json", accept: "application/json" });
  const at = (iso: string) => t.clock.set(iso);
  // shape expected by calendar-recurring-maillinks createEntry (Schema entries)
  const send = (method: string, path: string, body?: unknown) => t.request(path, { method, headers: hdr(cookieA), body: body === undefined ? undefined : JSON.stringify(body) });
  const get = (path: string) => t.request(path, { headers: hdr(cookieA) });

  /** The invite planner (+ fake delivery run). */
  const publish = async () => { at(NOW); await runJobs(/invite|publish|calendar/i, "invite/publish/calendar"); await drainOutbox(t); };
  const events = (title: string) => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(title));
  const workEvents = () => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(WORK));

  /** Saturday week mail: job ticks every quarter of an hour 06:45 - 09:00 (the slot moved to 07:00 on 2026-11-30; this holds for either hour). */
  const saturday = async () => {
    for (let m = 6 * 60 + 45; m <= 9 * 60; m += 15) { at(`2026-12-05T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00+01:00`); await runJobs(/week.?mail/i, "weekmail"); }
  };
  /** Sunday digest at 07:00. */
  const sunday = async () => { at("2026-12-06T07:00:00+01:00"); await runJobs(/digest/i, "digest"); };
  /** Runs both mail jobs (Saturday then Sunday) and returns the queued mails split by kind. */
  const mails = async () => {
    await saturday();
    await sunday();
    const all = await claimMail({ t });
    const isDigest = (m: { subject: string }) => /^Parent OS: week van /.test(m.subject);
    return { all, digest: all.filter(isDigest), week: all.filter((m) => !isDigest(m)) };
  };

  // ---- wall: link, week JSON, print
  let token = "";
  const wallToken = async () => {
    if (token) return token;
    const res = await t.request("/api/app/wall/link", { method: "POST", headers: hdr(cookieA), body: JSON.stringify({}) });
    token = String(((await res.json().catch(() => ({}))) as any).token ?? "");
    return token;
  };
  const self: any = { t, store, k, cookieA, cookieB, hdr, at, send, get, publish, events, workEvents, saturday, sunday, mails, errors };
  /** The wall week of one kid as text (all fields flattened), clock fixed to WALL_NOW. */
  const wallText = async (kid: "Loui" | "Edial", week?: string) => { at(WALL_NOW); const w = await wallWeek(self, await wallToken(), { kid, week }); if (w.status !== 200) throw new Error(`wall week answered ${w.status}`); return flat(w.all); };
  const wallJson = async (kid: "Loui" | "Edial", week?: string) => { at(WALL_NOW); return (await wallWeek(self, await wallToken(), { kid, week })).json; };
  /** One kid's A4 print page as text. */
  const printText = async (kid: "Loui" | "Edial") => { at(WALL_NOW); const r = await printKidRequest(self, kid, { cookie: cookieA }); if (r.status !== 200) throw new Error(`print answered ${r.status}`); return flat(strip(await r.text())); };
  Object.assign(self, { wallText, wallJson, printText });
  return self as {
    t: any; store: any; k: { loui: string; edial: string }; cookieA: string; cookieB: string; hdr: typeof hdr; at: typeof at; send: typeof send; get: typeof get;
    publish: typeof publish; events: typeof events; workEvents: typeof workEvents; saturday: typeof saturday; sunday: typeof sunday; mails: typeof mails; errors: string[];
    wallText: typeof wallText; wallJson: typeof wallJson; printText: typeof printText;
  };
}
export type S = Awaited<ReturnType<typeof setup>>;

// ------------------------------------------------------------------------------------------------ seeding
/** One confirmed, family-visible, dated item per date kind and per owner (L Loui, E Edial, N no kid), titled `${prefix}:${kind}:${who}`. Events attend=true (wall rule). */
export async function seedKinds(s: S, prefix: string, day: string, who: ("L" | "E" | "N")[] = ["L"], kinds: readonly Kind[] = DATE_KINDS, extra: Record<string, unknown> = {}) {
  for (const w of who) for (const kind of kinds) {
    await s.store.createDate({ title: `${prefix}:${kind}:${w}`, start: day, allDay: true, kind, visibility: "family", status: "confirmed", ...(w === "N" ? {} : { kidId: w === "L" ? s.k.loui : s.k.edial }), ...(kind === "event" ? { attend: true } : {}), ...extra } as any);
  }
}
export const titleOf = (prefix: string, kind: Kind, who: "L" | "E" | "N" = "L") => `${prefix}:${kind}:${who}`;
/** One open card per card kind for Loui, titled `${prefix}:${type}:L`. */
export async function seedCards(s: S, prefix: string, due: string) {
  for (const type of CARD_KINDS) await s.store.createCard({ title: `${prefix}:${type}:L`, type, kidId: s.k.loui, due } as any);
}
/** A Schema entry (school/BSO/sport) for Loui on Wednesdays; shows on the wall in the week of WALL_NOW. */
export async function seedSchedule(s: S, title = "Voetbal training W") {
  const r = await createEntry(s as any, { kid: s.k.loui, title, weekday: 3, start: "16:00", end: "17:15", from: "2026-11-01", skip: false });
  if (r.status >= 300) throw new Error(`schedule entry not created (${r.status})`);
  return title;
}

// ------------------------------------------------------------------------------------------------ mail text
export const mailText = (m: { text: string; html: string }) => flat(`${m.text} ${strip(m.html)}`);

// ------------------------------------------------------------------------------------------------ ADAPTERS (ADR 0017)
const CH_ID: Record<Channel, string> = { agenda: "agenda", wall: "wandscherm", weekmail: "weekmail", kanban: "kanban" };
const CH_BACK = (id: unknown): Channel | "" => (id === "wandscherm" || id === "wall" ? "wall" : id === "agenda" ? "agenda" : id === "weekmail" ? "weekmail" : id === "kanban" ? "kanban" : "");
export const LABELS: Record<Kind, string> = { study_day: "Studiedagen", holiday: "Vakanties", birthday: "Verjaardagen", event: "Afspraken", test: "Toetsen", deadline: "Deadlines", other: "Overig", schedule: "Schema", taak: "Taken", oefenen: "Oefenen", meenemen: "Meenemen" };
export const CHANNEL_LABELS: Record<Channel, string> = { agenda: "Agenda + uitnodiging", wall: "Wandscherm", weekmail: "Weekmail", kanban: "Kanban" };

/** GET /api/app/settings/channels (ADR 0017); cookie undefined = not signed in. */
export async function matrixResponse(s: S, cookie: string | undefined): Promise<Response> { return s.t.request("/api/app/settings/channels", { headers: s.hdr(cookie) }); }
/** ADR 0017 shape { channels:[{id,label}], rows:[{id,label,group,cells:{[channel]:{applicable,value,default}}}], audit:[...] } -> "kind|channel" -> value (applicable cells only). */
export function parseMatrix(json: any): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const r of json?.rows ?? []) for (const [ch, c] of Object.entries<any>(r.cells ?? {})) { const l = CH_BACK(ch); if (l && c?.applicable !== false && typeof c?.value === "boolean") out.set(`${r.id}|${l}`, c.value); }
  return out;
}
/** PUT /api/app/settings/channels {row, channel, enabled}; `kind`/`channel` are logical names, or junk for the 400 tests. */
export async function putSwitch(s: S, cookie: string | undefined, kind: string, channel: string, on: boolean): Promise<Response> {
  return s.t.request("/api/app/settings/channels", { method: "PUT", headers: s.hdr(cookie), body: JSON.stringify({ row: kind, channel: CH_ID[channel as Channel] ?? channel, enabled: on }) });
}
/** POST /api/app/settings/channels/restore (ADR 0017). */
export async function restoreDefaults(s: S, cookie: string | undefined): Promise<Response> {
  return s.t.request("/api/app/settings/channels/restore", { method: "POST", headers: s.hdr(cookie), body: JSON.stringify({}) });
}
export interface Audit { who: string; at: string; action: string; kind: string; channel: string; old: boolean | null; new: boolean | null; raw: unknown }
/** The change log under the matrix: `audit` of the GET response (last 20: {at,by,action,row,channel,old,new}); order is not locked, tests look entries up by content. */
export async function auditEntries(s: S): Promise<Audit[]> {
  const r = await matrixResponse(s, s.cookieA);
  if (r.status !== 200) throw new Error(`settings read answered ${r.status}`);
  const b = (v: unknown) => (v === null || v === undefined ? null : v === true || v === 1 || v === "1");
  return (((await r.json()) as any).audit ?? []).map((e: any) => ({ who: String(e.by ?? ""), at: String(e.at ?? ""), action: String(e.action ?? ""), kind: String(e.row ?? ""), channel: CH_BACK(e.channel) || String(e.channel ?? ""), old: b(e.old), new: b(e.new), raw: e }));
}
/** For the DOM tests: the usePoll path (relative to /api/app) and an ADR 0017 payload for a logical matrix. */
export function matrixFixture(m: Map<string, boolean>, audit: unknown[] = []): { path: string; body: unknown } {
  const def = new Map(DEFAULTS.map(([k, c, on]) => [`${k}|${c}`, on]));
  return {
    path: "/settings/channels",
    body: {
      channels: CHANNELS.map((c) => ({ id: CH_ID[c], label: CHANNEL_LABELS[c] })),
      rows: ALL_KINDS.map((k) => ({
        id: k, label: LABELS[k], group: (DATE_KINDS as readonly string[]).includes(k) ? "date" : k === "schedule" ? "schedule" : "card",
        cells: Object.fromEntries(CHANNELS.map((c) => [CH_ID[c], isApplicable(k, c) ? { applicable: true, value: m.get(`${k}|${c}`) ?? def.get(`${k}|${c}`), default: def.get(`${k}|${c}`) } : { applicable: false, value: false, default: false }])),
      })),
      audit,
    },
  };
}

export const matrixOf = async (s: S, cookie: string | undefined = s.cookieA) => { const r = await matrixResponse(s, cookie); if (r.status !== 200) throw new Error(`settings read answered ${r.status}`); return parseMatrix(await r.json()); };
export const cell = (m: Map<string, boolean>, kind: Kind, channel: Channel) => m.get(`${kind}|${channel}`);
export const snapshot = (m: Map<string, boolean>) => JSON.stringify([...m].sort());
/** Every call that makes the HC-38 behaviour reachable first demands the settings API, so a missing feature errors inside the test body. */
export async function ready(s: S) { expect_ok((await matrixResponse(s, s.cookieA)).status); }
function expect_ok(status: number) { if (status !== 200) throw new Error(`settings read answered ${status}`); }
export async function setOn(s: S, kind: Kind, channel: Channel, on: boolean, cookie = s.cookieA) {
  const r = await putSwitch(s, cookie, kind, channel, on);
  if (r.status !== 200) throw new Error(`PUT ${kind}/${channel}=${on} answered ${r.status}`);
}

/** Seed an HC-23 row (calendar family|dan|partner, kind) through the HC-23 route (docs/specs/calendar-kind-settings.md), as the old screen did. */
export async function seedLegacyRow(s: S, calendar: "family" | "dan" | "partner", kind: string, enabled: boolean, cookie = s.cookieA) {
  // ADR 0017 removes the /settings/calendars route but keeps the stored rows (criterion 13), so seed the migrated table through the test app's db handle.
  void cookie;
  await s.t.db
    .prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_at) VALUES (?, ?, ?, 'x') ON CONFLICT (calendar, kind) DO UPDATE SET enabled = excluded.enabled")
    .bind(calendar, kind, enabled ? 1 : 0)
    .run();
}
