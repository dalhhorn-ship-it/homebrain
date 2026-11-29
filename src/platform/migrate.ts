// Applies migrations/NNNN_*.sql in order, once each (tests and dev). Production uses `wrangler d1 migrations apply`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { NodeSqliteDb } from "./node-sqlite";

export const MIGRATIONS_DIR = join(process.cwd(), "migrations");

export function applyMigrations(db: NodeSqliteDb, dir = MIGRATIONS_DIR): string[] {
  db.exec("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  if (!existsSync(dir)) return [];
  const done = new Set(db.raw.prepare("SELECT name FROM _migrations").all().map((r) => String(r.name)));
  const applied: string[] = [];
  for (const file of readdirSync(dir).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort()) {
    if (done.has(file)) continue;
    db.exec("BEGIN");
    try {
      db.exec(readFileSync(join(dir, file), "utf8"));
      db.raw.prepare("INSERT INTO _migrations (name) VALUES (?)").run(file);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw new Error(`migration ${file} failed: ${e instanceof Error ? e.message : "error"}`);
    }
    applied.push(file);
  }
  return applied;
}
