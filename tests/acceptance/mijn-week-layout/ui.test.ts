// HC-51 (PRD mijn-week-layout c1, c2, c7 time line, c8, c11-c14): the Mijn week screen through the real Shell and the test renderer.
// There is NO layout engine: geometry is approximated from the shipped stylesheets (see tests/acceptance/mobile-ux-act-paths/helpers.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { PRINT_HINT } from "../../../src/features/my-week/print-hint";
import { ownLine } from "../mobile-ux-act-paths/helpers";
import { L, T, deepestWith, exact, css, holds, isSel, mountWeek, named, pathTo, printLink, tapArea, text, visibleName, gotoTab, type B, type Mount, type N } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const THEMES = ["Systeem", "Licht", "Donker"] as const;
const common = (a: N[], b: N[]) => { let r: N | undefined; for (let i = 0; i < Math.min(a.length, b.length) && a[i] === b[i]; i++) r = a[i]; return r; };
const blk = (start: string | null, end: string | null, title: string, tag: string): B => ({ start, end, title, tag });

describe("HC-51: theme toggle in the header row (c1)", () => {
  it("c1: the three choices form one group named Thema; Systeem is selected on a fresh device", async () => {
    const { m } = await mountWeek(L);
    const group = common(pathTo(m, exact(m, "Licht")!), pathTo(m, exact(m, "Donker")!))!;
    expect(group.props["aria-label"]).toBe("Thema");
    expect(isSel(exact(m, "Systeem")!)).toBe(true);
    expect(isSel(exact(m, "Licht")!)).toBe(false);
  });
});

describe("HC-51: one theme setting (c2)", () => {
  it("c2: a choice in the header toggle shows in Instellingen and after a reload, and only the theme key is written", async () => {
    const { m, mk } = await mountWeek(L);
    const keys: string[] = [];
    const set = localStorage.setItem.bind(localStorage);
    (localStorage as any).setItem = (k: string, v: string) => { keys.push(k); set(k, v); };
    await m.click(exact(m, "Licht")!);
    await m.settle();
    expect(localStorage.getItem("theme")).toBe("light");
    expect(keys.filter((k) => /theme|thema/i.test(k))).toEqual(["theme"]);
    expect(isSel(exact(m, "Licht")!), "header toggle shows Licht").toBe(true);
    await gotoTab(m, "Meer");
    await m.click(named(m, /^Instellingen/)[0]!);
    await m.settle();
    expect(isSel(exact(m, "Licht")!), "Instellingen shows Licht").toBe(true);
    const m2 = mk();
    await m2.settle();
    await gotoTab(m2, "Mijn week");
    await m2.settle();
    expect(isSel(exact(m2, "Licht")!), "after reload").toBe(true);
  });

  it("c2: and vice versa: Donker chosen in Instellingen is selected in the Mijn week header toggle", async () => {
    const { m } = await mountWeek(L);
    await gotoTab(m, "Meer");
    await m.click(named(m, /^Instellingen/)[0]!);
    await m.settle();
    await m.click(exact(m, "Donker")!);
    await m.settle();
    expect(localStorage.getItem("theme")).toBe("dark");
    await gotoTab(m, "Mijn week");
    await m.settle();
    expect(isSel(exact(m, "Donker")!), "header toggle").toBe(true);
    expect(isSel(exact(m, "Systeem")!)).toBe(false);
  });
});

describe("HC-51: the time line (c7)", () => {
  const days = { 0: [blk("08:30", "14:30", "Rekenles", "School"), blk("16:00", null, "Hockeyclub", "Sport"), blk(null, null, "Huiswerkklas", "BSO")] };
  it("c7: start and end read 08:30–14:30 with an en dash, a start alone reads 08:30, an untimed block has no time line", async () => {
    const { m } = await mountWeek(L, { days }, "Loui");
    const card = (title: string, tag: string) => visibleName(deepestWith(m, [title, tag])!);
    expect(card("Rekenles", "School")).toContain("08:30–14:30");
    expect(card("Hockeyclub", "Sport")).toContain("16:00");
    expect(card("Hockeyclub", "Sport")).not.toMatch(/16:00\s*[-–—]/);
    expect(card("Huiswerkklas", "BSO")).not.toMatch(/\d{1,2}[:.]\d{2}/);
  });
});

describe("HC-51: the print hint is a tooltip (c11)", () => {
  it("c11: 'Randloze afdruk' is not in the page, the print button has the hint as title and keeps aria-label 'Afdrukken (A4)'", async () => {
    const { m } = await mountWeek(L, { days: { 1: [blk("08:30", "14:30", "Rekenles", "School")] } });
    expect(text(m)).not.toContain("Randloze afdruk");
    const print = printLink(m)!;
    expect(print, "Afdrukken (A4)").toBeTruthy();
    expect(print.props.title).toBe(PRINT_HINT);
    expect(print.props["aria-label"] ?? visibleName(print)).toBe("Afdrukken (A4)");
  });
});

describe("HC-51: task progress (c12)", () => {
  const tasks = (n: number, done: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, title: `Taak nummer ${i + 1}`, done: i < done }));
  const bar = (m: Mount) => m.all((n) => n.props.role === "img" && /\d+ van \d+ taken klaar/.test(String(n.props["aria-label"] ?? "")))[0];

  it("c12: 5 tasks of which 2 are done (and 0 tasks) read '2 / 5 klaar' next to a progress bar for 2 of 5; with 0 tasks neither shows", async () => {
    const { m } = await mountWeek(L, { tasks: tasks(5, 2) }, "Loui");
    expect(text(m)).toContain("2 / 5 klaar");
    expect(bar(m)?.props["aria-label"]).toBe("2 van 5 taken klaar");
    const none = await mountWeek(L, { tasks: [] }, "Loui");
    expect(text(none.m), "0 tasks: no counter").not.toMatch(/\d+ \/ \d+ klaar/);
    expect(bar(none.m), "0 tasks: no bar").toBeUndefined();
  });

  it("c12: with more than 7 tasks the bar covers all of them", async () => {
    const { m } = await mountWeek(L, { tasks: tasks(9, 3) }, "Loui");
    expect(text(m)).toContain("3 / 9 klaar");
    expect(bar(m)?.props["aria-label"]).toBe("3 van 9 taken klaar");
  });
});
