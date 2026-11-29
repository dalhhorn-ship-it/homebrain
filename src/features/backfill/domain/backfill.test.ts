import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { fixedClock } from "../../../platform/clock";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import { createProcessedStore } from "../../triage/store";
import { chunk, runBackfill } from "./backfill";
import { decodeHeader, parseBatch, parseSentAt, type ParsedMail } from "./eml";

const fx = (n: string) => readFileSync(join(__dirname, "../fixtures", n), "utf8");
const proposals = JSON.parse(fx("batch.proposals.json")) as Record<string, unknown>;
const classify = (m: ParsedMail) => proposals[m.messageId] ?? null;

function setup() {
  const db = new NodeSqliteDb();
  applyMigrations(db);
  const clock = fixedClock("2026-11-29T10:00:00Z");
  const deps = { db, store: createStore(db, clock), processed: createProcessedStore(db), clock, allowlist: "bso@example.test" };
  return { db, deps };
}
const count = async (db: NodeSqliteDb, table: string) => (await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

describe("parseBatch", () => {
  const mails = parseBatch(fx("batch.eml"));
  it("splits the wrapper into the 42 forwarded messages and not the wrapper itself", () => {
    expect(mails).toHaveLength(42);
    expect(mails.map((m) => m.messageId)[0]).toBe("m01@bso.example.test");
    expect(mails.some((m) => m.messageId.startsWith("outer"))).toBe(false);
  });
  it("extracts sender, ISO UTC sent date, subject and text, decoding QP and base64", () => {
    const m5 = mails.find((m) => m.subject.startsWith("Studiedag vrijdag"))!;
    expect(m5).toMatchObject({ from: "Kinderopvang BSO Zonnebloem <bso@example.test>", sentAt: "2026-11-18T11:00:00Z" });
    expect(m5.text).toContain("11 december");
    expect(mails[2]!.text).toContain("Café"); // quoted-printable utf-8
    expect(mails[6]!.text).toContain("24 december"); // base64
  });
  it("lists PDFs without parsing, ignores images", () => {
    expect(mails[1]!.attachments).toEqual([{ filename: "prijslijst.pdf", contentType: "application/pdf" }]);
    expect(mails[0]!.attachments).toEqual([]);
    expect(mails[0]!.text).not.toContain("iVBOR");
    expect(mails[1]!.text).not.toContain("JVBER");
  });
  it("treats a plain single message as one mail, falls back to html, and synthesises a stable id", () => {
    const eml = "From: a@example.test\nDate: Tue, 03 Nov 2026 09:00:00 +0100\nSubject: =?UTF-8?B?w6l0w6k=?= =?UTF-8?Q?_ok?=\nContent-Type: text/html; charset=iso-8859-1\n\n<p>Hallo&nbsp;<b>wereld</b></p><script>x()</script>";
    const [a] = parseBatch(eml);
    expect(a).toMatchObject({ subject: "été ok", text: "Hallo wereld", sentAt: "2026-11-03T08:00:00Z" });
    expect(a!.messageId).toMatch(/^noid-[0-9a-f]{8}$/);
    expect(parseBatch(eml.replace(/\n/g, "\r\n"))[0]!.messageId).toBe(a!.messageId);
  });
  it("dedupes repeated Message-IDs, flattens nested forwards, survives garbage", () => {
    const one = "Message-ID: <x@e.test>\nFrom: a@example.test\nSubject: s\n\nbody";
    const wrap = (inner: string) => `Message-ID: <w>\nContent-Type: multipart/mixed; boundary=B\n\n--B\nContent-Type: message/rfc822\n\n${inner}\n--B\nContent-Type: message/rfc822\n\n${one}\n--B--\n`;
    const nested = wrap(`Content-Type: multipart/mixed; boundary=C\nMessage-ID: <y@e.test>\n\n--C\nContent-Type: text/plain\n\nhi\n--C\nContent-Type: message/rfc822\n\n${one}\n--C--`);
    expect(parseBatch(nested).map((m) => m.messageId)).toEqual(["y@e.test", "x@e.test"]);
    expect(parseBatch("")).toHaveLength(1);
    expect(parseBatch("Content-Type: multipart/mixed\n\nx")[0]!.text).toBe("");
  });
  it("header and date helpers", () => {
    expect(decodeHeader("plain")).toBe("plain");
    expect(parseSentAt("garbage")).toBe("");
    expect(parseSentAt(undefined)).toBe("");
    expect(parseSentAt("Tue, 03 Nov 2026 09:00:00 +0100 (CET)")).toBe("2026-11-03T08:00:00Z");
  });
  it("lists non-pdf attachments and handles unknown charsets", () => {
    const eml = 'Message-ID: <z>\nContent-Type: multipart/mixed; boundary=B\n\n--B\nContent-Type: text/plain; charset=bogus-x\nContent-Transfer-Encoding: base64\n\naGk=\n--B\nContent-Type: application/zip; name="a.zip"\nContent-Disposition: attachment; filename="a.zip"\n\nUEs=\n--B--\n';
    expect(parseBatch(eml)[0]).toMatchObject({ text: "hi", attachments: [{ filename: "a.zip", contentType: "application/zip" }] });
  });
});

describe("runBackfill", () => {
  const mails = parseBatch(fx("batch.eml"));

  it("noise yields summaries only; real Dates become Dates; unclear ones go to review; non-allowlisted skipped", async () => {
    const { db, deps } = setup();
    const r = await runBackfill(deps, mails, classify);
    expect(r).toMatchObject({ total: 42, processed: 41, skipped: 1, alreadyProcessed: 0, errors: 0, leftOver: 0, dates: 4, cards: 0, review: 2, dropped: 0 }); // review: unresolved spring study day + unknown group "Groep 4"
    expect(r.runIds).toHaveLength(2); // 41 mails, cap 30 per run
    expect(await count(db, "summaries")).toBe(41);
    expect(await count(db, "dates")).toBe(4);
    const starts = (await db.prepare("SELECT title, start FROM dates ORDER BY start").all<{ title: string; start: string }>()).results.map((d) => d.start);
    expect(starts).toEqual(["2026-12-11", "2026-12-22", "2026-12-24", "2026-12-31"]);
    expect(await count(db, "cards")).toBe(0);
    const run = await deps.store.getRunReport(r.runIds[0]!);
    expect(run).toMatchObject({ automation: "backfill", status: "ok", counts: { mails: 30 } });
  });

  it("noise-only messages create no Dates or Cards", async () => {
    const { db, deps } = setup();
    const noise = mails.filter((m) => ["m01", "m02", "m03", "m04"].some((p) => m.messageId.startsWith(p)));
    const r = await runBackfill(deps, noise, classify);
    expect(r).toMatchObject({ processed: 4, dates: 0, cards: 0, review: 0 });
    expect(await count(db, "summaries")).toBe(4);
    expect(await count(db, "dates")).toBe(0);
  });

  it("is idempotent per Message-ID: a second run creates nothing", async () => {
    const { db, deps } = setup();
    await runBackfill(deps, mails, classify);
    const again = await runBackfill(deps, [...mails, ...mails], classify);
    expect(again).toMatchObject({ total: 42, processed: 0, alreadyProcessed: 41, skipped: 1, dates: 0, runIds: expect.any(Array) });
    expect(await count(db, "summaries")).toBe(41);
    expect(await count(db, "dates")).toBe(4);
  });

  it("chunks past the per-run cap into several runs, losing nothing", async () => {
    const { db, deps } = setup();
    const many: ParsedMail[] = Array.from({ length: 65 }, (_, i) => ({
      messageId: `n${i}@bso.example.test`, from: "bso@example.test", subject: `s${i}`,
      sentAt: `2026-11-${String(1 + (i % 28)).padStart(2, "0")}T08:00:00Z`, text: "x", attachments: [],
    }));
    const r = await runBackfill(deps, many, () => ({ summary: [], items: [] }));
    expect(r).toMatchObject({ total: 65, processed: 65, leftOver: 0, errors: 0 });
    expect(r.runIds).toHaveLength(3);
    expect(await count(db, "summaries")).toBe(65);
    expect(chunk([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
  });

  it("classifier failures and invalid proposals are errors, never marked processed (retried next run)", async () => {
    const { deps } = setup();
    const [a, b, c] = mails.slice(0, 3) as [ParsedMail, ParsedMail, ParsedMail];
    const r = await runBackfill(deps, [a, b, { ...c, sentAt: "" }], (m) => {
      if (m === a) throw new Error("boom");
      return { nonsense: true };
    });
    expect(r).toMatchObject({ errors: 3, processed: 0 });
    expect(await deps.processed.processedIds([a.messageId, b.messageId])).toEqual([]);
    const run = await deps.store.getRunReport(r.runIds[0]!);
    expect(run!.errors).toHaveLength(3);
    expect(run!.status).toBe("partial");
  });

  it("counts a concurrently-claimed message as already processed", async () => {
    const { deps } = setup();
    const m = mails[0]!;
    const racy = { ...deps, processed: { ...deps.processed, isProcessed: async () => false, mark: async () => false } };
    const r = await runBackfill(racy, [m], classify);
    expect(r).toMatchObject({ processed: 0, alreadyProcessed: 1 });
  });

  it("without an allowlist everything is skipped (fail closed)", async () => {
    const { db, deps } = setup();
    const r = await runBackfill({ ...deps, allowlist: undefined }, mails, classify);
    expect(r).toMatchObject({ skipped: 42, processed: 0 });
    expect(await count(db, "summaries")).toBe(0);
  });
});
