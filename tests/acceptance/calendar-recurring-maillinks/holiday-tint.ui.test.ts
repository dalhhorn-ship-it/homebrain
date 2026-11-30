// HC-28 criteria 1-2 (PRD calendar-recurring-maillinks): holiday / study-day tint and name in Kalender, through the Shell with fixtures.
// The PRD names no markup hook for the tint, so it is checked differentially: the day buttons of the month grid (aria-label per day) must
// carry a class/style/data-* signature that differs from a normal day, and the name must appear once in the grid. Not locked: palette
// contrast (c3), Overzicht row tint (c4), which need token / row names (manifest questions).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubFetch, textOf, type Mount, type N } from "../ipad-kanban-layout/harness";
import { dateRow, load } from "../ipad-kanban-layout/data";
import { goto, mountShell } from "../ipad-kanban-layout/shell";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

const BASE = new Set(["day", "out", "today", "selected"]);
const sig = (n: N) => JSON.stringify([
  String(n.props.class ?? n.props.className ?? "").split(/\s+/).filter((c) => c && !BASE.has(c)).sort(),
  n.props.style ?? null,
  Object.keys(n.props).filter((k) => k.startsWith("data-")).sort().map((k) => [k, n.props[k]]),
]);
const cell = (m: Mount, day: number) => {
  const hits = m.all((n) => n.tag === "button" && new RegExp(`(^|\\D)${day}\\s+dec`, "i").test(String(n.props["aria-label"] ?? "")));
  if (hits.length !== 1) throw new Error(`expected one day button for ${day} dec, found ${hits.length}`);
  return hits[0]!;
};
async function december(dates: any[]) {
  load({ dates });
  const m = await mountShell();
  await goto(m, "Kalender");
  for (let i = 0; i < 4 && !/december 2026/i.test(String(m.all((n) => n.props.role === "grid")[0]?.props["aria-label"])); i++) await m.click(m.button("Volgende")!);
  return m;
}

describe("HC-28 holiday tint (Kalender)", () => {
  it("c1: days 19..31 of a holiday Date 2026-12-19..2027-01-03 carry a tint different from a normal day and a normal weekend day; the name shows once", async () => {
    const m = await december([dateRow({ id: "h", title: "Kerstvakantie", start: "2026-12-19", end: "2027-01-03", kind: "holiday" })]);
    const normalWeekday = sig(cell(m, 15)), normalSaturday = sig(cell(m, 12));
    expect(sig(cell(m, 18))).toBe(normalWeekday);
    const holidayWeekdays = [21, 22, 23, 24, 28, 29, 30, 31].map((d) => sig(cell(m, d)));
    expect(new Set(holidayWeekdays).size).toBe(1);
    expect(holidayWeekdays[0]).not.toBe(normalWeekday);
    expect(sig(cell(m, 19))).not.toBe(normalSaturday);
    const grid = m.all((n) => n.props.role === "grid")[0]!;
    expect((textOf(grid).match(/Kerstvakantie/g) ?? []).length).toBe(1);
  });

  it("c2: a study_day Date is tinted and shows its name in Kalender", async () => {
    const m = await december([dateRow({ id: "s", title: "Studiedag leraren", start: "2026-12-16", kind: "study_day" })]);
    expect(sig(cell(m, 16))).not.toBe(sig(cell(m, 15)));
    expect(textOf(m.all((n) => n.props.role === "grid")[0]!)).toContain("Studiedag leraren");
  });
});
