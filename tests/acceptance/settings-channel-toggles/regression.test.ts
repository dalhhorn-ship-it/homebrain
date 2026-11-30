// HC-38 c1 (PRD rev 1): "defaults equal today's behaviour; nothing changes until a switch is flipped".
// REGRESSION GUARDS. The output assertions below (what the planner, wall, print, Sunday digest and Saturday mail produce for a fixture with all kinds at
// install) are true on the tree BEFORE HC-38 and must stay true after it. Taken alone they would pass today and `acceptance.py admit` would reject
// them (`passes-without-behaviour`), and gate.py fails `test-not-admitted` on any suite test that is not admitted. So every test OPENS with the new
// settings read (`ready`, which errors until the API exists): it fails before the feature (admissible) and afterwards the guard part is what keeps the
// old output from drifting. The guard part was checked to pass on the unchanged tree by running these bodies without the opening line (see the report).
// Study days and holidays show on the wall as a day note, so the wall guard checks the note, not a title.
import { describe, expect, it } from "vitest";
import { DATE_KINDS, MAIL_DAY, PLAN_DAY, WALL_DAY, mailText, ready, seedCards, seedKinds, seedSchedule, setup, titleOf } from "./helpers";

const has = (ms: { text: string; html: string }[], title: string) => ms.some((m) => mailText(m).includes(title));

describe("HC-38 c1 regression guards: outputs at install", () => {
  it("c1: planner: of the seven date kinds only Studiedagen, Vakanties, Verjaardagen and Afspraken become family events at install", async () => {
    const s = await setup();
    await ready(s);
    for (const k of DATE_KINDS) await s.store.createDate({ title: `P:${k}`, start: PLAN_DAY, allDay: true, kind: k, visibility: "family", status: "confirmed", kidId: s.k.loui } as any);
    await s.publish();
    for (const k of ["study_day", "holiday", "birthday", "event"] as const) expect(s.events(`P:${k}`), k).toHaveLength(1);
    for (const k of ["test", "deadline", "other"] as const) expect(s.events(`P:${k}`), k).toHaveLength(0);
  });

  it("c1: wall and print: at install a fixture with every kind shows tests, attended events, the schedule entry and the three card kinds, and never birthdays, deadlines or Overig", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "W", WALL_DAY, ["L", "N"], ["event", "birthday", "deadline", "other"]);
    await seedKinds(s, "W", WALL_DAY, ["L"], ["test"]); // tests stay own-kid only (ADR 0017)
    const entry = await seedSchedule(s);
    await seedCards(s, "C", WALL_DAY);
    const wall = await s.wallText("Loui"), print = await s.printText("Loui");
    for (const [k, w] of [["event", "L"], ["event", "N"], ["test", "L"]] as const) { // attended kid-less events show with the own kid's week
      expect(wall, `wall ${k} ${w}`).toContain(titleOf("W", k, w));
      expect(print, `print ${k} ${w}`).toContain(titleOf("W", k, w));
    }
    for (const k of ["birthday", "deadline", "other"] as const) for (const w of ["L", "N"] as const) {
      expect(wall, `wall ${k} ${w}`).not.toContain(titleOf("W", k, w));
      expect(print, `print ${k} ${w}`).not.toContain(titleOf("W", k, w));
    }
    expect(wall, "schedule").toContain(entry);
    for (const t of ["taak", "oefenen", "meenemen"]) expect(wall, t).toContain(`C:${t}:L`);
  });

  it("c1: wall: study days and holidays show as a day note at install", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "N", "2026-12-03", ["N"], ["study_day"]);
    await seedKinds(s, "N", "2026-12-04", ["N"], ["holiday"]);
    const days = (await s.wallJson("Loui")).days;
    expect(String(days[3].note ?? "").trim(), "study day note").not.toBe("");
    expect(String(days[4].note ?? "").trim(), "holiday note").not.toBe("");
  });

  it("c1: mails: at install the Saturday mail (the wall's week) carries the test and the tasks but not birthday, deadline, Overig; the digest carries all kinds and all open cards; recipients as before (Dan; both parents)", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "M", MAIL_DAY, ["L", "E"], ["study_day", "test", "birthday", "deadline", "other"]);
    await seedCards(s, "C", MAIL_DAY);
    const { week, digest } = await s.mails();
    expect(week.map((m) => m.to)).toEqual(["parent-a@example.test"]);
    expect(digest.map((m) => m.to).sort()).toEqual(["parent-a@example.test", "parent-b@example.test"]);
    for (const kid of ["L", "E"] as const) {
      expect(has(week, titleOf("M", "test", kid)), `week test ${kid}`).toBe(true);
      for (const k of ["birthday", "deadline", "other"] as const) expect(has(week, titleOf("M", k, kid)), `week ${k} ${kid}`).toBe(false);
      for (const k of ["study_day", "test", "birthday", "deadline", "other"] as const) expect(has(digest, titleOf("M", k, kid)), `digest ${k} ${kid}`).toBe(true);
    }
    for (const t of ["taak", "oefenen", "meenemen"]) expect(has(digest, `C:${t}:L`), `digest ${t}`).toBe(true);
    expect(has(week, "C:taak:L"), "week taak").toBe(true);
  });

  it("c1: the settings screen's own read changes nothing: wall output is identical before and after loading the settings", async () => {
    const s = await setup();
    await seedKinds(s, "W", WALL_DAY, ["L"], ["test", "event"]);
    const a = await s.wallText("Loui");
    await ready(s);
    expect(await s.wallText("Loui")).toBe(a);
  });
});
