// HC-46 / HC-47 acceptance helpers (PRD parents-in-settings-and-holiday-kids). Public surface only: createTestApp() via the HC-38 setup, the
// registered feature jobs, the HTTP outbox claim, the app zone routes. The PRD names no route or shape for the Ouders settings: the smallest
// contract is written down in CONTRACT.md and lives ONLY in the ADAPTERS at the bottom of this file.
import { drainOutbox } from "../hc-connectors-delivery/fakes";
import { NOW, type S } from "../settings-channel-toggles/helpers";

export { A, B, MAIL_DAY, NOW, WALL_DAY, WALL_NOW, DELIVERY, flat, setup, seedCards, seedKinds, titleOf, mailText, type S } from "../settings-channel-toggles/helpers";
export { drainOutbox };

export interface Parent { owner: string; email: string; active: boolean }
export interface ParentAudit { at: string; by: string; action: string; parent: string; field: string; old: unknown; new: unknown }

export const fam = (title: string, start: string, extra: Record<string, unknown> = {}) =>
  ({ title, start, allDay: true, kind: "event" as const, visibility: "family" as const, status: "confirmed" as const, ...extra });
export const addrs = (x: unknown) => [...new Set(JSON.stringify(x).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [])].sort();

const SATURDAY: string[] = [];
for (let m = 6 * 60 + 45; m <= 9 * 60; m += 15) SATURDAY.push(`2026-12-05T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00+01:00`);
export const SUNDAY = ["2026-12-06T07:00:00+01:00"];

/** Runs the registered jobs whose feature/name matches `re` at each given time; returns every thrown or logged error (jobs never abort the test). */
export async function runStrict(s: S, re: RegExp, what: string, times: string[]): Promise<string[]> {
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j }))).filter((j) => re.test(`${j.feature} ${j.name}`));
  if (jobs.length === 0) throw new Error(`no registered feature job matches ${what}`);
  const errors: string[] = [];
  const ctx = { env: s.t.env, db: s.t.db, clock: s.t.clock, log: { info() {}, error: (...a: unknown[]) => { errors.push(a.map(String).join(" ")); } } };
  for (const at of times) { s.at(at); for (const j of jobs) { try { await j.run(ctx as any); } catch (e) { errors.push(String(e)); } } }
  return errors;
}
export const runInvites = (s: S) => runStrict(s, /invite|publish|calendar/i, "invite/publish/calendar", [NOW]);
export const runDigest = (s: S) => runStrict(s, /digest/i, "digest", SUNDAY);
export const runWeekmail = (s: S) => runStrict(s, /week.?mail/i, "weekmail", SATURDAY);

/** All items in the outbox as the delivery run claims them (claim limit 20). */
export async function claimItems(s: S): Promise<any[]> {
  const out: any[] = [];
  for (let round = 0; round < 25; round++) {
    const r = await s.t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: { authorization: `Bearer ${(s.t.env as any).DELIVERY_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ limit: 20 }) });
    if (r.status !== 200) throw new Error(`outbox claim answered ${r.status}`);
    const items = ((await r.json()) as any).items as any[];
    out.push(...items);
    if (items.length < 20) break;
  }
  return out;
}
export const mailTo = (items: any[]) => items.filter((i) => i.op === "mail.send").map((i) => String(i.payload?.to ?? ""));

/** The invite planner plus a fake delivery run into the stand-in calendar. */
export async function publish(s: S): Promise<string[]> { const e = await runInvites(s); await drainOutbox(s.t); return e; }
export const eventsOf = (s: S, title: string) => (s.t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(title));

// ------------------------------------------------------------------------------------------------ ADAPTERS (CONTRACT.md)
// an explicit `undefined` cookie means "not signed in" (no default-parameter fallback to Dan)
export const parentsResponse = (s: S, ...c: [cookie?: string]): Promise<Response> => s.t.request("/api/app/settings/parents", { headers: s.hdr(c.length ? c[0] : s.cookieA) });
export async function readParents(s: S, cookie: string | undefined = s.cookieA): Promise<{ parents: Parent[]; audit: ParentAudit[] }> {
  const r = await parentsResponse(s, cookie);
  if (r.status !== 200) throw new Error(`parents read answered ${r.status}`);
  const j = (await r.json()) as any;
  return { parents: (j.parents ?? []) as Parent[], audit: (j.audit ?? []) as ParentAudit[] };
}
export async function putParent(s: S, cookie: string | undefined, body: Record<string, unknown>): Promise<Response> {
  return s.t.request("/api/app/settings/parents", { method: "PUT", headers: s.hdr(cookie), body: JSON.stringify(body) });
}
export async function setParent(s: S, body: Record<string, unknown>, cookie: string | undefined = s.cookieA) {
  const r = await putParent(s, cookie, body);
  if (r.status !== 200) throw new Error(`PUT parents ${JSON.stringify(body)} answered ${r.status}`);
}
export const snapshot = (p: Parent[]) => JSON.stringify([...p].sort((a, b) => a.owner.localeCompare(b.owner)));
