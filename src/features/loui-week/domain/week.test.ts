import { describe, expect, it } from "vitest";
import type { CardRow, DateRow } from "../../../core/model";
import { buildLouiWeek, mondayOf, renderPrint } from "./week";

const d = (o: Partial<DateRow>): DateRow => ({ id: "d", title: "t", start: "2026-12-03", end: null, all_day: true, kind: "event", kid_id: null, visibility: "family", dedup_key: "", confidence: null, status: "confirmed", attend: true, created_at: "", ...o });
const c = (o: Partial<CardRow>): CardRow => ({ position: 0, id: "c", system_key: null, title: "x", notes: "", due: "2026-12-03", owner: "Dan", status: "open", column: "", type: "taak", test_date_id: null, kid_id: null, created_at: "", ...o });

describe("loui week", () => {
  it("snaps to Monday", () => { expect(mondayOf("2026-12-06")).toBe("2026-11-30"); expect(mondayOf("2026-11-30")).toBe("2026-11-30"); });
  it("pads practise boxes to 2, excludes other kid and parent cards", () => {
    const w = buildLouiWeek({ monday: "2026-11-30", kid: "L", dates: [d({ id: "t", kind: "test", kid_id: "L", title: "Topo" }), d({ id: "e", kind: "test", kid_id: "E", title: "Breuk" })], cards: [c({ type: "oefenen", test_date_id: "t", kid_id: "L" }), c({ title: "Facturen" })] });
    expect(w.days[3]!.tests).toEqual([{ id: "t", title: "Topo", boxes: ["x", ""] }]);
    const html = renderPrint(w);
    expect(html).not.toContain("Breuk");
    expect(html).not.toContain("Facturen");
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
