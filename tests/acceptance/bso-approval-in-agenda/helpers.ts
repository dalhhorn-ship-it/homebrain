// Helpers for the HC-51 acceptance suite (PRD bso-approval-in-agenda). Public surface only: the automation triage API (via
// hc-phase1-triage/helpers), the store API, GET /api/app/views/*, POST /api/app/review/:id/accept and the NEW date routes
// POST /api/app/dates/:id/approve and /unapprove (names chosen by the test writer, see CONTRACT in README.md).
import { item, setup as triageSetup } from "../hc-phase1-triage/helpers";
import { signIn } from "../hc-phase1-foundation/helpers";

export { item };
export const NOW = "2026-11-29T10:00:00+01:00";
export const PARENT = "parent-a@example.test";
export const TITLE = "Extra BSO-opvang Edial";
export const DAY = "2026-12-21";
const WHEN = { day: 21, month: 12, year: 2026 };

export async function setup() {
  const s = await triageSetup(NOW);
  const kids = await s.store.kids();
  const edial = kids.find((k: any) => k.name === "Edial")!.id as string;
  const cookie = await signIn(s.t, PARENT);
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const app = async (method: string, path: string, body?: unknown) => {
    const res = await s.t.request(`/api/app/${path}`, { method, headers: hdr, body: body === undefined ? undefined : JSON.stringify(body) });
    let json: any = null; try { json = await res.clone().json(); } catch { /* no body */ }
    return { status: res.status, body: json };
  };
  /** The proposed request Date of the PRD (21 dec, Edial). */
  const seed = async (o: { title?: string; status?: "proposed" | "confirmed" | "rejected" } = {}) =>
    (await s.store.createDate({ title: o.title ?? TITLE, start: DAY, allDay: true, kind: "event", kidId: edial, visibility: "family", status: o.status ?? "proposed" })).date;
  const approved = (title: string, confidence: number) =>
    item("change", title, WHEN, { kind: "event", group: "1/2B", confidence, change: { action: "approved" } });
  const mail = (messageId: string, title: string, confidence: number) => ({
    messageId, sentAt: "2026-11-28T08:00:00Z", subject: "Re: Aanvraag extra opvang",
    proposal: { summary: ["De BSO heeft de aanvraag goedgekeurd.", "Het gaat om 21 december.", "Geen verdere actie nodig."], items: [approved(title, confidence)] },
  });
  /** Dates as the signed-in parent reads them (calendar view). */
  const calendar = async (): Promise<any[]> => (await app("GET", "views/calendar")).body?.dates ?? [];
  const viewOf = async (id: string) => (await calendar()).find((d) => d.id === id);
  const open = async () => s.store.listReviewItems("open");
  return { ...s, edial, cookie, hdr, app, seed, mail, approved, calendar, viewOf, open };
}
export type S = Awaited<ReturnType<typeof setup>>;

/** All views JSON for the UI fixtures (what the browser would poll). */
export async function viewsJson(s: S): Promise<Record<string, any>> {
  const out: Record<string, any> = {};
  for (const v of ["overview", "tasks", "calendar", "tests", "news"]) out[v] = (await s.app("GET", `views/${v}`)).body;
  return out;
}
