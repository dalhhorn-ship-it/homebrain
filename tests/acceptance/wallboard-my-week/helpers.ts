// HC-37 acceptance helpers (PRD wallboard-my-week). Public surface only: createTestApp(), HTTP, the src/core store API, the static
// wall page. The PRD names: /wall#t=<token>, POST|DELETE /api/app/wall/link (existing), the existing print page, the job name
// `weekmail` (PAUSED value) and all Dutch labels. It does NOT name the wall's week read route, the tick route, their parameters or
// response shape, nor the print-both parameter. Those live ONLY in the three adapter functions at the bottom, which throw
// NOT_NAMED until the coordinator completes them from ADR 0016 (see manifest questions). Every other test body is final.
import { readFileSync } from "node:fs";
import { setup as baseSetup, strip, type S as Base } from "../calendar-recurring-maillinks/helpers";

export { strip };
export const NOW = "2026-12-02T10:00:00+01:00"; // Wednesday; shown week = Mon 30 Nov - Sun 6 Dec 2026 (ISO week 49)
export const NEXT_WEEK = "2026-12-09"; // a day in Mon 7 - Sun 13 Dec (ISO week 50)
export const DAY_NAMES = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"] as const;

export async function setup(now = NOW) {
  const s = await baseSetup(now);
  const link = async () => {
    const res = await s.t.request("/api/app/wall/link", { method: "POST", headers: s.hdr, body: JSON.stringify({}) });
    const body: any = await res.json().catch(() => ({}));
    return { status: res.status, body, token: String(body.token ?? "") };
  };
  const revoke = () => s.t.request("/api/app/wall/link", { method: "DELETE", headers: s.hdr });
  return { ...s, link, revoke };
}
export type S = Awaited<ReturnType<typeof setup>>;

/** Wall page source: the html plus the scripts and stylesheets it references (inline or sibling files). */
export function wallSource(): string {
  const html = readFileSync("public/wall.html", "utf8");
  const refs = [...html.matchAll(/<(?:script|link)[^>]*\s(?:src|href)="\/?([^"?#]+)"/g)].map((m) => m[1]!).filter((f) => !/^https?:/.test(f));
  return [html, ...refs.map((f) => { try { return readFileSync(`public/${f.replace(/^public\//, "")}`, "utf8"); } catch { return ""; } })].join("\n");
}
export const flat = (text: string) => text.replace(/\s+/g, " ");

// ------------------------------------------------------------------------------------------------ seeding
export const date = (s: S, title: string, start: string, kind: any, extra: any = {}) =>
  s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...extra });
export type TaskType = "taak" | "oefenen" | "meenemen";
export async function task(s: S, title: string, kid: "loui" | "edial" | null, due: string, o: { type?: TaskType; done?: boolean; owner?: string } = {}) {
  const { card } = await s.store.createCard({ title, type: o.type ?? "taak", kidId: kid ? s.k[kid] : null, due, owner: o.owner } as any);
  if (o.done) await s.store.updateCard(card.id, { status: "done" } as any);
  return card.id as string;
}
export const cardStatus = async (s: S, id: string) => ((await s.store.getCard(id)) as any)?.status as string;

// ------------------------------------------------------------------------------------------------ outbox (weekmail, print)
export const DELIVERY = "t".repeat(52);
/** Items queued in the delivery outbox, without acknowledging them. */
export async function claimMail(s: { t: any }) {
  (s.t.env as any).DELIVERY_TOKEN ??= DELIVERY;
  const r = await s.t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: { authorization: `Bearer ${(s.t.env as any).DELIVERY_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ limit: 50 }) });
  if (r.status !== 200) throw new Error(`outbox claim answered ${r.status}`);
  return (((await r.json()) as any).items as any[]).filter((i) => i.op === "mail.send").map((i) => i.payload as { to: string; subject: string; text: string; html: string });
}

// ------------------------------------------------------------------------------------------------ ADAPTERS (to complete from ADR 0016)
const NOT_NAMED = (what: string) => new Error(`${what} is not named in the PRD; complete this adapter from ADR 0016 (manifest question)`);

/** GET of the wall week for one kid and week, with the bearer token. `week` is any day of the wanted week (YYYY-MM-DD). */
export async function wallWeekRequest(_s: S, _token: string | undefined, _o: { kid: "Loui" | "Edial"; week?: string }): Promise<Response> {
  throw NOT_NAMED("the wall week read route and its kid/week parameters");
}
/** The wall week as seven strings Ma..Zo (text of each day column), the weektaken text and the whole text. */
export async function wallWeek(s: S, token: string, o: { kid: "Loui" | "Edial"; week?: string }): Promise<{ status: number; all: string; days: string[]; tasks: string }> {
  const res = await wallWeekRequest(s, token, o);
  throw NOT_NAMED(`the wall week response shape (status ${res.status}: day columns and the weektaken block)`);
}
/** Tick (done=true) or untick (done=false) one card with the bearer token. */
export async function wallTick(_s: S, _token: string | undefined, _cardId: string, _done: boolean, _extra: Record<string, unknown> = {}): Promise<Response> {
  throw NOT_NAMED("the wall tick/untick route and body");
}
/** The "Print beide" page (both kids, one A4 page each) as html, requested with the given headers. */
export async function printBothRequest(_s: S, _headers: Record<string, string>): Promise<Response> {
  throw NOT_NAMED("the 'Print beide' route/parameter");
}
