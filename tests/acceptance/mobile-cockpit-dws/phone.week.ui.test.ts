// HC-58 (PRD mobile-cockpit-dws, slice 2, criteria 4-7): Mijn week on a phone is a vertical day-by-day list. Real Shell, real Mijn week tab, shipped CSS
// (public/tokens.css, app.css, board.css) through the fake-browser renderer of tests/acceptance/mobile-ux-act-paths/helpers.ts. The week data is the public
// answer shape of GET /my-week/week ({ weeks: [MyWeek, MyWeek] } for Allebei), served as a fixture; the test week 2026-11-23..29 has no DWS date.
// Tablet/laptop/print/wall 'as before' (second half of c7) passes before the build, so it is not admitted here; it stays covered by the HC-37/HC-40/HC-48 suites.
// APPROXIMATED, not a browser: "scrolled into view" and real overflow cannot be observed here; widths come from resolved CSS (manual on a phone).
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, computed, fixtures, gotoTab, installEnv, loadAll, mountApp, pathTo, px, visibleName, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const BOARD_CSS = readFileSync("public/board.css", "utf8");
const KIDS = [{ id: "k-loui", name: "Loui" }, { id: "k-edial", name: "Edial" }];
const LONG = "Presentatie over de watervoorziening in Nederland voorbereiden met kaart, foto's en een korte quiz voor de klas";
type Blk = { start: string | null; end: string | null; title: string; tag: string };
const day = (i: number, blocks: Blk[] = [], note: string | null = null) => ({ date: `2026-11-${23 + i}`, note, blocks });
function model(kid: { id: string; name: string }, days: ReturnType<typeof day>[], tasks: unknown[] = []) {
  return {
    kid, kids: KIDS, today: "2026-11-25", week: { monday: "2026-11-23", sunday: "2026-11-29", isoWeek: 48, label: "23 - 29 november" }, prev: "2026-11-16", next: "2026-11-30",
    days, tasks, more: 0, progress: { done: 0, total: tasks.length },
  };
}
const loui = (over: Record<number, ReturnType<typeof day>> = {}) => model(KIDS[0]!, Array.from({ length: 7 }, (_, i) => over[i] ?? day(i)), [{ id: "t1", title: "Spelling oefenen", due: "2026-11-26", done: false, late: false }]);
const edial = (over: Record<number, ReturnType<typeof day>> = {}) => model(KIDS[1]!, Array.from({ length: 7 }, (_, i) => over[i] ?? day(i)), [{ id: "t2", title: "Rekenblad af", due: "2026-11-27", done: true, late: false }]);

async function open(vp: VP, weeks: unknown[]) {
  installEnv(vp); loadAll();
  fixtures["/my-week/week"] = weeks.length > 1 ? { weeks } : weeks[0];
  const m = await mountApp(vp);
  await gotoTab(m, "Mijn week");
  await m.settle();
  return m;
}
const cards = (m: Mount) => m.all((n) => n.tag === "section" && typeof n.props["aria-labelledby"] === "string" && /^(ma|di|wo|do|vr|za|zo)\b/i.test(headerOf(m, n)));

const headerOf = (m: Mount, sec: N) => { const h = (m as any).all((n: N) => n.props.id === sec.props["aria-labelledby"])[0] as N | undefined; return h ? visibleName(h) : ""; };
const card = (m: Mount, i: number) => cards(m)[i]!;
const WEEK = [/^ma\b.*\b23\b/i, /^di\b.*\b24\b/i, /^wo\b.*\b25\b/i, /^do\b.*\b26\b/i, /^vr\b.*\b27\b/i, /^za\b.*\b28\b/i, /^zo\b.*\b29\b/i];

