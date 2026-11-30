// HC-38: settings reach the wall/print week (Wandscherm) and the Saturday mail week (Wandscherm AND Weekmail) through weekFor.
import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { loadMyWeekData, readWeek, weekFor, weeksFor } from "./load";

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

describe("weeksFor and readWeek (HC-40)", () => {
  async function two() {
    const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
    const data = await loadMyWeekData(t.db, t.clock);
    return { data, one: { ...data, kids: data.kids.slice(0, 1) }, three: { ...data, kids: [...data.kids, { id: "z", name: "Zed" }] } };
  }
  it("both = the first two kids by name, equal to two single reads", async () => {
    const { data, three } = await two();
    const [a, b] = data.kids;
    expect(weeksFor(data, "both", "2026-12-02")).toEqual([weekFor(data, a!.id, "2026-12-02"), weekFor(data, b!.id, "2026-12-02")]);
    expect(weeksFor(three, "both", "2026-12-02").map((w) => w.kid.name)).toEqual(data.kids.map((k) => k.name));
  });
  it("both with one kid gives one week; a single id keeps the HC-37 rule", async () => {
    const { data, one } = await two();
    expect(weeksFor(one, "both", "2026-12-02")).toHaveLength(1);
    expect(weeksFor(data, "nope", "2026-12-02")[0]!.kid.id).toBe(data.kids[0]!.id);
  });
  it("readWeek validates the week and the bounds; single body is a MyWeek, both is { weeks }", async () => {
    const { data } = await two();
    expect(readWeek(data, "both", "x").status).toBe(400);
    expect(readWeek(data, "both", "2026-10-26")).toMatchObject({ status: 400, body: { error: "week_out_of_range" } });
    expect(readWeek(data, "both", "2027-02-01").status).toBe(400);
    expect(readWeek(data, "both", "2027-01-25").status).toBe(200);
    expect((readWeek(data, "both", undefined).body as { weeks: unknown[] }).weeks).toHaveLength(2);
    expect((readWeek(data, data.kids[0]!.id, undefined).body as { kid: unknown }).kid).toBeTruthy();
    expect(readWeek({ ...data, kids: [] }, "both", undefined)).toMatchObject({ status: 404 });
  });
});
