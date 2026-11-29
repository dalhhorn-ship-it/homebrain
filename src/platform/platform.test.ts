import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addDays, fixedClock, localParts, todayLocal } from "./clock";
import { createLogger, safeFields } from "./logger";
import { applyMigrations } from "./migrate";
import { NodeSqliteDb } from "./node-sqlite";
import { createTestApp } from "./testing";

describe("createTestApp", () => {
  it("gives an isolated db, fixed clock and stand-ins", async () => {
    const a = createTestApp();
    const b = createTestApp();
    await a.db.prepare("CREATE TABLE t (x INTEGER)").run();
    await expect(b.db.prepare("SELECT * FROM t").all()).rejects.toThrow();
    expect(a.clock.now().toISOString()).toBe("2026-09-21T10:00:00.000Z");
    expect(a.standins.outbox.sent).toEqual([]);
    expect(a.standins.auth.signedInAs).toBeNull();
    expect(a.standins.calendar.events).toEqual([]);
  });

  it("uses registry-provided stand-ins as defaults; explicit opts win", () => {
    const shared = { signedInAs: "parent-a@example.test" };
    const features = { x: { standins: { auth: shared } } };
    expect(createTestApp({ features }).standins.auth).toBe(shared);
    const explicit = { signedInAs: null };
    expect(createTestApp({ features, standins: { auth: explicit } }).standins.auth).toBe(explicit);
    expect(createTestApp({ features }).standins.outbox.sent).toEqual([]);
  });
});

describe("node:sqlite D1 shim (spike)", () => {
  it("supports bind, first, all, run meta, RETURNING and atomic batch", async () => {
    const db = new NodeSqliteDb();
    await db.prepare("CREATE TABLE k (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL)").run();
    const ins = await db.prepare("INSERT INTO k (name) VALUES (?)").bind("Loui").run();
    expect(ins.meta.changes).toBe(1);
    expect(ins.meta.last_row_id).toBe(1);
    const ret = await db.prepare("INSERT INTO k (name) VALUES (?) RETURNING id, name").bind("Edial").first<{ id: number; name: string }>();
    expect(ret).toEqual({ id: 2, name: "Edial" });
    expect((await db.prepare("SELECT * FROM k ORDER BY id").all()).results).toHaveLength(2);
    expect(await db.prepare("SELECT * FROM k WHERE id = ?").bind(99).first()).toBeNull();
    const upd = await db.prepare("UPDATE k SET name = ? WHERE id = ?").bind("L", 1).run();
    expect(upd.meta.changes).toBe(1);
    await expect(
      db.batch([db.prepare("INSERT INTO k (name) VALUES (?)").bind("A"), db.prepare("INSERT INTO k (name) VALUES (?)").bind("L")]),
    ).rejects.toThrow();
    expect((await db.prepare("SELECT COUNT(*) AS n FROM k").first<{ n: number }>())!.n).toBe(2);
    const ok = await db.batch([db.prepare("INSERT INTO k (name) VALUES (?)").bind("A"), db.prepare("INSERT INTO k (name) VALUES (?)").bind("B")]);
    expect(ok.map((r) => r.meta.changes)).toEqual([1, 1]);
  });
});

describe("applyMigrations", () => {
  it("applies each file once, in order", () => {
    const dir = mkdtempSync(join(tmpdir(), "mig-"));
    writeFileSync(join(dir, "0002_b.sql"), "INSERT INTO a VALUES (2);");
    writeFileSync(join(dir, "0001_a.sql"), "CREATE TABLE a (x INTEGER);");
    writeFileSync(join(dir, "notes.txt"), "ignored");
    const db = new NodeSqliteDb();
    expect(applyMigrations(db, dir)).toEqual(["0001_a.sql", "0002_b.sql"]);
    expect(applyMigrations(db, dir)).toEqual([]);
  });
  it("rolls back and names a failing migration", () => {
    const dir = mkdtempSync(join(tmpdir(), "mig-"));
    writeFileSync(join(dir, "0001_bad.sql"), "CREATE TABLE a (x INTEGER); NOT SQL;");
    const db = new NodeSqliteDb();
    expect(() => applyMigrations(db, dir)).toThrow(/0001_bad\.sql/);
    expect(() => db.raw.prepare("SELECT * FROM a").all()).toThrow();
  });
  it("is a no-op without a migrations directory", () => {
    expect(applyMigrations(new NodeSqliteDb(), join(tmpdir(), "does-not-exist-xyz"))).toEqual([]);
  });
});

describe("clock", () => {
  it("computes Amsterdam local time across DST", () => {
    expect(localParts(new Date("2026-01-15T18:00:00Z"))).toMatchObject({ date: "2026-01-15", time: "19:00", weekday: 4 });
    expect(localParts(new Date("2026-07-12T17:00:00Z"))).toMatchObject({ date: "2026-07-12", time: "19:00", weekday: 7 });
    expect(todayLocal(fixedClock("2026-03-28T23:30:00Z"))).toBe("2026-03-29");
  });
  it("adds civil days", () => {
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
    expect(addDays("2026-08-01", -1)).toBe("2026-07-31");
  });
  it("fixed clock can be moved", () => {
    const c = fixedClock("2026-01-01T00:00:00Z");
    c.set("2026-01-02T00:00:00Z");
    expect(c.now().toISOString()).toBe("2026-01-02T00:00:00.000Z");
  });
});

describe("logger", () => {
  it("keeps ids, counts and codes; drops bodies and unknown fields", () => {
    expect(safeFields({ runId: "r1", count: 3, code: "E1", body: "secret", subject: "x", ok: true, status: "ok" })).toEqual({ runId: "r1", count: 3, code: "E1", status: "ok" });
  });
  it("caps string length and emits JSON", () => {
    const lines: string[] = [];
    createLogger((l) => lines.push(l)).info("evt", { id: "x".repeat(200), text: "mail body" });
    const o = JSON.parse(lines[0]!);
    expect(o.id).toHaveLength(64);
    expect(o.text).toBeUndefined();
    expect(o.event).toBe("evt");
  });
});
