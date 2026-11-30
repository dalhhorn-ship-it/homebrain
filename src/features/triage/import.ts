// HC-27: add-only mail import. Runs the SAME planning code as POST /api/automation/v1/runs/:runId/mails (submitMail) against a
// scratch in-memory database (migrations 0001-0017, kids/groups from the live dump), then emits the rows it wrote as
// `INSERT OR IGNORE` statements with deterministic ids. No UPDATE/DELETE ever leaves this module (the scratch db's own
// run-report counters are plain code paths of the API, only their final row is emitted, once).
import { createHash } from "node:crypto";
import { createStore } from "../../core/store";
import { fixedClock, type Clock } from "../../platform/clock";
import { applyMigrations } from "../../platform/migrate";
import { NodeSqliteDb } from "../../platform/node-sqlite";
import { finishRun, MAX_MAILS_PER_RUN, recordError, startRun, submitMail } from "./domain/triage";
import { createProcessedStore } from "./store";

export interface KidRow { id: string; name: string }
export interface GroupRow { name: string; kid_id: string }
export interface ImportOptions {
  payloads: unknown[];
  /** Comma list as in SENDER_ALLOWLIST; bare domains ("school.example") are read as "@school.example". Unset/empty fails closed. */
  allowlist: string | undefined;
  kids: KidRow[];
  groups: GroupRow[];
  now?: Date;
  batchSize?: number;
  /** Directory with the migrations to build the scratch schema from (0001-0017). */
  migrationsDir?: string;
}
export type MailOutcome = "processed" | "skipped" | "already_processed" | "invalid" | "error";
export interface MailReport { messageId: string; outcome: MailOutcome; dates: number; cards: number; review: number; dropped: number; duplicates: number; note?: string }
export interface BatchReport { runId: string; mails: number; status: string }
export interface ImportPlan { sql: string; mails: MailReport[]; batches: BatchReport[]; rows: Record<string, number> }

const TABLES: { table: string; cols: string[] }[] = [
  { table: "run_reports", cols: ["id", "automation", "started_at", "finished_at", "status", "counts", "errors", "tokens_in", "tokens_out"] },
  { table: "processed_mail", cols: ["message_id", "run_id", "outcome", "processed_at", "sender"] },
  { table: "dates", cols: ["id", "title", "start", "end", "all_day", "kind", "kid_id", "visibility", "dedup_key", "confidence", "status", "attend", "created_at"] },
  { table: "cards", cols: ["id", "system_key", "title", "notes", "due", "owner", "status", "column", "type", "test_date_id", "kid_id", "created_at"] },
  { table: "summaries", cols: ["id", "text", "kid_id", "group_name", "created_at"] },
  { table: "summary_links", cols: ["summary_id", "item_type", "item_id"] },
  { table: "source_links", cols: ["item_type", "item_id", "kind", "ref", "rfc_id"] },
  { table: "review_items", cols: ["id", "target_type", "target_id", "reason", "confidence", "state", "created_at"] },
];
export const IMPORT_TABLES = TABLES.map((t) => t.table);

const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);
export function normaliseAllowlist(raw: string | undefined): string | undefined {
  if (!raw) return raw;
  return raw.split(",").map((s) => s.trim()).filter(Boolean).map((s) => (s.includes("@") ? s : `@${s}`)).join(",");
}

function lit(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}
const q = (col: string) => (col === "end" || col === "column" ? `"${col}"` : col);

