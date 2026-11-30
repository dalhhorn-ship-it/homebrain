// HC-23 acceptance (PRD calendar-kind-settings): criteria 1-7 and 9 through the API, the invite planner (jobs + fake delivery) and the stand-in calendar.
import { describe, expect, it } from "vitest";
import { ALL_KINDS, DEFAULT_OFF, DEFAULT_ON, dateOf, setup, type Cal } from "./helpers";

// The behaviour under test only exists together with the settings feature, so each guard first requires the API.
const ready = async (s: any) => expect((await s.get(s.cookieA)).status).toBe(200);

const CALS: Cal[] = ["family", "dan", "partner"];

describe("HC-23 calendar settings per date kind", () => {
  it("c1: a fresh install returns the default kinds for all three calendars", async () => {
    const s = await setup();
    const res = await s.get(s.cookieA);
    expect(res.status).toBe(200);
    const m = await s.settings();
    for (const c of CALS) {
      for (const k of DEFAULT_ON) expect(s.on(m, c, k), `${c} ${k}`).toBe(true);
      for (const k of DEFAULT_OFF) expect(s.on(m, c, k), `${c} ${k}`).toBe(false);
    }
  });

  it("c1: with the defaults, of all seven kinds only study_day, holiday, birthday and event are planned for Family", async () => {
    const s = await setup();
    await ready(s);
    for (const k of ALL_KINDS) await s.store.createDate(dateOf(`Kind-${k}`, "2026-12-10", k));
    await s.publish();
    for (const k of DEFAULT_ON) expect(s.events(`Kind-${k}`), k).toHaveLength(1);
    for (const k of DEFAULT_OFF) expect(s.events(`Kind-${k}`), k).toHaveLength(0);
  });

  it("c2: with toetsen ticked for Gezin a confirmed test gets a Family invite titled 'Kidname: title'", async () => {
    const s = await setup();
    expect((await s.put(s.cookieA, "family", "test", true)).status).toBe(200);
    expect(s.on(await s.settings(), "family", "test")).toBe(true);
    await s.store.createDate(dateOf("Topografie Groningen", "2026-12-10", "test"));
    await s.publish();
    const ev = s.events("Topografie Groningen");
    expect(ev).toHaveLength(1);
    expect(JSON.stringify(ev[0])).toContain("Loui: Topografie Groningen");
    expect(JSON.stringify(ev[0])).toMatch(/parent-a@example\.test/);
  });

  it("c3: with toetsen unticked (default) no event for a test is planned", async () => {
    const s = await setup();
    await ready(s);
    await s.store.createDate(dateOf("Toets Breuken", "2026-12-10", "test"));
    await s.publish();
    expect(s.events("Toets Breuken")).toHaveLength(0);
  });

  it("c4: an unconfirmed date is not planned, whatever is ticked; once confirmed it is", async () => {
    const s = await setup();
    for (const k of ALL_KINDS) expect((await s.put(s.cookieA, "family", k, true)).status).toBe(200);
    const made = [] as string[];
    for (const k of ALL_KINDS) { const { date } = await s.store.createDate(dateOf(`Open-${k}`, "2026-12-11", k, { status: "proposed" })); made.push(date.id); }
    await s.publish();
    for (const k of ALL_KINDS) expect(s.events(`Open-${k}`), k).toHaveLength(0);
    await s.store.updateDate(made[0]!, { status: "confirmed" });
    await s.publish();
    expect(s.events(`Open-${ALL_KINDS[0]}`)).toHaveLength(1);
  });

  it("c5: either parent edits Gezin; a parent edits only their own personal row (403 otherwise)", async () => {
    const s = await setup();
    expect((await s.put(s.cookieA, "family", "test", true)).status).toBe(200);
    expect((await s.put(s.cookieB, "family", "deadline", true)).status).toBe(200);
    expect((await s.put(s.cookieA, "dan", "test", true)).status).toBe(200);
    expect((await s.put(s.cookieA, "partner", "test", true)).status).toBe(403);
    expect((await s.put(s.cookieB, "partner", "other", true)).status).toBe(200);
    expect((await s.put(s.cookieB, "dan", "other", true)).status).toBe(403);
    const m = await s.settings();
    expect(s.on(m, "family", "test")).toBe(true);
    expect(s.on(m, "family", "deadline")).toBe(true);
    expect(s.on(m, "dan", "test")).toBe(true);
    expect(s.on(m, "partner", "test")).toBe(false);
    expect(s.on(m, "partner", "other")).toBe(true);
    expect(s.on(m, "dan", "other")).toBe(false);
  });

  it("c6: an unknown kind or calendar gives 400 and stores nothing", async () => {
    const s = await setup();
    const before = JSON.stringify([...(await s.settings())].sort());
    expect((await s.put(s.cookieA, "family", "taak", true)).status).toBe(400);
    expect((await s.put(s.cookieA, "family", "practise", true)).status).toBe(400);
    expect((await s.put(s.cookieA, "family", "test", true, "nonexistent-calendar")).status).toBe(400);
    expect(JSON.stringify([...(await s.settings())].sort())).toBe(before);
  });

  it("c6: unauthenticated GET and PUT get 401", async () => {
    const s = await setup();
    expect((await s.get(undefined)).status).toBe(401);
    expect((await s.put(undefined, "family", "test", true)).status).toBe(401);
    expect(s.on(await s.settings(), "family", "test")).toBe(false);
  });

  it("c7: unticking leaves the existing delivery untouched and queues no cancel", async () => {
    const s = await setup();
    await s.put(s.cookieA, "family", "test", true);
    await s.store.createDate(dateOf("Toets Spelling", "2026-12-10", "test"));
    await s.publish();
    const before = JSON.stringify(s.t.standins.calendar.events);
    expect(s.events("Toets Spelling")).toHaveLength(1);
    expect((await s.put(s.cookieA, "family", "test", false)).status).toBe(200);
    await s.publish();
    expect(s.events("Toets Spelling")).toHaveLength(1);
    expect(JSON.stringify(s.t.standins.calendar.events)).toBe(before);
    expect(JSON.stringify(s.t.standins.calendar.events)).not.toMatch(/cancel/i);
  });

  it("c3: task and practise cards are never planned, even with every kind ticked", async () => {
    const s = await setup();
    await ready(s);
    for (const k of ALL_KINDS) await s.put(s.cookieA, "family", k, true);
    await s.store.createCard({ title: "Oefenen Topografie", type: "oefenen", due: "2026-12-05", owner: "Dan" });
    await s.store.createCard({ title: "Gymtas inpakken", owner: "Dan", due: "2026-12-05" });
    await s.publish();
    expect(s.t.standins.calendar.events).toHaveLength(0);
  });

  it("c9: the work calendar output is unchanged by any settings change", async () => {
    const s = await setup();
    await ready(s);
    await s.store.createDate(dateOf("Studiedag W", "2026-12-04", "study_day", { visibility: "work" }));
    await s.store.createDate(dateOf("Toets W1", "2026-12-04", "test", { visibility: "work" }));
    await s.publish();
    const before = JSON.stringify(s.workEvents());
    expect(s.workEvents().length).toBeGreaterThan(0); // positive control: the work rule ran
    for (const k of ALL_KINDS) { await s.put(s.cookieA, "family", k, true); await s.put(s.cookieA, "dan", k, true); await s.put(s.cookieB, "partner", k, true); }
    await s.store.createDate(dateOf("Toets W2", "2026-12-05", "test", { visibility: "work" }));
    await s.publish();
    expect(JSON.stringify(s.workEvents())).toBe(before);
  });
});
