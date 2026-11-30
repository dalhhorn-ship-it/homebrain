// HC-38 acceptance helpers (PRD settings-channel-toggles). Public surface only: createTestApp(), the src/core store API, the registered feature
// jobs (invites, digest, weekmail) with the stand-in calendar and the HTTP outbox claim, the wall week JSON and the print page (ADR 0016),
// the HC-23 settings route for seeding old data.
//
// The PRD names NO route, JSON shape, channel id, audit location or UI data path for the new settings. Everything that depends on them lives
// ONLY in the ADAPTERS at the bottom, which throw NOT_NAMED until ADR 0017 (or the PRD) names them. The tests speak a logical vocabulary:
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

export type Channel = "agenda" | "wall" | "weekmail";
export type Kind = "study_day" | "holiday" | "birthday" | "event" | "test" | "deadline" | "other" | "schedule" | "taak" | "oefenen" | "meenemen";
export const CHANNELS: readonly Channel[] = ["agenda", "wall", "weekmail"];
export const DATE_KINDS: readonly Kind[] = ["study_day", "holiday", "birthday", "event", "test", "deadline", "other"];
export const CARD_KINDS: readonly Kind[] = ["taak", "oefenen", "meenemen"];
export const ALL_KINDS: readonly Kind[] = [...DATE_KINDS, "schedule", ...CARD_KINDS];
/** PRD table: Schema and the three card kinds are not applicable to Agenda (cards never become calendar events, HC-23). */
export const NOT_APPLICABLE: readonly [Kind, Channel][] = [["schedule", "agenda"], ["taak", "agenda"], ["oefenen", "agenda"], ["meenemen", "agenda"]];
export const isApplicable = (k: Kind, c: Channel) => !NOT_APPLICABLE.some(([a, b]) => a === k && b === c);
export const APPLICABLE: readonly [Kind, Channel][] = ALL_KINDS.flatMap((k) => CHANNELS.filter((c) => isApplicable(k, c)).map((c) => [k, c] as [Kind, Channel]));

/** Cells whose default the PRD table states outright (the "as shipped" / "as digest today" cells are NOT here). */
export const KNOWN_DEFAULTS: readonly [Kind, Channel, boolean][] = [
  ...(["study_day", "holiday", "birthday", "event"] as Kind[]).flatMap((k) => CHANNELS.map((c) => [k, c, true] as [Kind, Channel, boolean])),
  ["test", "agenda", false], ["test", "wall", true], ["test", "weekmail", true],
  ["deadline", "agenda", false], ["other", "agenda", false],
  ["schedule", "wall", true], ["schedule", "weekmail", true],
  ["taak", "wall", true], ["oefenen", "wall", true], ["meenemen", "wall", true],
];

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
  const wallJson = async (kid: "Loui" | "Edial") => { at(WALL_NOW); return (await wallWeek(self, await wallToken(), { kid })).json; };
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
/** One confirmed, family-visible, dated item per date kind for one kid, titled `${prefix}:${kind}:L` (Loui) or `:E` (Edial). Events attend=true (wall rule). */
export async function seedKinds(s: S, prefix: string, day: string, who: ("L" | "E")[] = ["L"], kinds: readonly Kind[] = DATE_KINDS) {
  for (const w of who) for (const kind of kinds) {
    await s.store.createDate({ title: `${prefix}:${kind}:${w}`, start: day, allDay: true, kind, visibility: "family", status: "confirmed", kidId: w === "L" ? s.k.loui : s.k.edial, ...(kind === "event" ? { attend: true } : {}) } as any);
  }
}
export const titleOf = (prefix: string, kind: Kind, who: "L" | "E" = "L") => `${prefix}:${kind}:${who}`;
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

// ------------------------------------------------------------------------------------------------ ADAPTERS (NOT NAMED by the PRD; to be filled from ADR 0017)
const NOT_NAMED = (what: string): never => { throw new Error(`NOT_NAMED: ${what} (the PRD and, until ADR 0017 lands, the docs do not name it)`); };

/** GET of the whole matrix as a parent (cookie undefined = not signed in). */
export async function matrixResponse(_s: S, _cookie: string | undefined): Promise<Response> { return NOT_NAMED("the settings read route"); }
/** Normalises the read response into "kind|channel" -> on. Cells not applicable may be absent. */
export function parseMatrix(_json: unknown): Map<string, boolean> { return NOT_NAMED("the settings response shape"); }
/** PUT one switch with raw ids; `kind` and `channel` are logical names (or any junk string for the 400 tests). Cookie undefined = not signed in. */
export async function putSwitch(_s: S, _cookie: string | undefined, _kind: string, _channel: string, _on: boolean): Promise<Response> { return NOT_NAMED("the settings write route, body and channel ids"); }
/** "Standaard herstellen" as an API call. */
export async function restoreDefaults(_s: S, _cookie: string | undefined): Promise<Response> { return NOT_NAMED("the restore-defaults route"); }
export interface Audit { who: string; at: string; kind: string; channel: string; old: boolean | null; new: boolean | null; raw: unknown }
/** The audit entries of settings changes, oldest first, normalised (field names unnamed). `restore` entries may leave kind/channel empty. */
export async function auditEntries(_s: S): Promise<Audit[]> { return NOT_NAMED("where the settings audit log is read (the existing run/audit log)"); }
/** For the DOM tests: the usePoll path and payload through which the screen gets its matrix (logical map in, API-shaped fixture out). */
export function matrixFixture(_m: Map<string, boolean>): { path: string; body: unknown } { return NOT_NAMED("the settings read path as the UI polls it"); }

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
  const bodies = [{ calendar, kind, enabled }, { calendar, kinds: { [kind]: enabled } }, { calendars: { [calendar]: { [kind]: enabled } } }, { calendar, kinds: [kind], enabled }];
  let last = 0;
  for (const b of bodies) {
    const r = await s.t.request("/api/app/settings/calendars", { method: "PUT", headers: s.hdr(cookie), body: JSON.stringify(b) });
    last = r.status;
    if (r.status === 200) return;
  }
  throw new Error(`could not seed the HC-23 row ${calendar}/${kind} through /api/app/settings/calendars (last status ${last}); if ADR 0017 removes that route, seed through the migrated table instead`);
}