const school = (title = "School"): Blk => ({ start: "08:30", end: "14:30", title, tag: "School" });
const BASE = {
  1: day(1, [{ start: "15:00", end: "17:00", title: "BSO Loui dinsdag", tag: "BSO" }]),
  2: day(2, [school("School Loui"), { start: "16:00", end: "17:15", title: "Voetbal Loui", tag: "Sport" }, { start: null, end: null, title: LONG, tag: "Toets" }]),
};

describe("HC-58 c4: day cards on a phone of 360 px", () => {
  it("c4: no element is declared wider than the viewport, and no sideways scroller holds a wider board (360px)", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    expect(cards(m).length, "day cards exist").toBe(7);
    for (const n of m.all(() => true)) {
      const st = computed(pathTo(m, n), P1.w, BOARD_CSS);
      for (const k of ["width", "min-width"]) {
        const v = px(st[k], { w: P1.w, fs: 16 });
        if (v !== null && v > P1.w) throw new Error(`<${n.tag} ${String(n.props.class ?? "")}> has ${k} ${st[k]} > ${P1.w}px`);
      }
      if (/^(auto|scroll)$/.test(st["overflow-x"] ?? "") && n.tag !== "html" && n.tag !== "body") {
        const wide = m.all(() => true, n.kids).some((d) => (px(computed(pathTo(m, d), P1.w, BOARD_CSS)["min-width"], { w: P1.w, fs: 16 }) ?? 0) >= P1.w);
        expect(wide, `<${n.tag} ${String(n.props.class ?? "")}> scrolls sideways over a wider child`).toBe(false);
      }
    }
  });

  it("c4: Monday to Sunday are seven day cards (sections labelled by their header) in order", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    const heads = cards(m).map((s) => headerOf(m, s));
    expect(heads.length).toBe(7);
    heads.forEach((h, i) => expect(h, `card ${i}`).toMatch(WEEK[i]!));
  });

  it("c4: today (Wednesday 25 Nov) is expanded with a 'Vandaag' pill, and no other day card carries one", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    const pills = cards(m).map((s) => /\bVandaag\b/.test(headerOf(m, s)));
    expect(pills).toEqual([false, false, true, false, false, false, false]);
    expect(visibleName(card(m, 2))).toContain("Voetbal Loui");
  });

  it("c4: the other days are expanded too (Tuesday's rows are in the tree)", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    expect(visibleName(card(m, 1))).toContain("BSO Loui dinsdag");
  });
});

