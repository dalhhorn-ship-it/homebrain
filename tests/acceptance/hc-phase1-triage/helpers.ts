// Helpers for hc-phase1-triage acceptance tests. Public surface only: createTestApp(), the automation HTTP API
// (ADR 0004 "Triage runner contract") and the src/core store API. Fixtures are synthetic, anonymised ("Kind A").
import { TEST_AUTOMATION_TOKEN, createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

export { createTestApp };
export const SCHOOL = "school@example.test";
export const SENT_KLASSENBRIEF = "2026-09-18T06:00:00Z"; // Friday 18-09-2026
export const PROCESSING = "2026-11-29T10:00:00+01:00";

export type Mail = { messageId: string; from?: string; subject?: string; sentAt?: string; proposal: any };

export const item = (type: string, title: string, when: any, extra: any = {}) => ({ type, title, when, group: "6B", confidence: 0.9, ...extra });

/** Hand-built replay of the model proposal for the anonymised Klassenbrief 4 (sent 18-09-2026). */
export function klassenbrief4(): Mail {
  return {
    messageId: "klassenbrief-4",
    from: SCHOOL,
    subject: "Klassenbrief 4",
    sentAt: SENT_KLASSENBRIEF,
    proposal: {
      summary: [
        "Er zijn deze periode meerdere toetsen gepland voor groep 6B.",
        "Op 7 december is er een toets Topografie Groningen.",
        "Op 16 december is er een toets Engels song 5.",
        "Maandag is het superheldendag en volgende week komt er een schrijver op bezoek.",
      ],
      items: [
        item("test", "Spelling toets", { day: 2, month: 10 }),
        item("test", "Rekentoets", { day: 5, month: 10 }),
        item("test", "Begrijpend lezen toets", { day: 30, month: 10 }),
        item("test", "Topografie Europa", { day: 9, month: 11 }),
        item("test", "Engels woordjes", { day: 20, month: 11 }),
        item("test", "Topografie Groningen", { day: 7, month: 12 }),
        item("test", "Engels song 5", { day: 16, month: 12 }),
        item("date", "Voorstelling groep 6B", { day: 16, month: 11 }, { kind: "event" }),
        item("date", "Superheldendag", { weekday: "monday" }, { kind: "event" }),
        item("date", "Bezoek schrijver", { relative: "next_week" }, { kind: "event" }),
      ],
    },
  };
}

export async function setup(now = PROCESSING, env: Record<string, string> = {}) {
  const t = createTestApp({ now, env: env as any });
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const call = (method: string, path: string, body?: unknown) =>
    t.request(`/api/automation/v1${path}`, {
      method,
      headers: { authorization: `Bearer ${TEST_AUTOMATION_TOKEN}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const json = async (res: Response) => { try { return await res.clone().json(); } catch { return null; } };

  async function startRun(automation = "triage") {
    const res = await call("POST", "/runs", { automation });
    const body: any = await json(res);
    return { res, runId: body?.runId as string, limit: body?.limit as number };
  }
  async function postMail(runId: string, m: Mail) {
    const res = await call("POST", `/runs/${runId}/mails`, { messageId: m.messageId, from: m.from ?? SCHOOL, subject: m.subject ?? "Nieuwsbrief", sentAt: m.sentAt ?? SENT_KLASSENBRIEF, proposal: m.proposal });
    return { res, status: res.status, body: await json(res) };
  }
  async function finish(runId: string, leftOver = 0) {
    const res = await call("POST", `/runs/${runId}/finish`, { tokensIn: 100, tokensOut: 50, leftOver });
    return { res, body: await json(res) };
  }
  /** One complete runner pass: start, skip already-processed ids (processed-check), post the rest, finish. */
  async function runTriage(mails: Mail[]) {
    const { runId } = await startRun();
    const chk: any = await json(await call("POST", "/processed-check", { messageIds: mails.map((m) => m.messageId) }));
    const done = new Set<string>(chk?.processed ?? []);
    const posts = [];
    let left = 0;
    for (const m of mails) {
      if (done.has(m.messageId)) continue;
      const p = await postMail(runId, m);
      if (p.status === 409) left++; else posts.push(p);
    }
    const fin = await finish(runId, left);
    return { runId, posts, finish: fin, left };
  }
  const snapshot = async () => ({
    dates: await store.listDates(),
    cards: await store.listCards(),
    review: await store.listReviewItems(),
  });
  /** Summaries as a signed-in parent reads them: GET /api/app/views/news (HC-9 views API). */
  async function news(): Promise<{ id: string; text: string }[]> {
    const cookie = await signIn(t, "parent-a@example.test");
    const res = await t.request("/api/app/views/news", { headers: { cookie } });
    const body: any = await json(res);
    return body?.news ?? [];
  }
  return { t, store, news, call, json, startRun, postMail, finish, runTriage, snapshot };
}

/** A count that the API may report either as a number or as a list. */
export const n = (x: unknown): number => (Array.isArray(x) ? x.length : typeof x === "number" ? x : 0);

/** All text the run produced for a reader: summaries from the news view plus API response bodies. */
export async function summaryTexts(s: { news: () => Promise<{ text: string }[]> }, bodies: unknown[]): Promise<string[]> {
  const out: string[] = (await s.news()).map((x) => x.text);
  const walk = (x: unknown) => {
    if (typeof x === "string") out.push(x);
    else if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === "object") Object.values(x).forEach(walk);
  };
  bodies.forEach(walk);
  return out;
}

export const civil = (d: { start: string }) => d.start.slice(0, 10);
