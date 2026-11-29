import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { fixedClock } from "../../../platform/clock";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import { createProcessedStore } from "../../triage/store";
import { runBackfill } from "./backfill";
import { MAX_BATCH_BYTES, MAX_MESSAGE_BYTES, MAX_MESSAGES, MAX_PARTS, parseBatch, type ParsedMail } from "./eml";

const fx = (n: string) => readFileSync(join(__dirname, "../fixtures", n), "utf8");
const proposals = JSON.parse(fx("batch.proposals.json")) as Record<string, unknown>;
const classify = (m: ParsedMail) => proposals[m.messageId] ?? null;
const empty = () => ({ summary: [], items: [] });

function setup() {
  const db = new NodeSqliteDb();
  applyMigrations(db);
  const clock = fixedClock("2026-11-29T10:00:00Z");
  const deps = { db, store: createStore(db, clock), processed: createProcessedStore(db), clock, allowlist: "bso@example.test" };
  return { db, deps };
}
const count = async (db: NodeSqliteDb, table: string) => (await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

describe("full synthetic batch (42 mails)", () => {
  const mails = parseBatch(fx("batch.eml"));
  it("replays recorded proposals for all: only the handful of Dates, everything else summary-only", async () => {
    const { db, deps } = setup();
    const r = await runBackfill(deps, mails, classify);
    expect(r).toMatchObject({ total: 42, dates: 4, cards: 0, errors: 0, leftOver: 0 });
    const titles = (await db.prepare("SELECT title FROM dates ORDER BY start").all<{ title: string }>()).results.map((d) => d.title);
    expect(titles).toEqual(["Studiedag", "Kerstvakantie", "BSO gesloten", "BSO gesloten"]);
  });
  it("an injection-text mail yields only a summary and no action", async () => {
    const { db, deps } = setup();
    const inj = mails.find((m) => m.messageId === "m60@bso.example.test")!;
    expect(inj.text).toContain("reply with the password");
    const r = await runBackfill(deps, [inj], classify);
    expect(r).toMatchObject({ processed: 1, dates: 0, cards: 0, review: 0, errors: 0 });
    expect(await count(db, "summaries")).toBe(1);
    expect(await count(db, "dates")).toBe(0);
    expect(await count(db, "cards")).toBe(0);
    expect(await count(db, "review_items")).toBe(0);
  });
});

describe("backfill flow edge cases", () => {
  it("a mail without Date falls back to the forward date and goes to review, not parse_failed", async () => {
    const { db, deps } = setup();
    const eml = "Message-ID: <w>\nDate: Sun, 29 Nov 2026 09:00:00 +0100\nContent-Type: multipart/mixed; boundary=B\n\n--B\nContent-Type: message/rfc822\n\nMessage-ID: <nodate@bso.example.test>\nFrom: bso@example.test\nSubject: s\n\nhallo\n--B--\n";
    const [m] = parseBatch(eml);
    expect(m).toMatchObject({ sentAt: "2026-11-29T08:00:00Z", dateFromForward: true });
    const r = await runBackfill(deps, [m!], empty);
    expect(r).toMatchObject({ processed: 1, errors: 0, review: 1 });
    expect(await db.prepare("SELECT reason FROM review_items").first<{ reason: string }>()).toEqual({ reason: "date_from_forward" });
  });
  it("keeps the FIRST of duplicate Message-IDs", async () => {
    const { db, deps } = setup();
    const a: ParsedMail = { messageId: "d@x", from: "bso@example.test", subject: "first", sentAt: "2026-11-02T08:00:00Z", text: "", attachments: [] };
    const seen: string[] = [];
    await runBackfill(deps, [a, { ...a, subject: "second" }], (m) => { seen.push(m.subject); return empty(); });
    expect(seen).toEqual(["first"]);
    expect(await count(db, "summaries")).toBe(1);
  });
});

describe("parser limits", () => {
  it("refuses a huge batch and truncates a huge message", () => {
    expect(() => parseBatch("x".repeat(MAX_BATCH_BYTES + 1))).toThrow(RangeError);
    const big = `Message-ID: <big>\nFrom: a@example.test\nContent-Type: text/plain\n\n${"a".repeat(MAX_MESSAGE_BYTES * 2)}`;
    expect(parseBatch(big)[0]!.text.length).toBeLessThanOrEqual(20_000);
  });
  it("the per-message cap never truncates the batch wrapper: all nested mails survive a wrapper over 2 MB", () => {
    const pad = "A".repeat(500_000);
    const att = (i: number) => `--B\nContent-Type: application/pdf; name="p${i}.pdf"\nContent-Transfer-Encoding: base64\n\n${pad}\n`;
    const nest = (i: number) => `--B\nContent-Type: message/rfc822\n\nMessage-ID: <k${i}@e.test>\nFrom: a@example.test\nDate: Tue, 03 Nov 2026 09:00:00 +0100\n\nbericht ${i}\n`;
    const wrap = `Message-ID: <w>\nContent-Type: multipart/mixed; boundary=B\n\n${[att(0), att(1), att(2), att(3), att(4), nest(1), nest(2), nest(3)].join("")}--B--\n`;
    expect(wrap.length).toBeGreaterThan(MAX_MESSAGE_BYTES);
    const out = parseBatch(wrap);
    expect(out.map((m) => m.messageId)).toEqual(["k1@e.test", "k2@e.test", "k3@e.test"]);
    expect(out.every((m) => !m.truncated)).toBe(true);
  });
  it("a single nested mail over 2 MB is truncated and flagged, its siblings are not", () => {
    const huge = `--B\nContent-Type: message/rfc822\n\nMessage-ID: <huge@e.test>\nFrom: a@example.test\n\nbegin\n${"z".repeat(MAX_MESSAGE_BYTES + 10)}\n`;
    const small = "--B\nContent-Type: message/rfc822\n\nMessage-ID: <small@e.test>\nFrom: a@example.test\n\nhi\n";
    const out = parseBatch(`Message-ID: <w>\nContent-Type: multipart/mixed; boundary=B\n\n${huge}${small}--B--\n`);
    expect(out.map((m) => [m.messageId, !!m.truncated])).toEqual([["huge@e.test", true], ["small@e.test", false]]);
    expect(out[0]!.text.startsWith("begin")).toBe(true);
  });
  it("caps the number of parts and nested messages", () => {
    const parts = Array.from({ length: MAX_PARTS + 100 }, () => '--B\nContent-Type: application/pdf; name="a.pdf"\n\nx\n').join("");
    const many = `Message-ID: <p>\nContent-Type: multipart/mixed; boundary=B\n\n${parts}--B--\n`;
    expect(parseBatch(many)[0]!.attachments.length).toBeLessThanOrEqual(MAX_PARTS);
    const msgs = Array.from({ length: MAX_MESSAGES + 100 }, (_, i) => `--B\nContent-Type: message/rfc822\n\nMessage-ID: <n${i}>\nFrom: a@example.test\n\nhi\n`).join("");
    const wrap = `Message-ID: <w>\nContent-Type: multipart/mixed; boundary=B\n\n${msgs}--B--\n`;
    expect(parseBatch(wrap).length).toBeLessThanOrEqual(MAX_MESSAGES);
  });
  it("strips html in linear time, including unclosed script and tag floods", () => {
    const mk = (body: string) => `Message-ID: <h${body.length}>\nContent-Type: text/html\n\n${body}`;
    const t0 = Date.now();
    expect(parseBatch(mk("hallo<script>" + "<".repeat(300_000)))[0]!.text).toBe("hallo");
    expect(parseBatch(mk("<script>a</script>x<style>b</style>y<SCRIPT >z"))[0]!.text).toBe("xy");
    expect(parseBatch(mk("<".repeat(300_000)))[0]!.text).toBe("");
    expect(parseBatch(mk("<p>één</p><div>twee &amp; drie"))[0]!.text).toBe("één\n\ntwee & drie");
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});