describe("HC-58 c5: kid blocks and rows", () => {
  it("c5: each kid has a block in the day, in which the kid's rows sit (name before its own rows, not mixed)", async () => {
    const m = await open(P1, [loui(BASE), edial({ 2: day(2, [{ start: "09:00", end: "12:00", title: "Zwemmen Edial", tag: "Sport" }]) })]);
    const t = visibleName(card(m, 2));
    const at = (s: string) => t.indexOf(s);
    expect(at("Loui"), "Loui block").toBeGreaterThanOrEqual(0);
    expect(at("Edial"), "Edial block").toBeGreaterThanOrEqual(0);
    const [first, second] = at("Loui") < at("Edial") ? ["Loui", "Edial"] : ["Edial", "Loui"];
    const own = (k: string) => (k === "Loui" ? ["School Loui", "Voetbal Loui"] : ["Zwemmen Edial"]);
    const lo = (k: string) => Math.min(...own(k).map(at)), hi = (k: string) => Math.max(...own(k).map(at));
    expect(at(first!)).toBeLessThan(lo(first!));
    expect(hi(first!)).toBeLessThan(at(second!));
    expect(at(second!)).toBeLessThan(lo(second!));
  });

  it("c5: a row shows time, the title and a text type label (SCHOOL, BSO, SPORT, TOETS)", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    const wed = card(m, 2), tue = card(m, 1);
    const row = (sec: N, title: string): string => {
      const node = m.all((n) => visibleName(n).includes(title), sec.kids).sort((a, b) => visibleName(a).length - visibleName(b).length)[0]!;
      const path = pathTo(m, node);
      for (let i = path.length - 1; i >= 0; i--) { const t = visibleName(path[i]!); if (/\b\d{2}[:.]\d{2}\b/.test(t) || i === 0) return t; }
      return visibleName(node);
    };
    expect(row(wed, "Voetbal Loui")).toMatch(/16[:.]00/);
    expect(row(wed, "Voetbal Loui")).toMatch(/sport/i);
    expect(row(wed, "School Loui")).toMatch(/08[:.]30/);
    expect(row(wed, "School Loui")).toMatch(/school/i);
    expect(row(tue, "BSO Loui dinsdag")).toMatch(/15[:.]00/);
    expect(row(tue, "BSO Loui dinsdag")).toMatch(/\bBSO\b/i);
    expect(visibleName(wed)).toMatch(/toets/i);
  });

  it("c5: a long title is shown in full and is not cut off (no nowrap, no ellipsis on it or its ancestors in the card)", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    const wed = card(m, 2);
    expect(visibleName(wed)).toContain(LONG);
    const node = m.all((n) => visibleName(n) === LONG, wed.kids).sort((a, b) => 0)[0];
    expect(node, "a title element holding only the title").toBeTruthy();
    const path = pathTo(m, node!);
    for (const n of path.slice(path.indexOf(wed))) {
      const st = computed(pathTo(m, n), P1.w, BOARD_CSS);
      expect(st["text-overflow"] ?? "", `<${n.tag}> text-overflow`).not.toBe("ellipsis");
    }
    expect(computed(path, P1.w, BOARD_CSS)["white-space"] ?? "normal", "title white-space").not.toBe("nowrap");
  });
});

describe("HC-58 c6: free days", () => {
  it("c6: an empty weekend day is one line 'Niets gepland' without kid blocks", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    for (const i of [5, 6]) {
      const t = visibleName(card(m, i));
      expect(t, `day ${i}`).toMatch(/Niets gepland/);
      expect(t).not.toMatch(/Loui|Edial/);
      expect(t).not.toMatch(/\bVrij\b/);
    }
  });

  it("c6: a free day on a holiday shows 'Vrij' plus the holiday name", async () => {
    const hol = (i: number) => day(i, [], "Herfstvakantie");
    const m = await open(P1, [loui({ ...BASE, 3: hol(3) }), edial({ 3: hol(3) })]);
    const t = visibleName(card(m, 3));
    expect(t).toMatch(/\bVrij\b/);
    expect(t).toContain("Herfstvakantie");
    expect(t).not.toMatch(/Niets gepland/);
  });
});

describe("HC-58 c7: bottom of the page; other layouts as before", () => {
  it("c7: 'Taken deze week' follows Sunday, and 'Afdrukken (A4)' is the last action on the page, after the tasks", async () => {
    const m = await open(P1, [loui(BASE), edial()]);
    const flat = m.flat();
    const tasks = m.all((n) => /^Taken deze week/.test(visibleName(n)) && n.tag !== "section")[0] ?? m.all((n) => /Taken deze week/.test(visibleName(n)))[0];
    expect(tasks, "'Taken deze week'").toBeTruthy();
    expect(flat.indexOf(tasks!)).toBeGreaterThan(flat.indexOf(card(m, 6)));
    const actions = m.all((n) => (n.tag === "button" || n.tag === "a") && !!visibleName(n));
    const last = actions[actions.length - 1]!;
    expect(visibleName(last)).toBe("Afdrukken (A4)");
    expect(flat.indexOf(last)).toBeGreaterThan(flat.indexOf(tasks!));
    const body = m.text().replace(/\s+/g, " ");
    expect(body.slice(body.lastIndexOf("Afdrukken (A4)") + 14).length, "only the print hint follows").toBeLessThan(250);
    expect(body).toMatch(/Spelling oefenen/);
    expect(body).toMatch(/\b0 \/ 1 klaar/);
  });
});
