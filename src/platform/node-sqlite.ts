// D1-shaped wrapper over node:sqlite (Node 22.5+, experimental warning only). Tests and the dev server use it.
import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { Db, DbAllResult, DbRunResult, DbStatement } from "./db";

type Param = null | number | bigint | string;

class NodeStatement implements DbStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly values: Param[] = [],
  ) {}
  // Prepared lazily so SQL errors reject from first/all/run, as with D1.
  private get stmt(): StatementSync {
    return this.db.prepare(this.sql);
  }
  bind(...values: unknown[]): DbStatement {
    return new NodeStatement(this.db, this.sql, values.map(toParam));
  }
  async first<T>(): Promise<T | null> {
    return (this.stmt.get(...this.values) as T | undefined) ?? null;
  }
  async all<T>(): Promise<DbAllResult<T>> {
    const results = this.stmt.all(...this.values) as T[];
    return { success: true, results, meta: { changes: 0, last_row_id: 0 } };
  }
  async run(): Promise<DbRunResult> {
    return this.runSync();
  }
  runSync(): DbRunResult {
    const r = this.stmt.run(...this.values);
    return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}

function toParam(v: unknown): Param {
  if (v === undefined) throw new TypeError("undefined bind value (D1 rejects it; pass null)");
  if (v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number" || typeof v === "bigint" || typeof v === "string") return v;
  throw new TypeError("unsupported bind value");
}

export class NodeSqliteDb implements Db {
  readonly raw: DatabaseSync;
  constructor(path = ":memory:") {
    this.raw = new DatabaseSync(path);
    this.raw.exec("PRAGMA foreign_keys = ON");
  }
  prepare(sql: string): DbStatement {
    return new NodeStatement(this.raw, sql);
  }
  /** Like D1: all statements succeed or none are applied. */
  async batch(statements: DbStatement[]): Promise<DbRunResult[]> {
    this.raw.exec("BEGIN");
    try {
      const out = statements.map((s) => (s as NodeStatement).runSync());
      this.raw.exec("COMMIT");
      return out;
    } catch (e) {
      this.raw.exec("ROLLBACK");
      throw e;
    }
  }
  exec(sql: string): void {
    this.raw.exec(sql);
  }
  close(): void {
    this.raw.close();
  }
}
