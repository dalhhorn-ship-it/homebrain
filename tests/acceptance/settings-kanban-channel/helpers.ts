// HC-51 acceptance helpers (PRD settings-kanban-channel). Public surface only: createTestApp(), the HC-38 settings API of ADR 0017 extended with the
// channel id `kanban` (GET/PUT /api/app/settings/channels, POST .../restore), the automation triage API (replayed proposals, via the hc-phase1-triage
// helpers), POST /api/automation/v1/practice-topup, POST /api/app/plan, the registered feature jobs and the src/core store API.
// Everything that depends on the ADR 0017 shape lives in the ADAPTERS at the bottom.
import { signIn } from "../hc-phase1-foundation/helpers";
import { item, setup as triageSetup } from "../hc-phase1-triage/helpers";
import { TEST_AUTOMATION_TOKEN } from "../../../src/platform/testing";

export { item };
export const A = "parent-a@example.test";
export const B = "parent-b@example.test";
export const NOW = "2026-11-30T10:00:00+01:00";
export const TITLE = "Topografie Groningen";
export type CardKind = "taak" | "oefenen" | "meenemen";
export const CARD_KINDS: readonly CardKind[] = ["taak", "oefenen", "meenemen"];
export const NON_CARD_ROWS = ["study_day", "holiday", "birthday", "event", "test", "deadline", "other", "schedule"] as const;
export const ymd = (iso: string) => { const [year, month, day] = iso.split("-").map(Number); return { year, month, day }; };
export const squash = (s: string) => s.replace(/\s+/g, " ").trim();
export const practise = (c: { title: string }) => /^(Oefenen|Herhalen):\s/.test(squash(c.title));
export const ENV = { SENDER_ALLOWLIST: "@socialschools.eu,school@example.test" };

export async function setup(now = NOW, env: Record<string, string> = {}) {
  const s = await triageSetup(now, env);
  const cookieA = await signIn(s.t, A);
  const cookieB = await signIn(s.t, B);
  const hdr = (cookie?: string) => ({ ...(cookie ? { cookie } : {}), origin: "http://localhost", "content-type": "application/json", accept: "application/json" });
  const send = (cookie: string | undefined, method: string, path: string, body?: unknown) => s.t.request(path, { method, headers: hdr(cookie), body: body === undefined ? undefined : JSON.stringify(body) });
  return { ...s, cookieA, cookieB, hdr, send };
}
export type S = Awaited<ReturnType<typeof setup>>;

/** A mail with a test (3 practice cards), a "card" item and a "bring" item. Titles are unique per prefix. */
export function fullMail(id: string, testDay = "2026-12-20", prefix = "") {
  return {
    messageId: id, subject: "Klassenbrief", sentAt: "2026-11-30T06:00:00Z",
    proposal: {
      summary: ["Er komt een toets.", "Lever het formulier in.", "Neem gymschoenen mee."],
      items: [
        item("test", `${prefix}${TITLE}`, ymd(testDay)),
        item("card", `${prefix}Formulier inleveren`, { day: 10, month: 12 }),
        item("bring", `${prefix}Gymschoenen`, { day: 10, month: 12 }),
      ],
    },
  };
}
export const testMail = (id: string, testDay: string, title = TITLE) => ({
  messageId: id, subject: "Klassenbrief", sentAt: "2026-11-30T06:00:00Z",
  proposal: { summary: ["Er komt een toets.", "Oefen op tijd.", "Zie de agenda."], items: [item("test", title, ymd(testDay))] },
});

export const cardsNow = async (s: S) => await s.store.listCards();
export const byType = (cards: any[], type: CardKind) => cards.filter((c) => c.type === type);
export const practiceOf = (cards: any[], title = TITLE) => cards.filter((c) => practise(c) && squash(c.title).endsWith(title));
export const testDateOf = async (s: S, title = TITLE) => (await s.store.listDates()).find((d: any) => d.kind === "test" && d.title === title);

