// HC-38: settings reach the wall/print week (Wandscherm) and the Saturday mail week (Wandscherm AND Weekmail) through weekFor.
import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { loadMyWeekData, weekFor } from "./load";

async function setup() {
  const t = createTestApp({ now: "2026-12-05T10:00:00+01:00" });
  const store = createStore(t.db, t.clock);
  await store.createDate({ title: "Toets rekenen", start: "2026-12-09", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: "loui" } as never);
  const kid = { id: "loui" };
  const set = (cal: string, kind: string, en: number) => t.db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_at) VALUES (?, ?, ?, 'x') ON CONFLICT (calendar, kind) DO UPDATE SET enabled = excluded.enabled").bind(cal, kind, en).run();
  const tests = async (mail: boolean) => weekFor(await loadMyWeekData(t.db, t.clock), kid.id, "2026-12-07", false, mail)!.days.flatMap((d) => d.blocks).filter((b) => b.tag === "Toets").length;
  return { set, tests };
}

describe("weekFor with settings", () => {
  it("defaults: the test shows on the wall and in the mail week", async () => {
    const s = await setup();
    expect(await s.tests(false)).toBe(1); expect(await s.tests(true)).toBe(1);
  });
  it("Wandscherm off hides it from wall, print and mail", async () => {
    const s = await setup(); await s.set("wall", "test", 0);
    expect(await s.tests(false)).toBe(0); expect(await s.tests(true)).toBe(0);
  });
  it("Weekmail off hides it from the mail week only", async () => {
    const s = await setup(); await s.set("weekmail", "test", 0);
    expect(await s.tests(false)).toBe(1); expect(await s.tests(true)).toBe(0);
  });
  it("Weekmail on cannot add what the wall hides (birthday: wall off by default)", async () => {
    const t = createTestApp({ now: "2026-12-05T10:00:00+01:00" });
    const store = createStore(t.db, t.clock);
    await store.createDate({ title: "Jarig", start: "2026-12-09", allDay: true, kind: "birthday", visibility: "family", status: "confirmed", kidId: "loui" } as never);
    const kid = { id: "loui" };
    const n = async (mail: boolean) => weekFor(await loadMyWeekData(t.db, t.clock), kid.id, "2026-12-07", false, mail)!.days.flatMap((d) => d.blocks).filter((b) => b.tag === "Verjaardag").length;
    expect(await n(true)).toBe(0);
    await t.db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_at) VALUES ('wall','birthday',1,'x')").run();
    expect(await n(false)).toBe(1); expect(await n(true)).toBe(1);
  });
});
