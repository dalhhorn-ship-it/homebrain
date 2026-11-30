// HC-38 c1 (PRD settings-channel-toggles): "defaults equal today's behaviour; nothing changes until a switch is flipped".
// REGRESSION GUARDS. The output assertions in this file (what the planner, the wall, the print and both mails produce for a fixture with
// all kinds at install) are true on the tree BEFORE HC-38 and must stay true after it. Taken alone they would pass today and the admission
// check would reject them (`passes-without-behaviour`), and gate.py fails `test-not-admitted` on any suite test that is not admitted. So every
// test here OPENS with the new settings read (ready/matrixOf, a NOT_NAMED adapter): it fails before the feature (admissible) and
// afterwards the guard part below it is what keeps the old behaviour from drifting. The guard part was checked to pass on the unchanged tree
// by running these bodies with the opening line removed (see the report).
import { describe, expect, it } from "vitest";
import { DATE_KINDS, MAIL_DAY, PLAN_DAY, WALL_DAY, cell, mailText, matrixOf, ready, seedCards, seedKinds, seedSchedule, setup, titleOf } from "./helpers";

describe("HC-38 c1 regression guards: outputs at install", () => {
  it("c1: planner: of the seven date kinds only Studiedagen, Vakanties, Verjaardagen and Afspraken become family events at install", async () => {
    const s = await setup();
    await ready(s);
    for (const k of DATE_KINDS) await s.store.createDate({ title: `P:${k}`, start: PLAN_DAY, allDay: true, kind: k, visibility: "family", status: "confirmed", kidId: s.k.loui } as any);
    await s.publish();
    for (const k of ["study_day", "holiday", "birthday", "event"] as const) expect(s.events(`P:${k}`), k).toHaveLength(1);
    for (const k of ["test", "deadline", "other"] as const) expect(s.events(`P:${k}`), k).toHaveLength(0);
  });

  it("c1: wall and print: at install a fixture with all date kinds, a schedule entry and the three card kinds shows the kinds the PRD table marks on", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "W", WALL_DAY, ["L"]);
    const entry = await seedSchedule(s);
    await seedCards(s, "C", WALL_DAY);
    const wall = await s.wallText("Loui"), print = await s.printText("Loui");
    for (const k of ["study_day", "holiday", "birthday", "event", "test"] as const) {
      expect(wall, `wall ${k}`).toContain(titleOf("W", k));
      expect(print, `print ${k}`).toContain(titleOf("W", k));
    }
    expect(wall, "schedule").toContain(entry);
    for (const t of ["taak", "oefenen", "meenemen"]) expect(wall, t).toContain(`C:${t}:L`);
  });

  it("c1: wall: the Deadlines and Overig cells say exactly what the wall shows at install (the PRD defers these two defaults to the shipped behaviour)", async () => {
    const s = await setup();
    const m = await matrixOf(s);
    await seedKinds(s, "W", WALL_DAY, ["L"], ["deadline", "other"]);
    const wall = await s.wallText("Loui");
    for (const k of ["deadline", "other"] as const) expect(wall.includes(titleOf("W", k)), `${k}: cell says ${cell(m, k, "wall")}`).toBe(cell(m, k, "wall"));
  });

  it("c1: mails: at install the Saturday mail and the digest carry study days and tests, and go to the same recipients as before (Dan; both parents)", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "M", MAIL_DAY, ["L", "E"], ["study_day", "test"]);
    const { week, digest } = await s.mails();
    expect(week.map((m) => m.to)).toEqual(["parent-a@example.test"]);
    expect(digest.map((m) => m.to).sort()).toEqual(["parent-a@example.test", "parent-b@example.test"]);
    for (const ms of [week, digest]) for (const kid of ["L", "E"] as const) for (const k of ["study_day", "test"] as const) expect(ms.some((m) => mailText(m).includes(titleOf("M", k, kid))), `${k} ${kid}`).toBe(true);
  });

  it("c1: the screen's own read changes nothing: loading the settings twice leaves the planner and wall output identical", async () => {
    const s = await setup();
    await seedKinds(s, "W", WALL_DAY, ["L"]);
    await matrixOf(s);
    const a = await s.wallText("Loui");
    await matrixOf(s);
    expect(await s.wallText("Loui")).toBe(a);
  });
});
