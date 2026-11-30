// HC-38 slice 4 (PRD settings-channel-toggles c3): the Wandscherm column drives the wall week view and the print ("Mijn week", ADR 0016).
// Wall week JSON (GET /api/wall/week) and print page (GET /api/app/my-week/print) as named by ADR 0016 through the wallboard helpers.
import { describe, expect, it } from "vitest";
import { WALL_DAY, ready, seedCards, seedKinds, seedSchedule, setOn, setup, titleOf } from "./helpers";

const KIDS = ["Loui", "Edial"] as const;
const who = (k: "Loui" | "Edial") => (k === "Loui" ? "L" : "E");

describe("HC-38 wall wiring", () => {
  it("c3: positive control: at install both kids' wall weeks and print pages show their test", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "W", WALL_DAY, ["L", "E"]);
    for (const kid of KIDS) {
      expect(await s.wallText(kid), `wall ${kid}`).toContain(titleOf("W", "test", who(kid)));
      expect(await s.printText(kid), `print ${kid}`).toContain(titleOf("W", "test", who(kid)));
    }
  });

  it("c3: with Wandscherm off for Toetsen no test block appears for any kid, on the wall or in the print; schedule entries and other kinds are unaffected", async () => {
    const s = await setup();
    await setOn(s, "test", "wall", false);
    await seedKinds(s, "W", WALL_DAY, ["L", "E"]);
    const entry = await seedSchedule(s);
    for (const kid of KIDS) {
      const wall = await s.wallText(kid), print = await s.printText(kid);
      expect(wall, `wall ${kid}: test gone`).not.toContain(titleOf("W", "test", who(kid)));
      expect(print, `print ${kid}: test gone`).not.toContain(titleOf("W", "test", who(kid)));
      for (const k of ["study_day", "holiday", "birthday", "event"] as const) {
        expect(wall, `wall ${kid}: ${k}`).toContain(titleOf("W", k, who(kid)));
        expect(print, `print ${kid}: ${k}`).toContain(titleOf("W", k, who(kid)));
      }
    }
    expect(await s.wallText("Loui"), "schedule entry").toContain(entry);
  });

  it("c3: switching Toetsen on the wall back on shows the tests again", async () => {
    const s = await setup();
    await setOn(s, "test", "wall", false);
    await setOn(s, "test", "wall", true);
    await seedKinds(s, "W", WALL_DAY, ["L", "E"], ["test"]);
    for (const kid of KIDS) expect(await s.wallText(kid)).toContain(titleOf("W", "test", who(kid)));
  });

  it("c3: each other date kind follows its own Wandscherm switch (Studiedagen off hides only study days)", async () => {
    const s = await setup();
    await setOn(s, "study_day", "wall", false);
    await seedKinds(s, "W", WALL_DAY, ["L"]);
    const wall = await s.wallText("Loui"), print = await s.printText("Loui");
    expect(wall).not.toContain(titleOf("W", "study_day"));
    expect(print).not.toContain(titleOf("W", "study_day"));
    for (const k of ["holiday", "birthday", "event", "test"] as const) expect(wall, k).toContain(titleOf("W", k));
  });

  it("c3: Schema off hides the schedule entries of the wall but not the dated items; Taken, Oefenen and Meenemen follow their own switches", async () => {
    const s = await setup();
    await setOn(s, "schedule", "wall", false);
    await setOn(s, "oefenen", "wall", false);
    await seedKinds(s, "W", WALL_DAY, ["L"], ["test"]);
    const entry = await seedSchedule(s);
    await seedCards(s, "C", WALL_DAY);
    const wall = await s.wallText("Loui");
    expect(wall, "dated test still there").toContain(titleOf("W", "test"));
    expect(wall, "schedule gone").not.toContain(entry);
    expect(wall, "taak still there").toContain("C:taak:L");
    expect(wall, "meenemen still there").toContain("C:meenemen:L");
    expect(wall, "oefenen gone").not.toContain("C:oefenen:L");
  });

  it("c3: Deadlines and Overig on the wall: flipping each cell flips whether an item of that kind shows (whatever the shipped default is)", async () => {
    const { matrixOf, cell } = await import("./helpers");
    for (const kind of ["deadline", "other"] as const) {
      const s = await setup();
      const was = cell(await matrixOf(s), kind, "wall");
      await seedKinds(s, "W", WALL_DAY, ["L"], [kind]);
      expect(await s.wallText("Loui"), `${kind} default ${was}`).toSatisfy((t: string) => t.includes(titleOf("W", kind)) === was);
      await setOn(s, kind, "wall", !was);
      expect((await s.wallText("Loui")).includes(titleOf("W", kind)), `${kind} after flip`).toBe(!was);
    }
  });
});
