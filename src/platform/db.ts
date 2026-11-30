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

/** D1 rejects `undefined` bind values (D1_TYPE_ERROR) where node:sqlite takes them as NULL, so optional
 *  fields left out of an insert failed only in production. Wrap the D1 binding so `undefined` binds as NULL. */
export function nullSafeDb(db: Db): Db {
  const wrap = (s: DbStatement): DbStatement => ({
    bind: (...values: unknown[]) => wrap(s.bind(...values.map((v) => (v === undefined ? null : v)))),
    first: <T>() => s.first<T>(),
    all: <T>() => s.all<T>(),
    run: () => s.run(),
    // keep the original statement reachable for batch()
    ...({ __inner: s } as object),
  } as DbStatement);
  return {
    prepare: (sql: string) => wrap(db.prepare(sql)),
    batch: (statements: DbStatement[]) => db.batch(statements.map((s) => ((s as unknown as { __inner?: DbStatement }).__inner ?? s))),
  };
}