export async function planImport(opts: ImportOptions): Promise<ImportPlan> {
  const clock: Clock = fixedClock((opts.now ?? new Date()).toISOString());
  const db = new NodeSqliteDb();
  try {
    applyMigrations(db, opts.migrationsDir);
    db.exec("DELETE FROM schedule_entries; DELETE FROM groups; DELETE FROM kids;"); // scratch only: mirror the live rows so ids match production
    for (const k of opts.kids) db.raw.prepare("INSERT INTO kids (id, name) VALUES (?, ?)").run(k.id, k.name);
    for (const g of opts.groups) db.raw.prepare("INSERT INTO groups (name, kid_id) VALUES (?, ?)").run(g.name, g.kid_id);

    let ctx = "";
    let n = 0;
    const store = createStore(db, clock, () => sha(`${ctx}#${n++}`));
    const processed = createProcessedStore(db);
    const allowlist = normaliseAllowlist(opts.allowlist);
    const size = Math.min(opts.batchSize ?? MAX_MAILS_PER_RUN, MAX_MAILS_PER_RUN);
    const mails: MailReport[] = [];
    const batches: BatchReport[] = [];
    const idOf = (raw: unknown) => (raw && typeof raw === "object" && typeof (raw as { messageId?: unknown }).messageId === "string"
      ? (raw as { messageId: string }).messageId : "(no messageId)");

    for (let i = 0; i < opts.payloads.length; i += size) {
      const batch = opts.payloads.slice(i, i + size);
      ctx = `run|${batch.map(idOf).sort().join("|")}`; n = 0;
      const { runId } = await startRun(store, "triage");
      for (const raw of batch) {
        const messageId = idOf(raw);
        ctx = `mail|${messageId}`; n = 0;
        const zero = { dates: 0, cards: 0, review: 0, dropped: 0, duplicates: 0 };
        db.exec("SAVEPOINT mail");
        try {
          const r = await submitMail({ db, store, processed, clock, allowlist }, runId, raw);
          db.exec("RELEASE mail");
          if (r.kind === "invalid") {
            await recordError(store, runId, messageId.slice(0, 200), "invalid");
            mails.push({ messageId, outcome: "invalid", ...zero, note: r.message });
          } else if (r.kind === "ok") {
            const b = r.body;
            mails.push({ messageId, outcome: b.outcome, dates: b.created.dates, cards: b.created.cards, review: b.review, dropped: b.dropped, duplicates: b.duplicates });
          } else {
            mails.push({ messageId, outcome: "error", ...zero, note: r.kind });
          }
        } catch (e) {
          db.exec("ROLLBACK TO mail"); db.exec("RELEASE mail");
          await recordError(store, runId, messageId.slice(0, 200), "import_failed");
          mails.push({ messageId, outcome: "error", ...zero, note: e instanceof Error ? e.message.slice(0, 120) : "error" });
        }
      }
      ctx = "run|finish"; n = 0;
      const fin = await finishRun(store, clock, runId, { tokensIn: 0, tokensOut: 0, leftOver: 0 });
      batches.push({ runId, mails: batch.length, status: fin?.status ?? "unknown" });
    }

    // Emit: one INSERT OR IGNORE per scratch row. Cards point at their test date by dedup key, so a Date that already exists
    // live under another id (add-only on a non-empty db) still resolves instead of breaking the foreign key.
    const lines: string[] = ["-- HC-27 add-only mail import: INSERT OR IGNORE only, deterministic ids. Generated; holds mail-derived text, keep out of git."];
    const rows: Record<string, number> = {};
    for (const { table, cols } of TABLES) {
      const all = db.raw.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all() as Record<string, unknown>[];
      rows[table] = all.length;
      for (const r of all) {
        const vals = cols.map((c) => {
          if (table === "cards" && c === "test_date_id" && r[c]) {
            const d = db.raw.prepare("SELECT dedup_key FROM dates WHERE id = ?").get(String(r[c])) as { dedup_key: string } | undefined;
            if (d) return `(SELECT id FROM dates WHERE dedup_key = ${lit(d.dedup_key)})`;
          }
          return lit(r[c]);
        });
        lines.push(`INSERT OR IGNORE INTO ${table} (${cols.map(q).join(", ")}) VALUES (${vals.join(", ")});`);
      }
    }
    return { sql: lines.join("\n") + "\n", mails, batches, rows };
  } finally {
    db.close();
  }
}
