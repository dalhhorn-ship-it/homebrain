// HC-51 (PRD mijn-week-layout c5, c6, c7 order half): one block order everywhere. Public surface only: buildMyWeek, renderPrint, buildWeekmail
// (src/features/my-week/domain) and GET /api/wall/week (ADR 0016).
import { describe, expect, it } from "vitest";
import type { CardRow, DateRow } from "../../../src/core/model";
import type { ScheduleEntry } from "../../../src/features/schedule/domain/schedule";
import { buildMyWeek } from "../../../src/features/my-week/domain/my-week";
import { renderPrint } from "../../../src/features/my-week/domain/print";
import { buildWeekmail } from "../../../src/features/my-week/domain/weekmail";
import { createEntry } from "../calendar-recurring-maillinks/helpers";
import { date as seedDate, setup, wallWeek } from "../wallboard-my-week/helpers";

const L = { id: "L", name: "Loui" }, E = { id: "E", name: "Edial" };
const MON = "2026-12-07";
const entry = (o: Partial<ScheduleEntry>): ScheduleEntry => ({ id: "e", kid_id: "L", title: "School", place: "x", weekday: 1, start_time: "08:30", end_time: "14:30", day_part: null, valid_from: "2026-01-01", valid_until: null, skip_school_holidays: true, exceptions: [], ...o });
const dateRow = (o: Partial<DateRow>): DateRow => ({ id: "d", title: "t", start: "2026-12-07", end: null, all_day: true, kind: "test", kid_id: "L", visibility: "family", dedup_key: "k", confidence: null, status: "confirmed", attend: true, created_at: "x", ...o });
const build = (o: object = {}) => buildMyWeek({ monday: MON, today: "2026-12-09", kid: L, kids: [L, E], dates: [], cards: [] as CardRow[], entries: [], ...o });
const titles = (w: ReturnType<typeof build>) => w.days[0]!.blocks.map((b) => b.title);
const untimed = (id: string, title: string, day_part: ScheduleEntry["day_part"]) => entry({ id, title, start_time: null, end_time: null, day_part });

const TIMED = [entry({ id: "s" }), untimed("b", "BSO Opvang", "middag"), entry({ id: "v", title: "Voetbal", start_time: "16:00", end_time: "17:00" }), entry({ id: "x", title: "Bsoep", start_time: "07:00", end_time: "07:30" })];

describe("HC-51: block order (domain)", () => {
  it("c5: Bsoep 07:00, School 08:30, Voetbal 16:00, then the untimed BSO", () => {
    expect(titles(build({ entries: TIMED }))).toEqual(["Bsoep", "School", "Voetbal", "BSO Opvang"]);
  });

  it("c6: two untimed blocks of the same day part come after every timed block, alphabetical", () => {
    const w = build({ entries: [untimed("1", "BSO Hockey", "middag"), untimed("2", "BSO Computer", "middag"), entry({ id: "s" }), entry({ id: "v", title: "Voetbal", start_time: "16:00", end_time: "17:00" })] });
    expect(titles(w)).toEqual(["School", "Voetbal", "BSO Computer", "BSO Hockey"]);
  });

  it("c6: untimed blocks go by day part (ochtend, middag, avond, then none), not by title", () => {
    const w = build({
      entries: [untimed("1", "Muziek", "avond"), untimed("2", "Zwemmen", "ochtend"), untimed("3", "Bso Aa", "middag"), entry({ id: "s" })],
      dates: [dateRow({ id: "z", title: "Zebra toets" }), dateRow({ id: "a", title: "Aardrijkskunde toets" })],
    });
    expect(titles(w)).toEqual(["School", "Zwemmen", "Bso Aa", "Muziek", "Aardrijkskunde toets", "Zebra toets"]);
  });

  it("c6: an all-day Toets sorts after the timed lessons and the untimed day-part blocks", () => {
    const w = build({ entries: [entry({ id: "s" }), untimed("1", "Opvang", "avond")], dates: [dateRow({ title: "Toets Engels" })] });
    expect(titles(w)).toEqual(["School", "Opvang", "Toets Engels"]);
  });
});

describe("HC-51: the same order in print and weekmail (c7)", () => {
  const order = (text: string) => ["Bsoep", "School", "Voetbal"].map((t) => text.indexOf(t));
  const week = () => build({ entries: TIMED });

  it("c7: the A4 print page lists Bsoep, School, Voetbal and then the untimed BSO Opvang", () => {
    const html = renderPrint([week()]);
    const body = html.replace(/<style[\s\S]*?<\/style>/g, "");
    const at = ["Bsoep", "School", "Voetbal", "BSO Opvang"].map((t) => body.indexOf(t));
    expect(at.every((i) => i >= 0), JSON.stringify(at)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("c7: the Saturday mail (text and html) lists Bsoep, School, Voetbal and then the untimed BSO Opvang", () => {
    const mail = buildWeekmail({ weeks: [week()], appUrl: "https://home.example" });
    for (const [name, body] of [["text", mail.text], ["html", mail.html.replace(/<style[\s\S]*?<\/style>/g, "")]] as const) {
      const [a, b, c] = order(body);
      const bso = body.indexOf("BSO Opvang");
      expect(a, `${name}: Bsoep`).toBeGreaterThanOrEqual(0);
      expect(a, name).toBeLessThan(b!);
      expect(b, name).toBeLessThan(c!);
      expect(bso, `${name}: BSO block`).toBeGreaterThan(c!);
    }
  });
});

describe("HC-51: the same order on the wall (c7)", () => {
  it("c7: GET /api/wall/week puts an all-day Toets after the timed Schema entries of the same day", async () => {
    const s = await setup();
    expect((await createEntry(s, { kid: s.k.loui, title: "Voetbal training", weekday: 3, start: "16:00", end: "17:15", from: "2026-11-01", skip: false })).status).toBeLessThan(300);
    expect((await createEntry(s, { kid: s.k.loui, title: "School", weekday: 3, start: "08:30", end: "14:30", from: "2026-11-01", skip: false })).status).toBeLessThan(300);
    await seedDate(s, "Toets Aardrijkskunde", "2026-12-02", "test", { kidId: s.k.loui });
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    const blocks = w.json.days[2].blocks as { start: string | null; title: string }[];
    const toets = blocks.findIndex((b) => b.title === "Toets Aardrijkskunde");
    expect(toets, "the Toets is shown").toBeGreaterThanOrEqual(0);
    expect(blocks.filter((b) => b.start).map((b) => b.title)).toContain("Voetbal training");
    blocks.forEach((b, i) => { if (b.start) expect(i, `${b.title} (timed) before the untimed Toets`).toBeLessThan(toets); });
    expect(blocks.map((b) => b.start).filter(Boolean), "timed blocks ascending").toEqual(blocks.map((b) => b.start).filter(Boolean).sort());
  });
});
