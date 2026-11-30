// HC-38 slice 1 (PRD settings-channel-toggles c1 settings part, c8, c9, c10, c12, c13): the settings store, API, audit and restore.
// All route/field names sit behind the NOT_NAMED adapters in helpers.ts; until ADR 0017 fills them every test here errors inside its body.
import { describe, expect, it } from "vitest";
import { A, APPLICABLE, B, KNOWN_DEFAULTS, NOT_APPLICABLE, auditEntries, cell, matrixOf, matrixResponse, putSwitch, restoreDefaults, seedLegacyRow, setOn, setup, snapshot } from "./helpers";

describe("HC-38 slice 1: defaults", () => {
  it("c1: on a fresh install every cell the PRD states equals today's behaviour (Agenda: Studiedagen/Vakanties/Verjaardagen/Afspraken on, Toetsen/Deadlines/Overig off; Wandscherm and Weekmail as in the table)", async () => {
    const s = await setup();
    const m = await matrixOf(s);
    for (const [k, c, on] of KNOWN_DEFAULTS) expect(cell(m, k, c), `${k} in ${c}`).toBe(on);
  });

  it("c1: a switch that is flipped and flipped back leaves the matrix as it was (no side effect on other cells)", async () => {
    const s = await setup();
    const before = snapshot(await matrixOf(s));
    await setOn(s, "test", "agenda", true);
    expect(cell(await matrixOf(s), "test", "agenda")).toBe(true);
    await setOn(s, "test", "agenda", false);
    expect(snapshot(await matrixOf(s))).toBe(before);
  });
});

describe("HC-38 slice 1: validation and access", () => {
  it("c8: a PUT for a not-applicable cell (Schema, Taken, Oefenen, Meenemen in Agenda) answers 400 and stores nothing", async () => {
    const s = await setup();
    const before = snapshot(await matrixOf(s));
    for (const [k, c] of NOT_APPLICABLE) for (const on of [true, false]) expect((await putSwitch(s, s.cookieA, k, c, on)).status, `${k} in ${c} = ${on}`).toBe(400);
    expect(snapshot(await matrixOf(s))).toBe(before);
    // positive control: an applicable cell next to them is accepted, so the 400s are not a dead route
    expect((await putSwitch(s, s.cookieA, "test", "agenda", true)).status).toBe(200);
  });

  it("c9: an unknown kind or channel answers 400 and nothing is stored", async () => {
    const s = await setup();
    const before = snapshot(await matrixOf(s));
    expect((await putSwitch(s, s.cookieA, "nonsense", "wall", true)).status).toBe(400);
    expect((await putSwitch(s, s.cookieA, "practise", "wall", true)).status).toBe(400);
    expect((await putSwitch(s, s.cookieA, "test", "push", true)).status).toBe(400);
    expect((await putSwitch(s, s.cookieA, "test", "whatsapp", true)).status).toBe(400);
    expect(snapshot(await matrixOf(s))).toBe(before);
  });

  it("c9: unauthenticated GET and PUT answer 401 and store nothing; a signed-in parent gets 200 for both", async () => {
    const s = await setup();
    expect((await matrixResponse(s, undefined)).status).toBe(401);
    expect((await putSwitch(s, undefined, "test", "wall", false)).status).toBe(401);
    expect(cell(await matrixOf(s), "test", "wall")).toBe(true);
    expect((await matrixResponse(s, s.cookieA)).status).toBe(200);
    expect((await putSwitch(s, s.cookieA, "test", "wall", false)).status).toBe(200);
  });

  it("c9: the setting is per household: either signed-in parent may change any applicable cell and both see the same matrix", async () => {
    const s = await setup();
    await setOn(s, "test", "agenda", true, s.cookieA);
    await setOn(s, "deadline", "agenda", true, s.cookieB);
    await setOn(s, "study_day", "wall", false, s.cookieB);
    const a = await matrixOf(s, s.cookieA), b = await matrixOf(s, s.cookieB);
    expect(snapshot(a)).toBe(snapshot(b));
    expect(cell(a, "test", "agenda")).toBe(true);
    expect(cell(a, "deadline", "agenda")).toBe(true);
    expect(cell(a, "study_day", "wall")).toBe(false);
  });

  it("c9: every applicable cell can be switched off and on again and the change persists (positive control for all cells)", async () => {
    const s = await setup();
    for (const [k, c] of APPLICABLE) {
      const was = cell(await matrixOf(s), k, c);
      await setOn(s, k, c, !was);
      expect(cell(await matrixOf(s), k, c), `${k} in ${c} flipped`).toBe(!was);
      await setOn(s, k, c, !!was);
      expect(cell(await matrixOf(s), k, c), `${k} in ${c} back`).toBe(!!was);
    }
  });
});