// ------------------------------------------------------------------------------------------------ ADAPTERS (ADR 0017 + channel id `kanban`)
export async function matrixResponse(s: S, cookie: string | undefined): Promise<Response> { return s.t.request("/api/app/settings/channels", { headers: s.hdr(cookie) }); }
export async function matrixJson(s: S, cookie: string | undefined = s.cookieA): Promise<any> {
  const r = await matrixResponse(s, cookie);
  if (r.status !== 200) throw new Error(`settings read answered ${r.status}`);
  return r.json();
}
/** "row|channel" -> {applicable, value} for every cell the GET returns (all channels, kanban included). */
export function cells(json: any): Map<string, { applicable: boolean; value: boolean | undefined }> {
  const out = new Map<string, { applicable: boolean; value: boolean | undefined }>();
  for (const r of json?.rows ?? []) for (const [ch, c] of Object.entries<any>(r.cells ?? {})) out.set(`${r.id}|${ch}`, { applicable: c?.applicable !== false, value: typeof c?.value === "boolean" ? c.value : undefined });
  return out;
}
export const kanbanCell = async (s: S, row: string) => (cells(await matrixJson(s)).get(`${row}|kanban`));
export const snapshot = async (s: S) => JSON.stringify([...cells(await matrixJson(s))].sort());
/** Only the Agenda/Wandscherm/Weekmail cells (the HC-38 columns). */
export const oldColumns = async (s: S) => JSON.stringify([...cells(await matrixJson(s))].filter(([k]) => !k.endsWith("|kanban")).sort());
export async function putSwitch(s: S, cookie: string | undefined, row: string, channel: string, enabled: unknown): Promise<Response> {
  return s.t.request("/api/app/settings/channels", { method: "PUT", headers: s.hdr(cookie), body: JSON.stringify({ row, channel, enabled }) });
}
export async function setKanban(s: S, row: string, on: boolean, cookie = s.cookieA) {
  const r = await putSwitch(s, cookie, row, "kanban", on);
  if (r.status !== 200) throw new Error(`PUT ${row}/kanban=${on} answered ${r.status}`);
}
export const restoreDefaults = (s: S, cookie: string | undefined) => s.t.request("/api/app/settings/channels/restore", { method: "POST", headers: s.hdr(cookie), body: JSON.stringify({}) });
export interface Audit { who: string; at: string; action: string; row: string; channel: string; old: boolean | null; new: boolean | null }
export async function auditEntries(s: S): Promise<Audit[]> {
  const b = (v: unknown) => (v === null || v === undefined ? null : v === true || v === 1 || v === "1");
  return ((await matrixJson(s)).audit ?? []).map((e: any) => ({ who: String(e.by ?? ""), at: String(e.at ?? ""), action: String(e.action ?? ""), row: String(e.row ?? ""), channel: String(e.channel ?? ""), old: b(e.old), new: b(e.new) }));
}
/** Every channel-matrix call that makes HC-51 reachable first demands a Kanban cell, so a missing feature errors inside the test body. */
export async function ready(s: S) {
  const c = await kanbanCell(s, "oefenen");
  if (!c) throw new Error("the settings matrix has no Kanban cell for Oefenen");
}

/** Text of everything the run result shows: the finish body, the mail post bodies, GET /api/app/runs. */
export async function runSurface(s: S, r: { posts: { body: unknown }[]; finish: { body: unknown } }): Promise<string> {
  const runs = await s.t.request("/api/app/runs", { headers: s.hdr(s.cookieA) });
  const rb = await runs.text().catch(() => "");
  return JSON.stringify([r.finish.body, r.posts.map((p) => p.body), rb]);
}

export async function topUp(s: S, apply = true): Promise<Response> {
  return s.t.request("/api/automation/v1/practice-topup", { method: "POST", headers: { authorization: `Bearer ${TEST_AUTOMATION_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ apply }) });
}
/** A confirmed test date for Loui with no practice cards yet (what the manual top-up is for). */
export async function bareTest(s: S, title = "Engels song 5", start = "2026-12-20") {
  const loui = (await s.store.resolveGroup("6B"))!;
  const { date } = await s.store.createDate({ title, start, allDay: true, kind: "test", kidId: loui.id, visibility: "cockpit", status: "confirmed" });
  return { date, title };
}
