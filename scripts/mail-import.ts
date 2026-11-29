// HC-27 CLI: turns triage payloads into an add-only SQL file (INSERT OR IGNORE only). Never touches a remote database.
//   npx tsx scripts/mail-import.ts --payload .local/mail-import/proposals.json --kids-from kids.json --allow a.nl,b.nl --out .local/mail-import/import.sql
// --kids-from: JSON {"kids":[rows of SELECT * FROM kids],"groups":[rows of SELECT * FROM groups]} (or a sqlite file with both tables).
// --apply-local <sqlite file>: runs the SQL against a local sqlite (migrations 0001-0017 applied if missing) and prints row counts.
// Output is counts per table and per message id, never mail content.
import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { IMPORT_TABLES, planImport, type GroupRow, type KidRow } from "../src/features/triage/import";
import { applyMigrations } from "../src/platform/migrate";
import { NodeSqliteDb } from "../src/platform/node-sqlite";

// Accepts plain rows, {results: rows} or wrangler's [{results: rows}].
function rowsOf(v: unknown): unknown[] {
  if (Array.isArray(v)) {
    const first = v[0] as { results?: unknown } | undefined;
    return Array.isArray(first?.results) ? first.results : v;
  }
  const r = (v as { results?: unknown } | undefined)?.results;
  return Array.isArray(r) ? r : [];
}

function loadKids(path: string): { kids: KidRow[]; groups: GroupRow[] } {
  if (/\.json$/i.test(path)) {
    const j = JSON.parse(readFileSync(path, "utf8")) as { kids?: unknown; groups?: unknown };
    return { kids: rowsOf(j.kids) as KidRow[], groups: rowsOf(j.groups) as GroupRow[] };
  }
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return { kids: db.prepare("SELECT * FROM kids").all() as unknown as KidRow[], groups: db.prepare("SELECT * FROM groups").all() as unknown as GroupRow[] };
  } finally { db.close(); }
}

const counts = (db: NodeSqliteDb) => Object.fromEntries(IMPORT_TABLES.map((t) => [t, Number((db.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n)]));

async function main() {
  const { values: a } = parseArgs({ options: {
    payload: { type: "string" }, "kids-from": { type: "string" }, allow: { type: "string" }, out: { type: "string" },
    "apply-local": { type: "string" }, "dry-run": { type: "boolean" }, now: { type: "string" },
  } });
  if (!a.payload || !a["kids-from"]) throw new Error("usage: --payload <json> --kids-from <json|sqlite> [--allow d1,d2] [--out file.sql] [--dry-run] [--apply-local file.sqlite]");
  const payloads = JSON.parse(readFileSync(a.payload, "utf8")) as unknown;
  if (!Array.isArray(payloads)) throw new Error("payload must be a JSON array of mails");
  const { kids, groups } = loadKids(a["kids-from"]);
  const plan = await planImport({ payloads, allowlist: a.allow ?? process.env.SENDER_ALLOWLIST, kids, groups, now: a.now ? new Date(a.now) : undefined });

  for (const m of plan.mails) console.log(`${m.outcome.padEnd(17)} ${m.messageId}  dates=${m.dates} cards=${m.cards} review=${m.review} dropped=${m.dropped}${m.note ? `  (${m.note})` : ""}`);
  console.log(`batches: ${plan.batches.map((b) => `${b.mails} mails/${b.status}`).join(", ")}`);
  console.log(`sql rows: ${IMPORT_TABLES.map((t) => `${t}=${plan.rows[t]}`).join(" ")}`);
  if (a.out) { writeFileSync(a.out, plan.sql); console.log(`wrote ${a.out}`); }
  if (a["dry-run"]) console.log("dry run: nothing applied");
  else if (a["apply-local"]) {
    const db = new NodeSqliteDb(a["apply-local"]);
    applyMigrations(db);
    const before = counts(db);
    db.exec(plan.sql);
    const after = counts(db);
    db.close();
    console.log(`applied locally: ${IMPORT_TABLES.map((t) => `${t} ${before[t]}->${after[t]}`).join(" ")}`);
  }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