describe("HC-38 slice 1: audit", () => {
  it("c10: a change by Dan logs who, when, kind, channel, old and new; a change by Partner logs Partner", async () => {
    const s = await setup("2026-11-29T10:00:00+01:00");
    const before = (await auditEntries(s)).length;
    await setOn(s, "test", "agenda", true, s.cookieA);
    s.at("2026-11-29T11:30:00+01:00");
    await setOn(s, "study_day", "wall", false, s.cookieB);
    const added = (await auditEntries(s)).slice(before);
    expect(added).toHaveLength(2);
    const [one, two] = added;
    expect(one!.kind).toBe("test");
    expect(one!.channel).toMatch(/agenda/i);
    expect(one!.old).toBe(false);
    expect(one!.new).toBe(true);
    expect(JSON.stringify(one!.who)).toMatch(/dan|parent-a/i);
    expect(Math.abs(Date.parse(one!.at) - Date.parse("2026-11-29T10:00:00+01:00"))).toBeLessThan(24 * 3600_000);
    expect(two!.kind).toBe("study_day");
    expect(two!.channel).toMatch(/wand|wall/i);
    expect(two!.old).toBe(true);
    expect(two!.new).toBe(false);
    expect(JSON.stringify(two!.who)).toMatch(/partner|parent-b/i);
    expect(Date.parse(two!.at)).toBeGreaterThan(Date.parse(one!.at) - 1);
  });

  it("c10: rejected requests (400, 401) leave no audit entry", async () => {
    const s = await setup();
    await setOn(s, "test", "agenda", true); // positive control: the log works
    const before = (await auditEntries(s)).length;
    expect(before).toBeGreaterThan(0);
    await putSwitch(s, s.cookieA, "nonsense", "wall", true);
    await putSwitch(s, s.cookieA, "schedule", "agenda", true);
    await putSwitch(s, undefined, "test", "wall", false);
    expect((await auditEntries(s)).length).toBe(before);
  });
});

describe("HC-38 slice 1: Standaard herstellen", () => {
  it("c12: restoring returns all cells to their defaults and records exactly one audit entry", async () => {
    const s = await setup();
    const fresh = snapshot(await matrixOf(s));
    await setOn(s, "test", "agenda", true);
    await setOn(s, "test", "wall", false);
    await setOn(s, "study_day", "weekmail", false);
    await setOn(s, "schedule", "wall", false);
    await setOn(s, "deadline", "wall", !cell(await matrixOf(s), "deadline", "wall"));
    expect(snapshot(await matrixOf(s)), "positive control: the changes took").not.toBe(fresh);
    const before = (await auditEntries(s)).length;
    expect((await restoreDefaults(s, s.cookieA)).status).toBe(200);
    const m = await matrixOf(s);
    expect(snapshot(m)).toBe(fresh);
    for (const [k, c, on] of KNOWN_DEFAULTS) expect(cell(m, k, c), `${k} in ${c}`).toBe(on);
    expect((await auditEntries(s)).length - before).toBe(1);
  });

  it("c12: restoring needs a signed-in parent (401 otherwise) and changes nothing", async () => {
    const s = await setup();
    await setOn(s, "test", "agenda", true);
    expect((await restoreDefaults(s, undefined)).status).toBe(401);
    expect(cell(await matrixOf(s), "test", "agenda")).toBe(true);
  });
});

describe("HC-38 slice 1: HC-23 data becomes the Agenda column", () => {
  it("c13: existing HC-23 family rows show as the Agenda column; untouched kinds keep their defaults", async () => {
    const s = await setup();
    await seedLegacyRow(s, "family", "test", true);
    await seedLegacyRow(s, "family", "study_day", false);
    await seedLegacyRow(s, "family", "deadline", true);
    const m = await matrixOf(s);
    expect(cell(m, "test", "agenda")).toBe(true);
    expect(cell(m, "study_day", "agenda")).toBe(false);
    expect(cell(m, "deadline", "agenda")).toBe(true);
    expect(cell(m, "holiday", "agenda")).toBe(true);
    expect(cell(m, "other", "agenda")).toBe(false);
    // the old rows touch only the Agenda column
    expect(cell(m, "test", "wall")).toBe(true);
    expect(cell(m, "study_day", "weekmail")).toBe(true);
  });

  it("c13: personal HC-23 rows (dan, partner) do not leak into the matrix: it has no per-parent cells", async () => {
    const s = await setup();
    await seedLegacyRow(s, "dan", "test", true);
    await seedLegacyRow(s, "partner", "holiday", false);
    const m = await matrixOf(s);
    expect(cell(m, "test", "agenda"), "family row untouched by Dan's personal row").toBe(false);
    expect(cell(m, "holiday", "agenda"), "family row untouched by Partner's personal row").toBe(true);
    void A; void B;
  });
});
