// HC-51 / HC-52 acceptance helpers (PRD triage-near-duplicates). Public surface only: createTestApp(), the automation API (ADR 0004),
// the src/core store API and the app API under /api/app (review list and accept, runs). Contract details: CONTRACT.md.
import { item, klassenbrief4, setup as triageSetup, civil, SENT_KLASSENBRIEF } from "../hc-phase1-triage/helpers";
import { parent, findKey, num, runsOf } from "../hc-phase1-review-runs/helpers";

export { item, klassenbrief4, civil, SENT_KLASSENBRIEF, findKey, num, runsOf };
export type S = Awaited<ReturnType<typeof triageSetup>> & { me: Awaited<ReturnType<typeof parent>>; k: { loui: string; edial: string } };

export const DAY = "2026-12-07"; // Monday; sent 2026-11-20, so the date is in the future on 2026-11-29

export async function setup(): Promise<S> {
  const s = await triageSetup();
  const me = await parent(s);
  const kids = await s.store.kids();
  const k = { loui: kids.find((x: any) => x.name === "Loui")!.id, edial: kids.find((x: any) => x.name === "Edial")!.id };
  return { ...s, me, k };
}

/** A mail with exactly the given items. No optional parameters: every argument is explicit. */
export const mail = (messageId: string, items: any[], sentAt: string) =>
  ({ messageId, subject: "Klassenbrief", sentAt, proposal: { summary: ["Eerste punt", "Tweede punt", "Derde punt"], items } });
export const SENT = "2026-11-20T08:00:00Z";

/** A test/event proposal. `group` is passed through exactly; `undefined` means "no group at all" (the key is removed from the JSON). */
export const prop = (type: "test" | "date", title: string, when: Record<string, unknown>, group: string | undefined, kind: string | undefined) =>
  item(type, title, when, { group, ...(kind === undefined ? {} : { kind }) });

/** Seeds an existing Date through the store (no practice cards, no source link unless given). */
export async function seedDate(s: S, v: { title: string; start: string; allDay: boolean; kind: string; kidId: string | null; notes: string | null }) {
  const { date } = await s.store.createDate({ title: v.title, start: v.start, allDay: v.allDay, kind: v.kind as any, kidId: v.kidId, visibility: "family", status: "confirmed", ...(v.notes === null ? {} : { notes: v.notes }) } as any);
  return date as any;
}

export const dup = (rows: any[]) => rows.filter((r) => r.reason === "possible_duplicate");
export async function openDup(s: S) { return dup(await s.store.listReviewItems("open")); }
export const cardsOf = (cards: any[], dateId: string) => cards.filter((c) => c.type === "oefenen" && c.test_date_id === dateId);
export const titled = (dates: any[], title: string) => dates.filter((d) => d.title === title);

/** GET /api/app/review entries (array or wrapper). */
export async function queue(s: S): Promise<any[]> {
  const r = await s.me.get("review");
  const b = r.body;
  return Array.isArray(b) ? b : b?.items ?? b?.entries ?? b?.review ?? [];
}
export const decide = (s: S, id: string, decision: "merge" | "apart") => s.me.post(`review/${id}/accept`, { decision });
export const run = async (s: S) => runsOf((await s.me.get("runs")).body)[0];
