// HC-37 acceptance helpers (PRD wallboard-my-week + ADR 0016, which is the public interface). Public surface only: createTestApp(), HTTP,
// the src/core store API, the static wall page. The routes the PRD leaves unnamed (wall week read, tick, print) are named by ADR 0016 and
// live ONLY in the adapters at the bottom.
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
  if (o.done) await s.store.placeCard(card.id, "done", null);
  return card.id as string;
}
export const cardStatus = async (s: S, id: string) => ((await s.store.getCard(id)) as any)?.status as string;

// ------------------------------------------------------------------------------------------------ outbox (weekmail, print)
export const DELIVERY = "t".repeat(52);
/** Items queued in the delivery outbox, without acknowledging them. Claim limit is at most 20 (ADR 0007), so claim in a loop. */
export async function claimMail(s: { t: any }) {
  (s.t.env as any).DELIVERY_TOKEN ??= DELIVERY;
  const out: any[] = [];
  for (let round = 0; round < 25; round++) {
    const r = await s.t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: { authorization: `Bearer ${(s.t.env as any).DELIVERY_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ limit: 20 }) });
    if (r.status !== 200) throw new Error(`outbox claim answered ${r.status}`);
    const items = ((await r.json()) as any).items as any[];
    out.push(...items);
    if (items.length < 20) break;
  }
  return out.filter((i) => i.op === "mail.send").map((i) => i.payload as { to: string; subject: string; text: string; html: string });
}

// ------------------------------------------------------------------------------------------------ ADAPTERS (ADR 0016)
const kidId = (s: S, kid: "Loui" | "Edial") => s.k[kid.toLowerCase() as "loui" | "edial"];
const bearer = (token: string | undefined): Record<string, string> => (token === undefined ? {} : { authorization: `Bearer ${token}` });

/** GET /api/wall/week?kid=<kid id>&week=<any day of the wanted week> with the bearer token (ADR 0016). */
export async function wallWeekRequest(s: S, token: string | undefined, o: { kid: "Loui" | "Edial"; week?: string }): Promise<Response> {
  const q = new URLSearchParams({ kid: kidId(s, o.kid), ...(o.week ? { week: o.week } : {}) });
  return s.t.request(`/api/wall/week?${q}`, { headers: { ...bearer(token), accept: "application/json" } });
}
/**
 * The wall week as the page shows it, composed from the ADR's JSON model ({kid, kids, week{label,isoWeek}, days[{date,note,blocks[{start,end,title,tag}]}],
 * tasks[{id,title,due,done,late}], more, progress{done,total}}): seven strings Ma..Zo, the weektaken text and the whole text. The wording
 * "n / m klaar", "+N meer" and "te laat" is composed here from the data; where the page puts them is a DOM matter (manual, see questions).
 */
export async function wallWeek(s: S, token: string, o: { kid: "Loui" | "Edial"; week?: string }): Promise<{ status: number; all: string; days: string[]; tasks: string; json: any; raw: string }> {
  const res = await wallWeekRequest(s, token, o);
  const raw = await res.text();
  let json: any = null;
  try { json = JSON.parse(raw); } catch { /* not json */ }
  if (res.status !== 200 || !json) return { status: res.status, all: raw, days: [], tasks: "", json, raw };
  const days: string[] = (json.days ?? []).map((d: any) => flat([d.date, d.note ?? "", ...(d.blocks ?? []).map((b: any) => `${b.start && b.end ? `${b.start} - ${b.end}` : (b.start ?? "")} ${b.title} ${b.tag}`)].join(" ")));
  const tasks = flat([...(json.tasks ?? []).map((t: any) => `${t.title}${t.late ? " te laat" : ""}${t.done ? " klaar" : ""}`), json.more > 0 ? `+${json.more} meer` : ""].join(" "));
  const p = json.progress ?? { done: 0, total: 0 };
  const all = flat([json.kid?.name ?? "", json.week?.label ?? "", `Week ${json.week?.isoWeek ?? ""}`, ...days, tasks, `${p.done} / ${p.total} klaar`].join(" "));
  return { status: res.status, all, days, tasks, json, raw };
}
/** POST /api/wall/cards/:id/done {"done": boolean} (ADR 0016). `extra` fields are added to the body, `headers` to the request. */
export async function wallTick(s: S, token: string | undefined, cardId: string, done: boolean, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): Promise<Response> {
  return s.t.request(`/api/wall/cards/${encodeURIComponent(cardId)}/done`, { method: "POST", headers: { ...bearer(token), "content-type": "application/json", ...headers }, body: JSON.stringify({ done, ...extra }) });
}
/** The "Print beide" page: GET /api/app/my-week/print?kid=both&week=<day> (ADR 0016), with the given headers. */
export async function printBothRequest(s: S, headers: Record<string, string>, week = "2026-12-02"): Promise<Response> {
  return s.t.request(`/api/app/my-week/print?kid=both&week=${week}`, { headers });
}
/** One kid's A4 page: GET /api/app/my-week/print?kid=<kid id>&week=<day>. */
export async function printKidRequest(s: S, kid: "Loui" | "Edial", headers: Record<string, string>, week = "2026-12-02"): Promise<Response> {
  return s.t.request(`/api/app/my-week/print?kid=${kidId(s, kid)}&week=${week}`, { headers });
}

// ------------------------------------------------------------------------------------------------ html helpers
const VOID = new Set(["input", "br", "img", "meta", "link", "hr", "col", "area", "base", "source", "wbr"]);
/** A box in a task row: an input checkbox, a ballot glyph, or an element whose class says box/check. Implementation-agnostic on purpose. */
export const BOX = /<input[^>]*checkbox[^>]*>|[\u2610\u2611\u2612\u25A1\u25A0]|class\s*=\s*["'][^"']*\b(box|checkbox|check|tick)\b/i;
/** The box looks ticked: checked attribute, aria-checked true, a tick glyph, a done/ticked class or a strike-through. */
export const TICKED = /(?<![\w-])checked(?!\s*=\s*["']?false)|aria-checked\s*=\s*["']?true|[\u2611\u2612\u2713\u2714]|\b(done|ticked|is-done)\b|line-through/i;
/**
 * The enclosing row (task row/tile/card) of a title in rendered html: the deepest element whose text contains the title (whitespace
 * normalised, so a title split over several text nodes is fine), widened until it holds a box. "" when there is none.
 */
export function rowOf(html: string, title: string): string {
  const body = html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/gi, (m) => " ".repeat(m.length));
  type N = { tag: string; start: number; end: number; parent: number };
  const nodes: N[] = [];
  const stack: number[] = [];
  for (const m of body.matchAll(/<(\/?)([a-zA-Z][\w-]*)[^>]*?(\/?)>/g)) {
    const tag = m[2]!.toLowerCase();
    if (m[1]) {
      for (let k = stack.length - 1; k >= 0; k--) if (nodes[stack[k]!]!.tag === tag) { nodes[stack[k]!]!.end = m.index! + m[0].length; stack.length = k; break; }
    } else {
      nodes.push({ tag, start: m.index!, end: VOID.has(tag) || m[3] ? m.index! + m[0].length : body.length, parent: stack.length ? stack[stack.length - 1]! : -1 });
      if (!VOID.has(tag) && !m[3]) stack.push(nodes.length - 1);
    }
  }
  const text = (n: N) => flat(strip(html.slice(n.start, n.end)));
  let best = -1;
  nodes.forEach((n, i) => { if (!VOID.has(n.tag) && text(n).includes(title) && (best < 0 || n.end - n.start <= nodes[best]!.end - nodes[best]!.start)) best = i; });
  for (let i = best; i >= 0; i = nodes[i]!.parent) if (BOX.test(html.slice(nodes[i]!.start, nodes[i]!.end))) return html.slice(nodes[i]!.start, nodes[i]!.end);
  return "";
}
/** The kid sections of the print page (ADR 0016: one section.kid per kid). */
export const kidSections = (html: string) => html.split(/(?=<section\b[^>]*\bclass\s*=\s*["'][^"']*\bkid\b)/i).slice(1);
