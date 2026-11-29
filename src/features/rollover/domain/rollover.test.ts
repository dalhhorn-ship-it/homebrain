import { describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { fixedClock } from "../../../platform/clock";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import { feature } from "../server";
import { ROLLOVER_TITLE, runRollover } from "./rollover";

function setup(iso: string) {
  const db = new NodeSqliteDb();
  applyMigrations(db);
  const clock = fixedClock(iso);
  return { db, clock, store: createStore(db, clock) };
}

describe("rollover", () => {
  it("creates exactly one open Card for Dan on 1 Aug, once per year", async () => {
    const { store, clock } = setup("2026-07-31T22:30:00Z"); // 1 Aug 00:30 Amsterdam
    expect(await runRollover(store, clock)).toBe(true);
    expect(await runRollover(store, clock)).toBe(false);
    clock.set("2026-08-20T08:00:00Z");
    await runRollover(store, clock);
    const cards = await store.listCards();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ title: ROLLOVER_TITLE, owner: "Dan", status: "open", due: "2026-08-01" });
    clock.set("2027-08-01T08:00:00Z");
    expect(await runRollover(store, clock)).toBe(true);
    expect(await store.listCards()).toHaveLength(2);
  });
  it("does nothing outside August", async () => {
    const { store, clock } = setup("2026-07-31T21:00:00Z");
    expect(await runRollover(store, clock)).toBe(false);
    expect(await store.listCards()).toHaveLength(0);
  });
  it("is registered as a job", async () => {
    const { db, clock, store } = setup("2026-08-01T08:00:00Z");
    await feature.jobs![0]!.run({ db, clock } as never);
    expect(await store.listCards()).toHaveLength(1);
  });
});
