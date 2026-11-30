// HC-38 slice 1/agenda wiring (PRD settings-channel-toggles c2, c5, c11 invites, c14): the Agenda + uitnodiging column drives the family planner.
// Planner through the registered invite job + fake delivery, the stand-in calendar. Switches via the NOT_NAMED adapters in helpers.ts.
import { describe, expect, it } from "vitest";
import { A, ALL_KINDS, APPLICABLE, B, DATE_KINDS, PLAN_DAY, ready, setOn, setup } from "./helpers";

const plan = (s: any, title: string, kind: string, extra: any = {}) =>
  s.store.createDate({ title, start: PLAN_DAY, allDay: true, kind, visibility: "family", status: "confirmed", kidId: s.k.loui, ...extra });

describe("HC-38 agenda wiring", () => {
  it("c2: with Agenda on for Toetsen a confirmed test gets one family event 'Kidname: title' with both parents as attendees", async () => {
    const s = await setup();
    await setOn(s, "test", "agenda", true);
    await plan(s, "Topografie Groningen", "test");
    await s.publish();
    const ev = s.events("Topografie Groningen");
    expect(ev).toHaveLength(1);
    const json = JSON.stringify(ev[0]);
    expect(json).toContain("Loui: Topografie Groningen");
    expect(json).toContain(A);
    expect(json).toContain(B);
  });

  it("c2: with Agenda off for Toetsen (the default) the same test is not planned, while a Studiedag is (positive control)", async () => {
    const s = await setup();
    await ready(s);
    await plan(s, "Toets Breuken", "test");
    await plan(s, "Studiedag Controle", "study_day");
    await s.publish();
    expect(s.events("Studiedag Controle"), "pipeline is alive").toHaveLength(1);
    expect(s.events("Toets Breuken")).toHaveLength(0);
  });

  it("c2: unconfirmed items are never planned, whatever is switched on; once confirmed they are", async () => {
    const s = await setup();
    for (const k of DATE_KINDS) await setOn(s, k, "agenda", true);
    const ids: string[] = [];
    for (const k of DATE_KINDS) ids.push(((await plan(s, `Open-${k}`, k, { status: "proposed" })) as any).date.id);
    await s.publish();
    for (const k of DATE_KINDS) expect(s.events(`Open-${k}`), k).toHaveLength(0);
    await s.store.updateDate(ids[0]!, { status: "confirmed" });
    await s.publish();
    expect(s.events(`Open-${DATE_KINDS[0]}`), "confirmed now").toHaveLength(1);
  });

  it("c2: every date kind follows its own Agenda switch (on plans, off does not) and cards are never planned", async () => {
    const s = await setup();
    for (const k of DATE_KINDS) await setOn(s, k, "agenda", k === "deadline" || k === "other" || k === "test");
    for (const k of DATE_KINDS) await plan(s, `Kind-${k}`, k);
    await s.store.createCard({ title: "Oefenen Topografie", type: "oefenen", due: PLAN_DAY, owner: "Dan" });
    await s.publish();
    for (const k of DATE_KINDS) expect(s.events(`Kind-${k}`), k).toHaveLength(k === "deadline" || k === "other" || k === "test" ? 1 : 0);
    expect(s.events("Oefenen Topografie")).toHaveLength(0);
  });

  it("c5: switching a kind off after its invite was sent leaves the invite as it is and queues no cancel", async () => {
    const s = await setup();
    await setOn(s, "test", "agenda", true);
    await plan(s, "Toets Spelling", "test");
    await s.publish();
    expect(s.events("Toets Spelling")).toHaveLength(1);
    const before = JSON.stringify(s.t.standins.calendar.events);
    await setOn(s, "test", "agenda", false);
    await s.publish();
    expect(s.events("Toets Spelling")).toHaveLength(1);
    expect(JSON.stringify(s.t.standins.calendar.events)).toBe(before);
    expect(JSON.stringify(s.t.standins.calendar.events)).not.toMatch(/cancel/i);
    const queued = JSON.stringify(s.t.standins.outbox.sent);
    expect(queued).not.toMatch(/event\.cancel/);
  });

  it("c11: PAUSED=invites or PAUSED=delivery sends no invite whatever the switch says; without the pause it is sent", async () => {
    for (const paused of ["invites", "delivery"]) {
      const s = await setup();
      await setOn(s, "test", "agenda", true);
      await plan(s, "Toets Pauze", "test");
      s.t.env.PAUSED = paused;
      await s.publish();
      expect(s.events("Toets Pauze"), `PAUSED=${paused}`).toHaveLength(0);
      s.t.env.PAUSED = "";
      await s.publish();
      expect(s.events("Toets Pauze"), `after the pause is lifted (${paused}): positive control`).toHaveLength(1);
    }
  });
});

describe("HC-38 work targets", () => {
  it("c14: the work calendar output is unchanged by flipping any switch in any channel", async () => {
    const s = await setup();
    await ready(s);
    await plan(s, "Studiedag W", "study_day", { visibility: "work" });
    await plan(s, "Toets W1", "test", { visibility: "work" });
    await s.publish();
    const before = JSON.stringify(s.workEvents());
    expect(s.workEvents().length, "positive control: the work rule ran").toBeGreaterThan(0);
    for (const [k, c] of APPLICABLE) await setOn(s, k, c, c === "agenda" ? true : false);
    await plan(s, "Toets W2", "test", { visibility: "work" });
    await s.publish();
    expect(JSON.stringify(s.workEvents())).toBe(before);
    void ALL_KINDS;
  });
});
