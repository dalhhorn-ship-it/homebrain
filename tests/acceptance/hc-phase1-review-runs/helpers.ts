// Helpers for hc-phase1-review-runs acceptance tests (HC-8 review queue, HC-8b run reports).
// Public surface only: createTestApp(), automation API (ADR 0004), store API, and the app API under /api/app/*.
// Documented routes (HC-8/HC-8b): GET review, review/count, review/discarded, POST review/:id/accept {edit?} and /discard, GET runs, runs/watch, plus views/overview for the badge. Paths are relative to /api/app/.
import { item, setup } from "../hc-phase1-triage/helpers";
import { signIn } from "../hc-phase1-foundation/helpers";

export { item, setup };
export const PARENT = "parent-a@example.test";

export async function parent(s: Awaited<ReturnType<typeof setup>>) {
  const cookie = await signIn(s.t, PARENT);
  const get = async (path: string) => { const r = await s.t.request(`/api/app/${path}`, { headers: { cookie } }); return { status: r.status, body: (await s.json(r)) as any }; };
  const post = async (path: string, body: unknown = {}) => {
    const r = await s.t.request(`/api/app/${path}`, { method: "POST", headers: { cookie, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await s.json(r) };
  };
  return { get, post };
}

/** First value stored under a key matching `re`, searched depth first. */
export function findKey(x: any, re: RegExp): any {
  if (Array.isArray(x)) { for (const v of x) { const r = findKey(v, re); if (r !== undefined) return r; } return undefined; }
  if (x && typeof x === "object") {
    for (const [k, v] of Object.entries(x)) if (re.test(k)) return v;
    for (const v of Object.values(x)) { const r = findKey(v, re); if (r !== undefined) return r; }
  }
  return undefined;
}
export const num = (x: unknown): number => (Array.isArray(x) ? x.length : typeof x === "number" ? x : x && typeof x === "object" ? Object.values(x).reduce<number>((a, v) => a + num(v), 0) : 0);

export const runsOf = (body: any): any[] => (Array.isArray(body) ? body : body?.runs ?? []);
export const mail = (id: string, items: any[], sentAt = "2026-11-20T08:00:00Z", subject = "Nieuwsbrief") =>
  ({ messageId: id, subject, sentAt, proposal: { summary: ["Eerste punt", "Tweede punt", "Derde punt"], items } });

/** A triage mail that yields exactly one open review item (low confidence, group 6B). */
export const unsureStudiedag = () => mail("unsure-1", [item("date", "Studiedag, jaar onduidelijk", { day: 12, month: 1 }, { kind: "study_day", confidence: 0.5 })], "2026-11-20T08:00:00Z", "Studiedag in januari");
/** A triage mail whose item has no kid (unmapped group): goes to review. */
export const kidless = () => mail("kidless-1", [item("date", "Schoolreisje", { day: 10, month: 12, year: 2026 }, { kind: "event", group: "Groep 9Z" })], "2026-11-20T08:00:00Z", "Schoolreisje");
