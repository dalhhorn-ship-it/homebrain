// HC-59: DWS dates (migration 0031), the quiet kind and the one-Date-per-day merge.
import data from "../../data/dws/dws-2027.json";
import { importDws, type DwsFile } from "../features/dws/server";
import { beforeEach, describe, expect, it } from "vitest";
import { buildLouiWeek } from "../features/loui-week/domain/week";
import { buildMyWeek } from "../features/my-week/domain/my-week";
import { studyDays, weekGrid } from "../features/schedule/domain/week";
import { isQuietKind } from "../features/invites/domain/targets";
import { fixedClock } from "../platform/clock";
import { applyMigrations } from "../platform/migrate";
import { NodeSqliteDb } from "../platform/node-sqlite";
import { createStore, type Store } from "./index";

let db: NodeSqliteDb;
let store: Store;
beforeEach(async () => { db = new NodeSqliteDb(); applyMigrations(db); store = createStore(db, fixedClock("2026-12-05T10:00:00Z")); await importDws(store, data as DwsFile); });

describe("DWS data", () => {
  it("loads the 19 Tuesdays, 08:45-14:45 local, quiet, for Loui only", async () => {
    const rows = (await store.listDates()).filter((d) => d.kind === "dws");
    expect(rows).toHaveLength(19);
    for (const d of rows) {
      expect(new Date(`${d.start.slice(0, 10)}T12:00:00Z`).getUTCDay()).toBe(2);
      expect(d).toMatchObject({ title: "Day a Week School", kid_id: "loui", all_day: false, status: "confirmed", attend: false });
      const t = (iso: string) => new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
      expect([t(d.start), t(d.end!)]).toEqual(["08:45", "14:45"]);
    }
    expect(isQuietKind("dws")).toBe(true);
  });
  it("re-running the load adds nothing and starts empty without it", async () => {
    expect(await importDws(store, data as DwsFile)).toMatchObject({ created: 0, skipped: 19, errors: [] });
    expect((await store.listDates()).filter((d) => d.kind === "dws")).toHaveLength(19);
  });
  it("a mail or import Date titled Day a Week School merges into the seeded day", async () => {
    const r = await store.createDate({ title: "Day a Week School", start: "2027-01-12T07:45:00Z", kind: "event", kidId: "loui", visibility: "family", status: "proposed" });
    expect(r.created).toBe(false);
    expect(r.date.kind).toBe("dws");
    expect((await store.listDates()).filter((d) => d.start.startsWith("2027-01-12"))).toHaveLength(1);
  });
  it("only the exact DWS title for Loui or no kid merges; other titles and kids are left alone", async () => {
    const mk = (title: string, kidId: string | null) => store.createDate({ title, start: "2027-02-02T09:00:00Z", kind: "event", kidId, visibility: "family", status: "proposed" });
    const a = await mk("Ouderavond DWS", null);
    expect(a.created).toBe(true);
    expect(a.date).toMatchObject({ title: "Ouderavond DWS", kind: "event", kid_id: null });
    const b = await mk(" dws ", "edial");
    expect(b.date).toMatchObject({ title: "dws", kind: "event", kid_id: "edial" });
    const d = await mk("Day a Week School", "edial"); // full title: the one Date, whatever group the mail named (c13)
    expect(d).toMatchObject({ created: false, date: { kind: "dws", kid_id: "loui" } });
    const c = await mk("DWS", null);
    expect(c.date).toMatchObject({ title: "Day a Week School", kind: "dws", kid_id: "loui" });
  });
  it("hides School on a DWS day and shows a DWS block in Mijn week and the print", async () => {
    const dates = await store.listDates();
    const school = { id: "s1", kid_id: "loui", title: "School", place: null, weekday: 2, start_time: "08:30", end_time: "14:30", day_part: null, valid_from: "2026-08-01", valid_until: null, skip_school_holidays: false, exceptions: [] } as never;
    const grid = weekGrid([school], [], "2027-01-11", [{ id: "loui", name: "Loui" }], studyDays(dates))[0]!;
    expect(grid.days[1]!.items).toHaveLength(0);
    expect(grid.days[2]!.items).toHaveLength(0);
    const w = buildMyWeek({ monday: "2027-01-11", today: "2027-01-11", kid: { id: "loui", name: "Loui" }, kids: [], dates, cards: [], entries: [school] });
    expect(w.days[1]!.blocks).toEqual([{ start: "08:45", end: "14:45", title: "Day a Week School", tag: "DWS" }]);
    const edial = buildMyWeek({ monday: "2027-01-11", today: "2027-01-11", kid: { id: "edial", name: "Edial" }, kids: [], dates, cards: [], entries: [] });
    expect(edial.days[1]!.blocks).toEqual([]);
    const lw = buildLouiWeek({ monday: "2027-01-11", dates, cards: [], kid: "loui" });
    expect(lw.days[1]).toMatchObject({ school: null, dwsText: "Day a Week School 08:45-14:45" });
    expect(lw.days[0]!.school).toBe("School");
  });
});
