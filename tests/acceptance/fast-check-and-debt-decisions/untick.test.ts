// HC-42 (PRD fast-check-and-debt-decisions c9, c10): unticking returns a card to the column it had before it was ticked.
// Public surface only: the wall tick route (POST /api/wall/cards/:id/done), store.setCardDone / getCard / placeCard.
import { describe, expect, it } from "vitest";
import { setup, task, wallTick, type S } from "../wallboard-my-week/helpers";

const col = async (s: S, id: string) => (await s.store.getCard(id)) as any;
/** Open cards sitting in a column, ordered like the board (position, id). */
async function put(s: S, title: string, column: string) {
  const id = await task(s, title, "loui", "2026-12-03");
  await s.store.placeCard(id, column, null);
  return id;
}

describe("HC-42 untick returns to the previous column", () => {
  for (const column of ["inbox", "doing"]) {
    it(`c9: a card in '${column}' that is ticked and unticked on the wall is back in '${column}', on top`, async () => {
      const s = await setup();
      const other1 = await put(s, "Andere 1", column);
      const id = await put(s, "Kaart X", column);
      const other2 = await put(s, "Andere 2", column);
      const l = await s.link();
      expect((await wallTick(s, l.token, id, true)).status).toBeLessThan(300);
      expect((await col(s, id)).status).toBe("done");
      expect((await wallTick(s, l.token, id, false)).status).toBeLessThan(300);
      const c = await col(s, id);
      expect(c.status).toBe("open");
      expect(c.column).toBe(column);
      for (const o of [other1, other2]) expect(c.position, "on top of the column").toBeLessThan((await col(s, o)).position);
    });
  }

  it("c9: the same holds through store.setCardDone (the parent tick)", async () => {
    const s = await setup();
    const id = await put(s, "Doing kaart", "doing");
    await s.store.setCardDone(id, true);
    expect((await col(s, id)).column).toBe("done");
    await s.store.setCardDone(id, false);
    const c = await col(s, id);
    expect(c.column).toBe("doing");
    expect(c.status).toBe("open");
  });

  it("c9: ticking twice in a row does not lose the remembered column", async () => {
    const s = await setup();
    const id = await put(s, "Dubbel", "doing");
    await s.store.setCardDone(id, true);
    await s.store.setCardDone(id, true);
    await s.store.setCardDone(id, false);
    expect((await col(s, id)).column).toBe("doing");
  });

  // c10 is checked together with c9's new behaviour so the test fails before the build (a legacy-only untick already passes today).
  for (const via of ["store", "wall"] as const) {
    it(`c10: a card ticked before the change (done, no remembered column) goes to 'todo' when unticked (${via}), while a 'doing' card returns to 'doing'`, async () => {
      const s = await setup();
      const l = await s.link();
      const untick = async (id: string) => { if (via === "store") await s.store.setCardDone(id, false); else expect((await wallTick(s, l.token, id, false)).status).toBeLessThan(300); };
      const tick = async (id: string) => { if (via === "store") await s.store.setCardDone(id, true); else expect((await wallTick(s, l.token, id, true)).status).toBeLessThan(300); };
      const legacy = await task(s, "Oud afgevinkt", "loui", "2026-12-03");
      // state as written by the old code: done, nothing remembered
      await s.t.db.prepare(`UPDATE cards SET "column" = 'done', status = 'done' WHERE id = ?`).bind(legacy).run();
      await untick(legacy);
      const c = await col(s, legacy);
      expect(c.column).toBe("todo");
      expect(c.status).toBe("open");
      const doing = await put(s, "Doing kaart", "doing");
      await tick(doing);
      await untick(doing);
      expect((await col(s, doing)).column).toBe("doing");
    });
  }
});
