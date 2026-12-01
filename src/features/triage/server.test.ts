import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp, TEST_AUTOMATION_TOKEN } from "../../platform/testing";

const fx = (n: string) => JSON.parse(readFileSync(join(__dirname, "fixtures", n), "utf8"));
const auth = { Authorization: `Bearer ${TEST_AUTOMATION_TOKEN}`, "Content-Type": "application/json" };

function setup() {
  const t = createTestApp({ now: "2026-11-29T10:00:00Z" });
  const post = (path: string, body: unknown, headers: Record<string, string> = auth) =>
    t.request(`/api/automation/v1${path}`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
  return { ...t, post, store: createStore(t.db, t.clock) };
}

describe("triage automation API", () => {
  it("needs the bearer token", async () => {
    const { post } = setup();
    expect((await post("/runs", { automation: "triage" }, {})).status).toBe(401);
    expect((await post("/runs", { automation: "triage" }, { Authorization: "Bearer wrong" })).status).toBe(401);
  });

  it("runs the whole contract: start, processed-check, mail, errors, finish", async () => {
    const { post, store } = setup();
    const start = await post("/runs", { automation: "triage" });
    expect(start.status).toBe(201);
    const { runId, limit } = await start.json() as { runId: string; limit: number };
    expect(limit).toBe(30);
    expect(await (await post("/processed-check", { messageIds: ["kb4-fixture"] })).json()).toEqual({ processed: [] });

    const res = await post(`/runs/${runId}/mails`, fx("klassenbrief-4.proposal.json"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ outcome: "processed", created: { dates: 2, cards: 6 }, dropped: 8, review: 0, duplicates: 0 });
    expect(await (await post("/processed-check", { messageIds: ["kb4-fixture", "x"] })).json()).toEqual({ processed: ["kb4-fixture"] });
    expect((await (await post(`/runs/${runId}/mails`, fx("klassenbrief-4.proposal.json"))).json() as { outcome: string }).outcome).toBe("already_processed");

    expect((await post(`/runs/${runId}/errors`, { messageId: "m9", code: "parse_failed" })).status).toBe(200);
    expect((await post(`/runs/${runId}/errors`, { messageId: "drive:f1@2026-11-28T09:00:00Z", code: "drive_skipped" })).status).toBe(200);
    const fin = await post(`/runs/${runId}/finish`, { tokensIn: 100, tokensOut: 20, leftOver: 0 });
    expect(await fin.json()).toMatchObject({ status: "partial", counts: { mails: 1, dates: 2, cards: 6, dropped: 8, leftOver: 0 } });
    const report = await store.getRunReport(runId);
    expect(report).toMatchObject({ automation: "triage", tokens_in: 100, tokens_out: 20, errors: ["m9:parse_failed", "drive:f1@2026-11-28T09:00:00Z:drive_skipped"] });
    expect((await store.listDates())).toHaveLength(2);
  });

  it("answers 409 past the 30-mail limit, 404 for unknown runs, 400 for bad input", async () => {
    const { post } = setup();
    const { runId } = await (await post("/runs", { automation: "triage" })).json() as { runId: string };
    const m = (id: string) => ({ messageId: id, from: "school@example.test", subject: "", sentAt: "2026-11-20T08:00:00Z", proposal: { summary: [], items: [] } });
    for (let i = 0; i < 30; i++) expect((await post(`/runs/${runId}/mails`, m(`m${i}`))).status).toBe(200);
    expect((await post(`/runs/${runId}/mails`, m("m30"))).status).toBe(409);
    expect((await post(`/runs/nope/mails`, m("z"))).status).toBe(404);
    expect((await post(`/runs/nope/errors`, { messageId: "z", code: "x" })).status).toBe(404);
    expect((await post(`/runs/nope/finish`, { tokensIn: 0, tokensOut: 0, leftOver: 0 })).status).toBe(404);
    expect((await post(`/runs/${runId}/mails`, { junk: true })).status).toBe(400);
    expect((await post(`/runs/${runId}/mails`, "{not json")).status).toBe(400);
    expect((await post(`/runs/${runId}/mails`, "x".repeat(200_000))).status).toBe(400);
    expect((await post(`/runs/${runId}/mails`, JSON.stringify({ pad: "é".repeat(60_000) }))).status).toBe(400); // under 100k chars, over 100k bytes
    expect((await post("/runs", { automation: "other" })).status).toBe(400);
    expect((await post("/processed-check", { messageIds: "no" })).status).toBe(400);
    expect((await post(`/runs/${runId}/errors`, { messageId: "z", code: "Has Spaces" })).status).toBe(400);
    expect((await post(`/runs/${runId}/finish`, { tokensIn: -1, tokensOut: 0, leftOver: 0 })).status).toBe(400);
  });

  it("never returns family data: the mail response carries counts only", async () => {
    const { post } = setup();
    const { runId } = await (await post("/runs", { automation: "triage" })).json() as { runId: string };
    const text = await (await post(`/runs/${runId}/mails`, fx("injection.proposal.json"))).text();
    expect(text).not.toMatch(/Sinterklaas|surprise/);
  });
});

describe("practice top-up (HC-36)", () => {
  async function seed() {
    const t = setup();
    const d = (await t.store.createDate({ title: "Rekenen", start: "2026-12-20", allDay: true, kind: "test", kidId: "loui", status: "confirmed" })).date;
    const one = (await t.store.createCard({ title: "Oefenen: Rekenen", type: "oefenen", due: "2026-12-05", kidId: "loui", testDateId: d.id, systemKey: "x1" })).card;
    await t.store.placeCard(one.id, "done", null);
    return { ...t, d, one };
  }
  it("needs the bearer token", async () => {
    const { post } = setup();
    expect((await post("/practice-topup", {}, {})).status).toBe(401);
  });
  it("is a dry run unless apply is true; tops up to three, never touches done cards, and is idempotent", async () => {
    const { post, store, d, one } = await seed();
    expect(await (await post("/practice-topup", {})).json()).toEqual({ tests: 1, toppedUp: 1, cardsCreated: 2, applied: false });
    expect(await store.listCards()).toHaveLength(1);
    expect(await (await post("/practice-topup", { apply: true })).json()).toMatchObject({ cardsCreated: 2, applied: true });
    const cards = (await store.listCards()).filter((c) => c.test_date_id === d.id);
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.due).sort()).toEqual(["2026-12-05", "2026-12-10", "2026-12-15"]);
    expect((await store.getCard(one.id))).toMatchObject({ status: "done", due: "2026-12-05" });
    expect(await (await post("/practice-topup", { apply: true })).json()).toMatchObject({ toppedUp: 0, cardsCreated: 0 });
    expect(await store.listCards()).toHaveLength(3);
    expect((await post("/practice-topup", { apply: "yes" })).status).toBe(400);
  });
  it("reads a timed test on its Amsterdam day (00:30 local is still the previous UTC day) and counts only what was created", async () => {
    const t = setup();
    await t.store.createDate({ title: "Rekenen", start: "2026-12-19T23:30:00Z", allDay: false, kind: "test", kidId: "loui", status: "confirmed" });
    expect(await (await t.post("/practice-topup", { apply: true })).json()).toMatchObject({ tests: 1, toppedUp: 1, cardsCreated: 3 });
    const dues = (await t.store.listCards()).map((c) => c.due).sort();
    expect(dues).toEqual(["2026-12-10", "2026-12-15", "2026-12-19"]); // a UTC-day read would take 2026-12-19 as the test day and end on 12-18
    expect(await (await t.post("/practice-topup", {})).json()).toMatchObject({ toppedUp: 0, cardsCreated: 0 });
  });

  it("HC-51: Kanban switches off skip practice cards, taken and meenemen; the test date stays; top-up creates none", async () => {
    const { post, db, store } = setup();
    for (const k of ["oefenen", "taak", "meenemen"]) await db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_at) VALUES ('kanban', ?, 0, 'x')").bind(k).run();
    const { runId } = await (await post("/runs", { automation: "triage" })).json() as { runId: string };
    const mail = { ...fx("klassenbrief-4.proposal.json"), messageId: "hc51", proposal: { group: "Groep 6B", summary: ["a", "b", "c"], items: [
      { type: "test", title: "Rekenen", when: { day: 20, month: 12 }, confidence: 0.95 },
      { type: "card", title: "Formulier inleveren", when: { day: 10, month: 12 }, confidence: 0.9 },
      { type: "bring", title: "Gymspullen", when: { day: 11, month: 12 }, confidence: 0.9 },
    ] } };
    const body = await (await post(`/runs/${runId}/mails`, mail)).json() as any;
    expect(body, JSON.stringify(body)).toMatchObject({ skippedBySetting: 5 });
    expect(body.skippedNote).toBe("5 overgeslagen door instelling");
    expect((await store.listDates()).some((d) => d.title === "Rekenen" && d.kind === "test")).toBe(true);
    expect(await store.listCards()).toHaveLength(0);
    const fin = await (await post(`/runs/${runId}/finish`, { tokensIn: 1, tokensOut: 1, leftOver: 0 })).json() as any;
    expect(fin.skippedNote).toBe("5 overgeslagen door instelling");
    expect(await (await post("/practice-topup", { apply: true })).json()).toMatchObject({ cardsCreated: 0 });
    expect(await store.listCards()).toHaveLength(0);
  });
});
