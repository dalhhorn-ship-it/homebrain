// HC-35 slice 1, criterion 5 (PRD top-tabs-schema-nieuws-things): "when I add, change or end an entry, then the week updates after save".
// Runs the REAL usePoll/api() against a fake network (mobile-ux-act-paths/conn.ts) so the reload after a write is observable: the /schedule
// fixture is swapped to the "after" state right before the write; the week must show it once the write is done. Only "end" (Beëindig, a
// button named in the PRD) is driven: the labels of the add and change forms are not named (manifest questions). An unnamed confirm
// step after Beëindig is tolerated (a button 'Bevestig', 'Ja', 'Beëindig' again or 'Opslaan').
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, fixtures, gotoTab, loadAll } from "../mobile-ux-act-paths/helpers";
import { bootApp, bootEnv, settleAll, wire } from "../mobile-ux-act-paths/conn";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/conn")).hooks);
afterEach(() => { vi.unstubAllGlobals(); });

const E = (id: string, title: string, weekday: number) => ({ id, kid_id: "loui", kid_name: "Loui", title, place: null, weekday, start_time: "16:00", end_time: "17:00", day_part: null, valid_from: "2026-09-01", valid_until: null, skip_school_holidays: false, exceptions: [] });
const count = (hay: string, re: RegExp) => (hay.match(new RegExp(re.source, "g")) ?? []).length;

describe("HC-35 slice 1: the week follows the entries", () => {
  it("c5: ending an entry rewrites it, reloads /schedule and the week shows the day as 'Niets gepland' again", async () => {
    bootEnv(L); loadAll();
    fixtures["/me"] = { owner: "Dan" };
    fixtures["/schedule"] = { entries: [E("s1", "Zwemles", 3)] };
    const m = await bootApp(L);
    await gotoTab(m, "Schema"); await settleAll(m);
    expect(m.text()).toContain("Zwemles");
    const before = count(m.text(), /Niets gepland/);
    const getsBefore = wire.calls.filter((c) => c.method === "GET" && /\/schedule/.test(c.path)).length;
    // the server state after the write: the entry has ended before this week
    fixtures["/schedule"] = { entries: [{ ...E("s1", "Zwemles", 3), valid_until: "2026-11-01" }] };
    const end = m.buttons().find((b) => /^Beëindig/.test(m.text([b])));
    expect(end, "Beëindig").toBeTruthy();
    await m.click(end!); await settleAll(m);
    const confirm = m.buttons().find((b) => b !== end && /^(bevestig|ja\b|beëindig|opslaan)/i.test(m.text([b])));
    if (confirm) { await m.click(confirm); await settleAll(m); }
    expect(wire.calls.some((c) => c.method !== "GET" && /\/schedule/.test(c.path)), "a write to /schedule").toBe(true);
    expect(wire.calls.filter((c) => c.method === "GET" && /\/schedule/.test(c.path)).length, "the list was fetched again").toBeGreaterThan(getsBefore);
    expect(count(m.text(), /Niets gepland/), "one more empty day").toBe(before + 1);
  });
});
