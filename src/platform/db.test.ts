import { describe, expect, it } from "vitest";
import { nullSafeDb, type Db, type DbStatement } from "./db";

// A fake that rejects undefined like D1 does (D1_TYPE_ERROR).
function strictDb(seen: unknown[][]): Db {
  const stmt = (values: unknown[] = []): DbStatement => ({
    bind: (...v: unknown[]) => {
      if (v.some((x) => x === undefined)) throw new TypeError("D1_TYPE_ERROR");
      seen.push(v);
      return stmt(v);
    },
    first: async () => null,
    all: async () => ({ success: true, results: [], meta: { changes: 0, last_row_id: 0 } }),
    run: async () => ({ success: true, meta: { changes: values.length, last_row_id: 0 } }),
  });
  return { prepare: () => stmt(), batch: async (s) => Promise.all(s.map((x) => x.run())) };
}

describe("nullSafeDb", () => {
  it("binds undefined as NULL instead of throwing like raw D1", async () => {
    const seen: unknown[][] = [];
    expect(() => strictDb(seen).prepare("x").bind("a", undefined)).toThrow("D1_TYPE_ERROR");
    const r = await nullSafeDb(strictDb(seen)).prepare("x").bind("a", undefined, 0).run();
    expect(seen.at(-1)).toEqual(["a", null, 0]);
    expect(r.meta.changes).toBe(3);
  });
  it("passes wrapped statements through batch", async () => {
    const db = nullSafeDb(strictDb([]));
    const res = await db.batch([db.prepare("a").bind(1), db.prepare("b").bind(undefined, 2)]);
    expect(res.map((x) => x.meta.changes)).toEqual([1, 2]);
  });
});
