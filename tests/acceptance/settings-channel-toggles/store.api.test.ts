// HC-38 slice 1 (PRD settings-channel-toggles c1 settings part, c8, c9, c10, c12, c13): the settings store, API, audit and restore.
// All route/field names sit behind the NOT_NAMED adapters in helpers.ts; until ADR 0017 fills them every test here errors inside its body.
import { describe, expect, it } from "vitest";
import { A, APPLICABLE, B, KNOWN_DEFAULTS, NOT_APPLICABLE, auditEntries, cell, mailText, matrixOf, matrixResponse, putSwitch, restoreDefaults, seedLegacyRow, setOn, setup, snapshot } from "./helpers";

describe("HC-38 slice 1: defaults", () => {
  it("c1: on a fresh install every cell equals the PRD table (Agenda: Studiedagen/Vakanties/Verjaardagen/Afspraken on, Toetsen/Deadlines/Overig off; Wandscherm off for Verjaardagen/Deadlines/Overig, else on; Weekmail all on)", async () => {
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

describe("HC-38 slice 1: change log", () => {
  it("c10: a change by Dan logs who, when, kind, channel, old and new; a change by Partner logs Partner", async () => {
    const s = await setup("2026-11-29T10:00:00+01:00");
    await setOn(s, "test", "agenda", true, s.cookieA);
    s.at("2026-11-29T11:30:00+01:00");
    await setOn(s, "study_day", "wall", false, s.cookieB);
    const log = await auditEntries(s);
    const one = log.find((e) => e.kind === "test" && e.channel === "agenda");
    const two = log.find((e) => e.kind === "study_day" && e.channel === "wall");
    expect(one, "entry for test/agenda").toBeTruthy();
    expect(two, "entry for study_day/wall").toBeTruthy();
    expect([one!.old, one!.new]).toEqual([false, true]);
    expect(one!.who).toMatch(/dan|parent-a/i);
    expect(Math.abs(Date.parse(one!.at) - Date.parse("2026-11-29T10:00:00+01:00"))).toBeLessThan(5 * 60_000);
    expect([two!.old, two!.new]).toEqual([true, false]);
    expect(two!.who).toMatch(/partner|parent-b/i);
    expect(Math.abs(Date.parse(two!.at) - Date.parse("2026-11-29T11:30:00+01:00"))).toBeLessThan(5 * 60_000);
  });

  it("c10: rejected requests (400, 401) leave no log entry", async () => {
    const s = await setup();
    await setOn(s, "test", "agenda", true); // positive control: the log works
    const before = (await auditEntries(s)).length;
    expect(before).toBeGreaterThan(0);
    await putSwitch(s, s.cookieA, "nonsense", "wall", true);
    await putSwitch(s, s.cookieA, "schedule", "agenda", true);
    await putSwitch(s, undefined, "test", "wall", false);
    expect((await auditEntries(s)).length).toBe(before);
  });

  it("c10: the log shown with the matrix keeps the last 20 entries, the newest among them", async () => {
    const s = await setup();
    for (let i = 0; i < 12; i++) { await setOn(s, "test", "agenda", true); await setOn(s, "test", "agenda", false); }
    await setOn(s, "deadline", "agenda", true);
    const log = await auditEntries(s);
    expect(log).toHaveLength(20);
    expect(log.some((e) => e.kind === "deadline" && e.channel === "agenda" && e.new === true), "newest entry is kept").toBe(true);
  });

  it("c10: the log is its own: the Automatisering run log does not change and a digest sent after a change is identical to one sent without it", async () => {
    const s = await setup();
    const runs = async () => JSON.stringify(await (await s.t.request("/api/app/runs", { headers: s.hdr(s.cookieA) })).json().catch(() => null));
    const base = await setup();
    const digestOf = async (x: typeof s) => (await x.mails()).digest.map((m) => mailText(m));
    const before = await runs();
    const plain = await digestOf(base);
    await setOn(s, "test", "agenda", true); // an Agenda change does not touch what the digest shows
    expect(await runs()).toBe(before);
    expect(await digestOf(s)).toEqual(plain);
    expect((await auditEntries(s)).length, "positive control: the change was logged").toBeGreaterThan(0);
  });
});

describe("HC-38 slice 1: Standaard herstellen", () => {
  it("c12: restoring returns all cells to their defaults and records exactly one log entry", async () => {
    const s = await setup();
    const fresh = snapshot(await matrixOf(s));
    await setOn(s, "test", "agenda", true);
    await setOn(s, "test", "wall", false);
    await setOn(s, "study_day", "weekmail", false);
    await setOn(s, "schedule", "wall", false);
    await setOn(s, "deadline", "wall", true);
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

describe("HC-38 storage", () => {
  it("c17: the settings table is unchanged and the one new migration (0026) adds one table for the change log", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const files = readdirSync("migrations").filter((f) => /^0026_.*\.sql$/.test(f));
    expect(files, "exactly one migration 0026").toHaveLength(1);
    const sql = readFileSync(`migrations/${files[0]}`, "utf8").replace(/--.*$/gm, "");
    expect((sql.match(/CREATE\s+TABLE/gi) ?? []).length, "one new table").toBe(1);
    expect(sql).not.toMatch(/ALTER\s+TABLE|DROP\s+(TABLE|INDEX)|DELETE\s+FROM|UPDATE\s+\w+\s+SET|calendar_settings/i);
    const s = await setup();
    const cols = (await s.t.db.prepare("PRAGMA table_info(calendar_settings)").all()).results.map((r: any) => r.name);
    expect(cols, "the HC-23 table keeps its columns").toEqual(["calendar", "kind", "enabled", "updated_by", "updated_at"]);
    await setOn(s, "test", "agenda", true);
    const row = await s.t.db.prepare("SELECT enabled FROM calendar_settings WHERE calendar = 'family' AND kind = 'test'").first();
    expect(row?.enabled, "the Agenda column is stored in the HC-23 table").toBe(1);
  });
});
