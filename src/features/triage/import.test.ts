// HC-27: add-only mail import, on the anonymised fixture (no real mail content).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { fixedClock } from "../../platform/clock";
import { applyMigrations } from "../../platform/migrate";
import { NodeSqliteDb } from "../../platform/node-sqlite";
import { finishRun, startRun, submitMail } from "./domain/triage";
import { IMPORT_TABLES, planImport } from "./import";
import { createProcessedStore } from "./store";

const fixture = JSON.parse(readFileSync("src/features/triage/fixtures/mail-import.fixture.json", "utf8")) as Record<string, unknown>[];
const NOW = new Date("2026-09-21T13:00:00Z");
const ALLOW = "school.example.test,bso.example.test";
const kids = [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }];
const groups = [{ name: "Groep 6B", kid_id: "loui" }, { name: "Groep 1/2B", kid_id: "edial" }];
const plan = (payloads: unknown[], allowlist: string | undefined = ALLOW) => planImport({ payloads, allowlist, kids, groups, now: NOW });

const liveDb = () => { const db = new NodeSqliteDb(); applyMigrations(db); return db; };
const counts = (db: NodeSqliteDb) => Object.fromEntries(IMPORT_TABLES.map((t) => [t, Number((db.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n)]));
const mailsWith = (n: number) => Array.from({ length: n }, (_, i) => ({
  ...fixture[2]!, messageId: `fx-bulk-${String(i).padStart(3, "0")}`,
}));

describe("mail import", () => {
  it("emits only INSERT OR IGNORE statements (no UPDATE, DELETE, DROP, ALTER, TRUNCATE, REPLACE)", async () => {
    const { sql } = await plan(fixture);
    const statements = sql.split(/;\n/).map((s) => s.replace(/^--[^\n]*\n/, "").trim()).filter(Boolean);
    expect(statements.length).toBeGreaterThan(10);
    for (const s of statements) expect(s).toMatch(/^INSERT OR IGNORE INTO /);
    // scan the whole text too, ignoring the quoted values (mail text may say "delete")
    const noStrings = sql.replace(/'(?:[^']|'')*'/g, "''");
    expect(noStrings).not.toMatch(/\b(UPDATE|DELETE|DROP|ALTER|TRUNCATE|REPLACE)\b/i);
    expect(noStrings.replace(/INSERT OR IGNORE/g, "")).not.toMatch(/\bOR\s+REPLACE\b/i);
  });

  it("HC-56 round trip: a title with quotes and DROP TABLE is emitted as plain text, executed on a scratch db, tables intact", async () => {
    const evil = "'); DROP TABLE dates; --";
    const mail = { ...fixture[0]!, messageId: "fx-sqli-001", proposal: { ...(fixture[0] as { proposal: object }).proposal, items: [{ type: "date", title: evil, when: { weekday: "wednesday", relative: "next_week" }, kind: "event", confidence: 0.9 }] } };
    const { sql } = await plan([mail]);
    const db = liveDb();
    const tables = () => (db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
    const before = tables();
    db.exec(sql);
    expect(tables()).toEqual(before);
    expect(db.raw.prepare("SELECT title FROM dates WHERE title = ?").all(evil)).toHaveLength(1);
    db.exec(sql); // and again: still intact, nothing added
    expect(tables()).toEqual(before);
  });

  it("is idempotent: applying twice gives equal row counts and does not touch existing rows", async () => {
    const { sql } = await plan(fixture);
    const db = liveDb();
    const first = (() => { db.exec(sql); return counts(db); })();
    expect(first.dates).toBeGreaterThan(0);
    expect(first.processed_mail).toBe(3);
    const snapshot = IMPORT_TABLES.map((t) => JSON.stringify(db.raw.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()));
    db.exec(sql);
    expect(counts(db)).toEqual(first);
    expect(IMPORT_TABLES.map((t) => JSON.stringify(db.raw.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()))).toEqual(snapshot);
    // re-planning later (other clock) yields the same ids, so a rerun still inserts nothing
    const again = await planImport({ payloads: fixture, allowlist: ALLOW, kids, groups, now: new Date("2026-09-21T15:00:00Z") });
    db.exec(again.sql);
    expect(counts(db)).toEqual(first);
  });

  it("never changes a pre-existing row", async () => {
    const db = liveDb();
    const store = createStore(db, fixedClock(NOW.toISOString()));
    const d = await store.createDate({ title: "Studiedag", start: "2026-09-25", kind: "study_day", allDay: true });
    const before = JSON.stringify(db.raw.prepare("SELECT * FROM dates WHERE id = ?").get(d.date.id));
    db.exec((await plan(fixture)).sql);
    expect(JSON.stringify(db.raw.prepare("SELECT * FROM dates WHERE id = ?").get(d.date.id))).toBe(before);
  });

  it("skips senders off the allowlist, and everything when the allowlist is unset", async () => {
    const p = await plan(fixture);
    expect(p.mails.find((m) => m.messageId === "fx-import-004")!.outcome).toBe("skipped");
    expect(p.mails.filter((m) => m.outcome === "processed")).toHaveLength(3);
    const none = await planImport({ payloads: fixture, allowlist: undefined, kids, groups, now: NOW });
    expect(none.mails.every((m) => m.outcome === "skipped")).toBe(true);
    expect(none.rows.processed_mail).toBe(0);
    expect(none.rows.dates).toBe(0);
  });

  it("writes nothing for an invalid mail and reports it by id, other mails still import", async () => {
    const bad = [
      { ...fixture[0]!, messageId: "bad-date", sentAt: "21-09-2026" },
      { ...fixture[0]!, messageId: "bad-kind", proposal: { ...(fixture[0]!.proposal as object), items: [{ type: "date", title: "x", confidence: 0.9, kind: "party" }] } },
      { ...fixture[0]!, messageId: "bad-summary", proposal: { summary: ["een", "twee"], items: (fixture[0]!.proposal as { items: unknown[] }).items } },
      { ...fixture[0]!, messageId: "bad-many", proposal: { summary: ["a", "b", "c"], items: Array.from({ length: 41 }, () => ({ type: "card", title: "t", confidence: 0.9 })) } },
    ];
    const p = await plan([...bad, fixture[1]]);
    expect(p.mails.filter((m) => m.outcome === "invalid").map((m) => m.messageId)).toEqual(["bad-date", "bad-kind", "bad-summary", "bad-many"]);
    expect(p.rows.processed_mail).toBe(1);
    expect(p.sql).not.toMatch(/INTO (processed_mail|dates|cards|summaries|source_links|summary_links|review_items)[^\n]*bad-/); // only the run report names the failed ids
    expect(p.rows).toMatchObject({ run_reports: 1, summaries: 1 });
    expect(p.sql).toContain("fx-import-002");
  });

  it("goes through the same rules as the API: low confidence reviewed, links scrubbed, same rows as submitMail", async () => {
    const p = await plan(fixture);
    const imported = liveDb();
    imported.exec(p.sql);

    const api = liveDb();
    const clock = fixedClock(NOW.toISOString());
    const store = createStore(api, clock);
    const { runId } = await startRun(store, "triage");
    for (const m of fixture) await submitMail({ db: api, store, processed: createProcessedStore(api), clock, allowlist: "@school.example.test,@bso.example.test" }, runId, m);
    await finishRun(store, clock, runId, { tokensIn: 0, tokensOut: 0, leftOver: 0 });

    const view = (db: NodeSqliteDb) => ({
      dates: db.raw.prepare("SELECT title, start, \"end\", kind, kid_id, dedup_key, confidence, status FROM dates ORDER BY dedup_key").all(),
      cards: db.raw.prepare("SELECT title, due, type, system_key, kid_id, status FROM cards ORDER BY system_key").all(),
      summaries: db.raw.prepare("SELECT text, kid_id, group_name FROM summaries ORDER BY text").all(),
      reviews: db.raw.prepare("SELECT reason, confidence, state FROM review_items ORDER BY reason, confidence").all(),
    });
    expect(view(imported)).toEqual(view(api));

    const low = imported.raw.prepare("SELECT d.status, r.reason FROM review_items r JOIN dates d ON d.id = r.target_id WHERE d.title = 'Inleveren excursiebrief'").all() as { status: string; reason: string }[];
    expect(low).toEqual([{ status: "proposed", reason: "low_confidence" }]);
    const text = (imported.raw.prepare("SELECT group_concat(text) AS t FROM summaries").get() as { t: string }).t;
    expect(text).toContain("[link verwijderd]");
    expect(text).not.toMatch(/https?:|www\./);
  });

  it("marks every imported mail processed so the API answers already_processed with no writes", async () => {
    const p = await plan(fixture);
    const db = liveDb();
    db.exec(p.sql);
    const clock = fixedClock(NOW.toISOString());
    const store = createStore(db, clock);
    const { runId } = await startRun(store, "triage");
    const before = counts(db);
    const r = await submitMail({ db, store, processed: createProcessedStore(db), clock, allowlist: "@school.example.test" }, runId, fixture[0]);
    expect(r).toMatchObject({ kind: "ok", body: { outcome: "already_processed" } });
    const after = counts(db);
    expect({ ...after, run_reports: 0 }).toEqual({ ...before, run_reports: 0 });
  });

  it("splits 40 mails into batches of at most 30, one run report each, counts equal to rows", async () => {
    const p = await plan(mailsWith(40));
    expect(p.batches.map((b) => b.mails)).toEqual([30, 10]);
    expect(p.rows.run_reports).toBe(2);
    const db = liveDb();
    db.exec(p.sql);
    const runs = db.raw.prepare("SELECT automation, status, counts, finished_at FROM run_reports ORDER BY started_at, id").all() as { automation: string; status: string; counts: string; finished_at: string }[];
    expect(runs.map((r) => r.automation)).toEqual(["triage", "triage"]);
    expect(runs.every((r) => r.status === "ok" && r.finished_at)).toBe(true);
    expect(runs.map((r) => (JSON.parse(r.counts) as { mails: number }).mails).sort()).toEqual([10, 30]);
    expect(counts(db).processed_mail).toBe(40);
  });

  it("attributes kids and groups from the supplied live rows", async () => {
    const p = await planImport({ payloads: [fixture[0]], allowlist: ALLOW, kids: [{ id: "kid-x", name: "X" }], groups: [{ name: "Groep 6B", kid_id: "kid-x" }], now: NOW });
    expect(p.sql).toContain("'kid-x'");
    expect(p.sql).not.toContain("'loui'");
  });
});
