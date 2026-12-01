// Parity (ADR 0018): the parent app's read-only Board and the wall (public/wall.js) show the same text per kid row and task panel for one fixture.
import { h } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { boot, find, flush } from "../../wall/wall-dom";
import { installEnv, Mount, P1, textOf, type N } from "../../../../tests/acceptance/mobile-ux-act-paths/helpers";
import { Board } from "./board";

afterEach(() => { vi.unstubAllGlobals(); });

const KIDS = [{ id: "E", name: "Edial" }, { id: "L", name: "Loui" }];
const mk = (kid: (typeof KIDS)[number], n: number) => ({
  kid, kids: KIDS, week: { monday: "2026-11-30", sunday: "2026-12-06", isoWeek: 49, label: "30 november t/m 6 december" }, today: "2026-12-02", prev: "2026-11-23", next: "2026-12-07",
  days: ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"].map((date, i) => ({
    date, note: i === 4 ? "Studiedag" : null, blocks: i % 2 ? [] : [{ start: "08:30", end: "14:30", title: `School ${kid.name}`, tag: "School" }, { start: null, end: null, title: "BSO", tag: "BSO" }],
  })),
  tasks: Array.from({ length: n }, (_, i) => ({ id: `${kid.id}${i}`, title: `Taak ${kid.name} ${i}`, due: "2026-12-03", done: i === 0, late: i === 1 })), more: n === 3 ? 2 : 0, progress: { done: 1, total: n },
});
const data = { weeks: [mk(KIDS[0]!, 2), mk(KIDS[1]!, 3)] };
const squash = (s: string) => s.replace(/\s+/g, "");
/** HC-51: the app card shows start\u2013end where the wall shows the start only; compare the start. */
const startOnly = (s: string) => s.replace(/\u2013\d\d:\d\d/g, "");

describe("Board parity with the wall (Allebei)", () => {
  it("shows the same text per kid row and per task panel", async () => {
    const wall = boot({ respond: () => ({ status: 200, body: data }) });
    await flush();
    const wallRows = find(wall.els["both"]!, (x) => x.className.startsWith("row kid-")).map((r) => squash(r.textContent));
    const wallPanels = find(wall.els["both"]!, (x) => x.className.startsWith("panel kid-")).map((r) => squash(r.textContent));
    installEnv(P1);
    const m = new Mount(h(Board as never, { data }));
    await m.settle();
    const cls = (n: N, re: RegExp) => re.test(String(n.props.class ?? ""));
    const rows = m.all((n) => cls(n, /^row kid-/)).map((n) => startOnly(squash(textOf(n))));
    const panels = m.all((n) => cls(n, /^panel kid-/)).map((n) => squash(textOf(n)));
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(wallRows);
    expect(panels).toEqual(wallPanels);
    expect(wallRows[0]).toContain("Vrij"); // sanity: the fixture exercises an empty cell
    expect(wallPanels[1]).toContain("+2meer");
  });

  it("has no tick controls: tasks are plain items showing done or open", async () => {
    installEnv(P1);
    const m = new Mount(h(Board as never, { data }));
    await m.settle();
    expect(m.all((n) => n.tag === "button" || n.props.role === "checkbox")).toHaveLength(0);
    expect(m.all((n) => /\btile\b/.test(String(n.props.class ?? "")) && /\bdone\b/.test(String(n.props.class ?? "")))).toHaveLength(2);
  });

  it("one kid renders the day columns and Weektaken", async () => {
    installEnv(P1);
    const m = new Mount(h(Board as never, { data: data.weeks[1]! }));
    await m.settle();
    expect(m.all((n) => /^day\b/.test(String(n.props.class ?? "")))).toHaveLength(7);
    expect(textOf(m.all((n) => n.tag === "section" && /tasks/.test(String(n.props.class ?? "")))[0]!)).toContain("Weektaken");
  });

  it("HC-51: stacked card with start\u2013end, segmented progress, kid border classes in the single view", async () => {
    installEnv(P1);
    const m = new Mount(h(Board as never, { data: data.weeks[1]! }));
    await m.settle();
    expect(textOf(m.all((n) => /\btime\b/.test(String(n.props.class ?? "")))[0]!)).toBe("08:30\u201314:30");
    expect(m.all((n) => /\bseg-i\b/.test(String(n.props.class ?? "")))).toHaveLength(3);
    expect(m.all((n) => /\bseg-i on\b/.test(String(n.props.class ?? "")))).toHaveLength(1);
    expect(m.all((n) => /^day kid-b/.test(String(n.props.class ?? "")))).toHaveLength(7);
    expect(m.all((n) => /^tasks kid-b/.test(String(n.props.class ?? "")))).toHaveLength(1);
  });
});
