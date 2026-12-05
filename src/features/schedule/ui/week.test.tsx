import { describe, expect, it } from "vitest";
import type { VNode } from "preact";
import { DwsDates, SchemaWeek } from "./index";
import { weekGrid } from "../domain/week";
import type { ScheduleEntry } from "../domain/schedule";

type Node = VNode | string | number | boolean | null | undefined | Node[];
function text(n: Node): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(text).join(" ");
  const props = (n.props ?? {}) as Record<string, unknown>;
  if (typeof n.type === "function") return text((n.type as (p: unknown) => Node)(props));
  return text(props.children as Node);
}
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

const school = { id: "s", kid_id: "loui", title: "School", place: null, weekday: 1, start_time: "08:30", end_time: "14:30", day_part: null, valid_from: "2026-11-30", valid_until: null, skip_school_holidays: true, exceptions: [] } as ScheduleEntry;
const kids = [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }];

describe("SchemaWeek", () => {
  it("shows all seven days per kid, in order, with Niets gepland on the empty ones", () => {
    const s = squash(text(<SchemaWeek grid={weekGrid([school], [], "2026-11-30", kids)} today="2026-12-02" hasEntries={true} />));
    expect(s).toContain("Loui Maandag School 08:30-14:30 Dinsdag Niets gepland Woensdag Niets gepland");
    expect(s.match(/Niets gepland/g)).toHaveLength(6 + 7);
    expect(s.indexOf("Zondag")).toBeGreaterThan(s.indexOf("Zaterdag"));
    expect(s.split("Zondag")).toHaveLength(3);
    expect(s).not.toContain("Voeg School toe");
  });
  it("hints to add School when there are no entries at all, still showing the seven days", () => {
    const s = squash(text(<SchemaWeek grid={weekGrid([], [], "2026-11-30", kids)} today="2026-11-30" hasEntries={false} />));
    expect(s).toContain("Voeg School toe");
    expect(s.match(/Niets gepland/g)).toHaveLength(14);
  });
});

describe("DWS in Schema (HC-59)", () => {
  const dws = [{ day: "2026-12-01", kidId: "loui", from: "08:45", until: "14:45" }, { day: "2027-01-12", kidId: "loui", from: "08:45", until: "14:45" }];
  it("replaces Loui's School on a DWS day and leaves Edial's", () => {
    const edialSchool = { ...school, id: "e", kid_id: "edial" };
    const grid = weekGrid([school, edialSchool], [], "2026-11-30", kids, [{ day: "2026-12-01", kidId: "loui" }]);
    const s = squash(text(<SchemaWeek grid={grid} today="2026-12-02" hasEntries={true} dws={dws} />));
    expect(s).toContain("Dinsdag ⚑ DWS Day a Week School 08:45-14:45");
    expect(s).toContain("Maandag School 08:30-14:30");
  });
  it("lists every DWS date as a chip under Op andere dagen naar DWS, past ones dimmed", () => {
    const s = squash(text(<DwsDates dws={dws} today="2026-12-05" />));
    expect(s).toContain("Op andere dagen naar DWS");
    expect(s.match(/DWS (di|ma|wo|do|vr|za|zo)/g)).toHaveLength(2);
  });
});
