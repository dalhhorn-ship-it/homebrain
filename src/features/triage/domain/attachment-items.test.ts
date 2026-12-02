// HC-56: proposal fields for attachments (cap, printed, source label), run report counts, SQL text as plain data.
import { describe, expect, it } from "vitest";
import { createReviewService } from "../../review/domain/review";
import { createStore } from "../../../core/store";
import { fixedClock } from "../../../platform/clock";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import { createProcessedStore } from "../store";
import { finishRun, startRun, submitMail } from "./triage";

async function run() {
  const db = new NodeSqliteDb();
  applyMigrations(db);
  const clock = fixedClock("2026-11-29T10:00:00Z");
  const store = createStore(db, clock);
  const deps = { db, store, processed: createProcessedStore(db), clock, allowlist: "school@example.test" };
  const { runId } = await startRun(store, "triage");
  return { db, store, deps, runId };
}
type S = Awaited<ReturnType<typeof run>>;
const mail = (id: string, over: Record<string, unknown> = {}, items: unknown[] = []) => ({
  messageId: id, from: "school@example.test", subject: "x", sentAt: "2026-11-20T08:00:00Z",
  proposal: { summary: items.length ? ["a", "b", "c"] : [], items }, ...over,
});
const item = (title: string, extra: Record<string, unknown> = {}) => ({ type: "test", title, when: { day: 3, month: 12 }, confidence: 0.9, ...extra });
const att = (title: string, extra: Record<string, unknown> = {}) => item(title, { attachment: "brief.pdf", ...extra });
const post = (s: S, id: string, items: unknown[], over: Record<string, unknown> = {}) => submitMail(s.deps, s.runId, mail(id, over, items));
const counts = async (s: S) => (await s.store.getRunReport(s.runId))!.counts;

describe("HC-56 attachments in a proposal", () => {
  it("caps an attachment item below 0.7: Review with the source label; printed:true files it directly", async () => {
    const s = await run();
    const r = await post(s, "a1", [att("Toets A", { confidence: 0.95 })]);
    expect(r).toMatchObject({ kind: "ok", body: { created: { dates: 1 }, review: 1 } });
    const [d] = await s.store.listDates();
    expect(d!.confidence).toBe(0.69);
    const items = await s.store.listReviewItems("open");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ reason: "low_confidence", target_id: d!.id });
    expect(JSON.parse(items[0]!.payload!)).toEqual({ source: "bijlage: brief.pdf" });
    const entries = await createReviewService(s.store, s.db, () => "2026-11-29T10:00:00Z").list();
    expect(entries.map((e) => e.source)).toEqual(["bijlage: brief.pdf"]);
    const p = await run();
    await post(p, "a2", [att("Toets B", { confidence: 0.95, printed: true })]);
    expect((await p.store.listDates())[0]!.confidence).toBe(0.95);
    expect(await p.store.listReviewItems("open")).toHaveLength(0);
  });

  it("leaves a body item untouched, lower confidence stays, the name is sanitised and cut at 80", async () => {
    const s = await run();
    const long = `x\u0000‮${"n".repeat(100)}`;
    await post(s, "a3", [item("Toets C", { confidence: 0.95 }), att("Toets D", { confidence: 0.4, attachment: long })]);
    const dates = await s.store.listDates();
    expect(dates.find((d) => d.title === "Toets C")!.confidence).toBe(0.95);
    expect(dates.find((d) => d.title === "Toets D")!.confidence).toBe(0.4);
    const sources = (await s.store.listReviewItems("open")).map((i) => JSON.parse(i.payload!).source as string);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toBe(`bijlage: x ${"n".repeat(78)}`);
  });

  it("refuses printed:false, an empty name and unknown fields", async () => {
    const s = await run();
    const bad = [att("T", { printed: false }), att("T", { attachment: "  \u0001 " }), att("T", { bogus: 1 })];
    for (const [i, b] of bad.entries()) expect(await post(s, `b${i}`, [b])).toMatchObject({ kind: "invalid" });
  });

  it("adds the attachment counts to the run report and stays ok", async () => {
    const s = await run();
    await post(s, "c1", [], { attachments: { read: 2, skipped: { too_large: 1, encrypted: 1 } } });
    await post(s, "c2", [], { attachments: { read: 1, skipped: { over_cap: 3, unreadable: 1 } } });
    await post(s, "c1", [], { attachments: { read: 5, skipped: {} } }); // already processed: not counted
    await post(s, "c3", []); // no attachments field: no change
    expect(await counts(s)).toMatchObject({ attRead: 3, attSkipped: 6, attTooLarge: 1, attEncrypted: 1, attOverCap: 3, attUnreadable: 1, attUnsupportedType: 0, attOverPageLimit: 0 });
    await finishRun(s.store, s.deps.clock, s.runId, { tokensIn: 0, tokensOut: 0, leftOver: 0 });
    expect((await s.store.getRunReport(s.runId))!.status).toBe("ok");
  });

  it("refuses more than 5 read, an unknown code, counts above 20 and extra keys", async () => {
    const s = await run();
    const bad = [{ read: 6, skipped: {} }, { read: 1, skipped: { weird: 1 } }, { read: 1, skipped: { too_large: 21 } }, { read: 1, extra: 1 }];
    for (const [i, a] of bad.entries()) expect(await post(s, `d${i}`, [], { attachments: a })).toMatchObject({ kind: "invalid" });
  });

  it("stores an SQL payload as plain text; every table survives", async () => {
    const s = await run();
    const evil = "'); DROP TABLE dates; --";
    await post(s, "e1", [att(evil, { attachment: evil })]);
    expect((await s.store.listDates()).filter((d) => d.title === evil)).toHaveLength(1);
    expect(await s.store.listReviewItems("open")).toHaveLength(1);
    expect((await s.db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'dates'").first<{ n: number }>())!.n).toBe(1);
  });
});
