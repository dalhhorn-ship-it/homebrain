import { describe, expect, it } from "vitest";
import { applicable, CHANNELS, channelAllows, DEFAULTS, loadChannelSettings, ROWS } from "./channels";
import { createTestApp } from "../platform/testing";

describe("channel predicate (HC-38)", () => {
  it("has 11 rows x 4 channels = 44 cells", () => { expect(ROWS.length * CHANNELS.length).toBe(44); });
  it("Agenda applies to date kinds only; the other channels apply to every row", () => {
    for (const r of ROWS) {
      expect(applicable("wandscherm", r)).toBe(true);
      expect(applicable("weekmail", r)).toBe(true);
      expect(applicable("agenda", r)).toBe(["study_day", "holiday", "birthday", "event", "deadline", "test", "other"].includes(r));
    }
  });
  it("Kanban applies to card rows only (HC-51) and defaults on", () => {
    for (const r of ROWS) expect(applicable("kanban", r)).toBe(["taak", "oefenen", "meenemen"].includes(r));
    expect(ROWS.filter((r) => channelAllows(DEFAULTS, "kanban", r))).toEqual(["taak", "oefenen", "meenemen"]);
  });
  it("defaults are today's behaviour (PRD rev 1)", () => {
    const on = (ch: "agenda" | "wandscherm" | "weekmail") => ROWS.filter((r) => channelAllows(DEFAULTS, ch, r));
    expect(on("agenda")).toEqual(["study_day", "holiday", "birthday", "event"]);
    expect(on("wandscherm")).toEqual(["study_day", "holiday", "event", "test", "schedule", "taak", "oefenen", "meenemen"]);
    expect(on("weekmail")).toEqual([...ROWS]);
  });
  it("a non-applicable cell never allows, whatever is stored", () => {
    const s = { ...DEFAULTS, agenda: { ...DEFAULTS.agenda, taak: true } };
    expect(channelAllows(s, "agenda", "taak")).toBe(false);
  });
  it("loads defaults without rows, overlays stored rows, ignores dan/partner rows and junk", async () => {
    const t = createTestApp();
    await t.db.prepare("DELETE FROM calendar_settings").run();
    expect(await loadChannelSettings(t.db)).toEqual(DEFAULTS);
    const ins = (cal: string, kind: string, en: number) => t.db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_at) VALUES (?, ?, ?, 'x')").bind(cal, kind, en).run();
    await ins("family", "test", 1); await ins("wall", "test", 0); await ins("weekmail", "schedule", 0); await ins("dan", "test", 1); await ins("wall", "bogus", 1); await ins("family", "taak", 1);
    const s = await loadChannelSettings(t.db);
    expect(s.agenda.test).toBe(true); expect(s.wandscherm.test).toBe(false); expect(s.weekmail.schedule).toBe(false);
    expect(channelAllows(s, "agenda", "taak")).toBe(false);
  });
  it("HC-23 seed rows read as the Agenda column", async () => {
    const t = createTestApp();
    expect((await loadChannelSettings(t.db)).agenda).toMatchObject({ study_day: true, test: false, event: true, other: false });
  });
});
