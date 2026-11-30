// HC-38 slice 3 (PRD settings-channel-toggles c3, c15, c16): the Wandscherm column drives the wall week view and the print ("Mijn week", ADR 0016).
// Wall week JSON (GET /api/wall/week) and print page (GET /api/app/my-week/print) as named by ADR 0016 through the wallboard helpers. A switch is a
// kind gate only (rev 1): the wall keeps its own rules (own kid or no kid, attended events, holiday spans). Study days and holidays show as a
// day note (ADR 0017), so they are checked through the day's `note`, not by title.
import { describe, expect, it } from "vitest";
import { createEntry } from "../calendar-recurring-maillinks/helpers";
import { WALL_DAY, ready, seedCards, seedKinds, seedSchedule, setOn, setup, titleOf } from "./helpers";

const KIDS = ["Loui", "Edial"] as const;
const who = (k: "Loui" | "Edial") => (k === "Loui" ? "L" : "E");
const note = async (s: any, kid: "Loui" | "Edial", i: number, week?: string): Promise<string> => String(((await s.wallJson(kid, week)).days[i]?.note) ?? "").trim();

describe("HC-38 wall wiring: Toetsen and the other kinds", () => {
  it("c3: positive control: at install both kids' wall weeks and print pages show their test", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "W", WALL_DAY, ["L", "E"], ["test"]);
    for (const kid of KIDS) {
      expect(await s.wallText(kid), `wall ${kid}`).toContain(titleOf("W", "test", who(kid)));
      expect(await s.printText(kid), `print ${kid}`).toContain(titleOf("W", "test", who(kid)));
    }
  });

  it("c3: with Wandscherm off for Toetsen no test block appears for any kid, on the wall or in the print; schedule entries and other kinds are unaffected", async () => {
    const s = await setup();
    await setOn(s, "test", "wall", false);
    await seedKinds(s, "W", WALL_DAY, ["L", "E"], ["test", "event"]);
    const entry = await seedSchedule(s);
    await seedCards(s, "C", WALL_DAY);
    for (const kid of KIDS) {
      const wall = await s.wallText(kid), print = await s.printText(kid);
      expect(wall, `wall ${kid}: test gone`).not.toContain(titleOf("W", "test", who(kid)));
      expect(print, `print ${kid}: test gone`).not.toContain(titleOf("W", "test", who(kid)));
      expect(wall, `wall ${kid}: attended event stays`).toContain(titleOf("W", "event", who(kid)));
    }
    expect(await s.wallText("Loui"), "schedule entry").toContain(entry);
    expect(await s.wallText("Loui"), "tasks").toContain("C:taak:L");
  });

  it("c3: switching Toetsen on the wall off and on again shows the tests again", async () => {
    const s = await setup();
    await setOn(s, "test", "wall", false);
    await setOn(s, "test", "wall", true);
    await seedKinds(s, "W", WALL_DAY, ["L", "E"], ["test"]);
    for (const kid of KIDS) expect(await s.wallText(kid)).toContain(titleOf("W", "test", who(kid)));
  });

  it("c3: Schema off hides the schedule entries but not the dated items; Oefenen off hides only oefenen cards", async () => {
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

  it("c3: Studiedagen off removes the day note of a study day (on, it has one); Vakanties likewise", async () => {
    for (const [kind, day, idx] of [["study_day", "2026-12-03", 3], ["holiday", "2026-12-04", 4]] as const) {
      const s = await setup();
      await seedKinds(s, "N", day, ["N"], [kind]);
      expect(await note(s, "Loui", idx), `${kind}: note at install`).not.toBe("");
      await setOn(s, kind, "wall", false);
      expect(await note(s, "Loui", idx), `${kind}: note after the switch is off`).toBe("");
    }
  });

  it("c3: switching Vakanties off hides only the day note; school blocks stay hidden on holiday days (they do not come back)", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Kerstvakantie", start: "2026-12-21", end: "2026-12-25", allDay: true, kind: "holiday", visibility: "family", status: "confirmed" } as any);
    expect((await createEntry(s as any, { kid: s.k.loui, title: "Zwemmen vrij", weekday: 3, start: "16:00", end: "17:00", from: "2026-11-01", skip: true })).status).toBeLessThan(300);
    expect(await s.wallText("Loui", "2026-12-07"), "positive control: the entry shows outside the holiday").toContain("Zwemmen vrij");
    expect(await note(s, "Loui", 2, "2026-12-21"), "note on at install").not.toBe("");
    await setOn(s, "holiday", "wall", false);
    expect(await note(s, "Loui", 2, "2026-12-21")).toBe("");
    expect(await s.wallText("Loui", "2026-12-21"), "school block stays hidden").not.toContain("Zwemmen vrij");
  });
});

