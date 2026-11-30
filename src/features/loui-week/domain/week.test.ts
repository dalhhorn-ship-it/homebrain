import { describe, expect, it } from "vitest";
import type { CardRow, DateRow } from "../../../core/model";
import { buildLouiWeek, mondayOf, PRINT_CSP, PRINT_SCRIPT, renderPrint } from "./week";

const d = (o: Partial<DateRow>): DateRow => ({ notes: "", id: "d", title: "t", start: "2026-12-03", end: null, all_day: true, kind: "event", kid_id: null, visibility: "family", dedup_key: "", confidence: null, status: "confirmed", attend: true, created_at: "", ...o });
const c = (o: Partial<CardRow>): CardRow => ({ position: 0, id: "c", system_key: null, title: "x", notes: "", due: "2026-12-03", owner: "Dan", status: "open", column: "", type: "taak", test_date_id: null, kid_id: null, created_at: "", ...o });

describe("loui week", () => {
  it("does not repeat the seeded School entries as schedule lines (the day already has its School line)", () => {
    const school = { id: "s", kid_id: "L", title: "School", place: null, weekday: 1, start_time: "08:30", end_time: "14:30", day_part: null, valid_from: "2026-11-30", valid_until: null, skip_school_holidays: true, exceptions: [] } as never;
    const karate = { id: "k", kid_id: "L", title: "Karate", place: null, weekday: 6, start_time: "09:45", end_time: "10:45", day_part: null, valid_from: "2026-11-30", valid_until: null, skip_school_holidays: false, exceptions: [] } as never;
    const w = buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [], cards: [], entries: [school, karate] });
    expect(w.days[0]!.school).toBe("School");
    expect(w.days.flatMap((x) => x.schedule.map((s) => s.text))).toEqual(["Karate - 09:45-10:45"]);
  });
  it("snaps to Monday", () => { expect(mondayOf("2026-12-06")).toBe("2026-11-30"); expect(mondayOf("2026-11-30")).toBe("2026-11-30"); });
  it("lists a test on its own day without its practise moments, excludes other kid and parent cards", () => {
    const w = buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [d({ id: "t", kind: "test", kid_id: "L", title: "Topo" }), d({ id: "e", kind: "test", kid_id: "E", title: "Breuk" })], cards: [c({ type: "oefenen", test_date_id: "t", kid_id: "L" }), c({ title: "Facturen" })] });
    expect(w.days[3]!.tests).toEqual([{ id: "t", title: "Topo" }]);
    const html = renderPrint(w);
    expect(html).not.toContain("Breuk");
    expect(html).not.toContain("Facturen");
  });
  it("a practise moment sits on its due day with a tick box, even when its test is in a later week, and is not repeated under the test", () => {
    const w = buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [d({ id: "t", kind: "test", kid_id: "L", title: "Topo", start: "2026-12-07" })], cards: [c({ type: "oefenen", test_date_id: "t", kid_id: "L", title: "Oefen zaterdag", due: "2026-12-05" })] });
    expect(w.days[5]!.practise).toEqual(["Oefen zaterdag"]);
    const html = renderPrint(w);
    expect(html).toMatch(/☐[^<]*<\/span> Oefenen: Oefen zaterdag/);
    expect(html.split("Oefen zaterdag")).toHaveLength(2);
  });
  it("the page has Afdrukken and a way back to Meer that are hidden in print, and its one script is allowed by hash", async () => {
    const html = renderPrint(buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [], cards: [] }));
    expect(html).toContain('<div class="noprint bar"><a class="back" href="/#meer">‹ Meer</a>');
    expect(html).toContain(">Afdrukken</button>");
    expect(html).toMatch(/@media print\{\.noprint\{display:none\}\}/);
    expect(html).toMatch(/@page\{size:A4/);
    const { createHash } = await import("node:crypto");
    expect(PRINT_CSP).toContain(`'sha256-${createHash("sha256").update(PRINT_SCRIPT).digest("base64")}'`);
    expect(html.match(/<script>([\s\S]*?)<\/script>/g)).toEqual([`<script>${PRINT_SCRIPT}</script>`]);
  });
  it("empty week and escaping", () => {
    const empty = renderPrint(buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [], cards: [] }));
    expect(empty).not.toContain("Geen toetsen");
    for (const day of ["Maandag", "Zondag"]) expect(empty).toContain(day);
    expect(empty).toContain("Niets belangrijks de 2 weken erna");
    const w = buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [d({ title: "<b>" })], cards: [] });
    expect(renderPrint(w)).toContain("&lt;b&gt;");
  });
  it("ignores proposed dates and work-visibility events", () => {
    const w = buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [d({ status: "proposed" }), d({ visibility: "work" })], cards: [] });
    expect(w.empty).toBe(true);
  });
});
