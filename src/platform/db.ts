// The D1 subset the app uses (prepare/bind/first/all/run/batch). D1Database satisfies it in production;
// NodeSqliteDb (node-sqlite.ts) satisfies it in tests and dev, so the same SQL runs in both.
export interface DbMeta { changes: number; last_row_id: number }
export interface DbRunResult { success: boolean; meta: DbMeta }
export interface DbAllResult<T> extends DbRunResult { results: T[] }

export interface DbStatement {
  bind(...values: unknown[]): DbStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<DbAllResult<T>>;
  run(): Promise<DbRunResult>;
}

export interface Db {
  prepare(sql: string): DbStatement;
  batch(statements: DbStatement[]): Promise<DbRunResult[]>;
}