describe("HC-38 wall wiring: Afspraken keep their rule (c15)", () => {
  const mk = (s: any, title: string, o: Record<string, unknown>) => s.store.createDate({ title, start: WALL_DAY, allDay: true, kind: "event", visibility: "family", status: "confirmed", ...o });

  it("c15: with Afspraken on only events someone attends show: own kid and kid-less ones, not other kids' and not unattended ones", async () => {
    const s = await setup();
    await ready(s);
    await mk(s, "Ev own attended", { kidId: s.k.loui, attend: true });
    await mk(s, "Ev none attended", { attend: true });
    await mk(s, "Ev own unattended", { kidId: s.k.loui, attend: false });
    await mk(s, "Ev other attended", { kidId: s.k.edial, attend: true });
    const wall = await s.wallText("Loui");
    expect(wall).toContain("Ev own attended");
    expect(wall).toContain("Ev none attended");
    expect(wall).not.toContain("Ev own unattended");
    expect(wall).not.toContain("Ev other attended");
  });

  it("c15: with Afspraken off no event shows at all, attended or not (positive control: a test still shows)", async () => {
    const s = await setup();
    await setOn(s, "event", "wall", false);
    await mk(s, "Ev own attended", { kidId: s.k.loui, attend: true });
    await mk(s, "Ev none attended", { attend: true });
    await seedKinds(s, "W", WALL_DAY, ["L"], ["test"]);
    const wall = await s.wallText("Loui");
    expect(wall).toContain(titleOf("W", "test"));
    expect(wall).not.toContain("Ev own attended");
    expect(wall).not.toContain("Ev none attended");
    expect(await s.printText("Loui")).not.toContain("Ev own attended");
  });
});

describe("HC-38 wall wiring: Verjaardagen, Deadlines, Overig (c16)", () => {
  it("c16: off by default: none of the three shows for the own kid, for kid-less items or for another kid (positive control: a test shows)", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "W", WALL_DAY, ["L", "E", "N"], ["birthday", "deadline", "other", "test"]);
    const wall = await s.wallText("Loui"), print = await s.printText("Loui");
    expect(wall).toContain(titleOf("W", "test"));
    for (const k of ["birthday", "deadline", "other"] as const) for (const w of ["L", "E", "N"] as const) {
      expect(wall, `wall ${k} ${w}`).not.toContain(titleOf("W", k, w));
      expect(print, `print ${k} ${w}`).not.toContain(titleOf("W", k, w));
    }
  });

  it("c16: switched on, each shows for the own kid and for kid-less items, tagged Verjaardag, Deadline, Overig; the other kid's items never show", async () => {
    for (const [kind, tag] of [["birthday", /Verjaardag/], ["deadline", /Deadline/], ["other", /Overig/]] as const) {
      const s = await setup();
      await setOn(s, kind, "wall", true);
      await seedKinds(s, "W", WALL_DAY, ["L", "E", "N"], [kind]);
      const json = await s.wallJson("Loui");
      const day = JSON.stringify(json.days[3]);
      expect(day, `${kind}: own kid`).toContain(titleOf("W", kind, "L"));
      expect(day, `${kind}: no kid`).toContain(titleOf("W", kind, "N"));
      expect(day, `${kind}: other kid`).not.toContain(titleOf("W", kind, "E"));
      const blocks = (json.days[3].blocks as any[]).filter((b) => String(b.title).includes(`W:${kind}:`));
      expect(blocks.length).toBe(2);
      for (const b of blocks) expect(String(b.tag), `${kind}: tag`).toMatch(tag);
      expect(await s.wallText("Edial"), `${kind}: Edial sees his own and the kid-less one`).toContain(titleOf("W", kind, "E"));
      expect(await s.wallText("Edial")).not.toContain(titleOf("W", kind, "L"));
    }
  });

  it("c16: switched on for the wall they also show in the print of that kid", async () => {
    const s = await setup();
    await setOn(s, "deadline", "wall", true);
    await seedKinds(s, "W", WALL_DAY, ["L", "E", "N"], ["deadline"]);
    const print = await s.printText("Loui");
    expect(print).toContain(titleOf("W", "deadline", "L"));
    expect(print).toContain(titleOf("W", "deadline", "N"));
    expect(print).not.toContain(titleOf("W", "deadline", "E"));
  });
});
