// HC-57 (PRD mobile-cockpit-dws, slice 1, criteria 2 and 3): the hamburger sits in the top bar on a phone, nothing is fixed at the bottom,
// the panel opens under the top bar and closes by Escape / outside tap. Real Shell, real effects, shipped CSS cascade (see
// tests/acceptance/mobile-ux-act-paths/helpers.ts). APPROXIMATED, not a browser: sizes come from resolved CSS; focus (to the current row on
// open, back to the hamburger on close) is not observable in this renderer and is manual, as in the HC-35 suite. The hamburger is the
// button with aria-label "Menu"; "+ Plan" the button named "+ Plan"; search the button whose name matches /zoek|search/i.
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, P2, computed, installEnv, loadAll, mountApp, pathTo, pressKey, tapAt, tapArea, visibleName, type Mount, type N } from "../mobile-ux-act-paths/helpers";
import { TAB_ORDER } from "../top-tabs-schema-nieuws-things/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); });

const hamburger = (m: Mount) => m.buttons().find((b) => String(b.props["aria-label"] ?? "") === "Menu");
const nameOf = (m: Mount, b: N) => `${b.props["aria-label"] ?? ""} ${m.text([b])}`;
const search = (m: Mount) => m.buttons().find((b) => /zoek|search/i.test(nameOf(m, b)));
const plan = (m: Mount) => m.buttons().find((b) => /\+\s*Plan/.test(nameOf(m, b)));
const panel = (m: Mount) => m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0];
const idx = (m: Mount, n: N) => m.flat().indexOf(n);
const isCur = (n: N) => n.props["aria-current"] === "page" || n.props["aria-current"] === true || n.props["aria-current"] === "true";
const inTopBar = (m: Mount) => { const h = m.all((n) => n.tag === "header")[0]; return !!h && !!hamburger(m) && pathTo(m, hamburger(m)!).includes(h); };
async function app(vp: typeof P1 | typeof P2) { installEnv(vp); loadAll(); return mountApp(vp); }
async function goto(m: Mount, name: string) { if (name === "Overzicht") return; await m.click(hamburger(m)!); await m.click(m.buttons(panel(m)!.kids).find((b) => m.text([b]) === name)!); }

describe("HC-57 c2: the top bar of a phone", () => {
  for (const vp of [P1, P2]) for (const tab of ["Overzicht", "Mijn week", "Kalender", "Taken"]) {
    it(`c2: on ${tab} the top bar holds hamburger, section name, search and + Plan in that order, and nothing is fixed at the bottom (${vp.w}px)`, async () => {
      const m = await app(vp);
      await goto(m, tab);
      const header = m.all((n) => n.tag === "header")[0];
      expect(header, "top bar (header)").toBeTruthy();
      const hb = hamburger(m), sr = search(m), pl = plan(m);
      expect(hb, "hamburger with aria-label Menu").toBeTruthy();
      expect(sr, "search button").toBeTruthy();
      expect(pl, "+ Plan button").toBeTruthy();
      const inBar = (n: N) => idx(m, n) > idx(m, header!) && pathTo(m, n).includes(header!);
      for (const [name, n] of [["hamburger", hb], ["search", sr], ["+ Plan", pl]] as const) expect(inBar(n!), `${name} is inside the top bar`).toBe(true);
      const section = m.all((n) => n !== hb && !pathTo(m, n).includes(hb!) && n.tag !== "button" && visibleName(n) === tab, header!.kids)[0];
      expect(section, `the section name '${tab}' in the top bar`).toBeTruthy();
      expect([idx(m, hb!), idx(m, section!), idx(m, sr!), idx(m, pl!)], "left to right").toEqual([idx(m, hb!), idx(m, section!), idx(m, sr!), idx(m, pl!)].sort((a, b) => a - b));
      const a = tapArea(m, hb!, vp.w), s = tapArea(m, sr!, vp.w), p = tapArea(m, pl!, vp.w);
      expect(a.width, "hamburger width").toBeGreaterThanOrEqual(44); expect(a.height, "hamburger height").toBeGreaterThanOrEqual(44);
      expect(s.width, "search width").toBeGreaterThanOrEqual(44); expect(s.height, "search height").toBeGreaterThanOrEqual(44);
      expect(p.height, "+ Plan height").toBeGreaterThanOrEqual(44);
      expect(String(hb!.props["aria-expanded"]), "aria-expanded present and false while closed").toBe("false");
      expect(String(hb!.props["aria-controls"] ?? ""), "aria-controls names the panel").not.toBe("");
      for (const n of m.all(() => true)) {
        const st = computed(pathTo(m, n), vp.w);
        if (st.position === "fixed" && st.bottom !== undefined && st.bottom !== "auto") throw new Error(`<${n.tag} ${String(n.props.class ?? "")}> is fixed at the bottom (bottom: ${st.bottom})`);
      }
    });
  }
});

describe("HC-57 c3: opening and closing the panel", () => {
  it("c3: tapping the hamburger opens the panel under the top bar, aria-controls points at it, the current section is the aria-current row", async () => {
    const m = await app(P1);
    await goto(m, "Taken");
    expect(inTopBar(m), "the hamburger that opens the panel sits in the top bar").toBe(true);
    const hb = hamburger(m)!;
    expect(panel(m), "closed before the tap").toBeUndefined();
    await m.click(hb);
    const pn = panel(m);
    expect(pn, "panel opens").toBeTruthy();
    expect(String(hamburger(m)!.props["aria-expanded"])).toBe("true");
    expect(pn!.props.id, "aria-controls matches the panel id").toBe(hamburger(m)!.props["aria-controls"]);
    const header = m.all((n) => n.tag === "header")[0]!;
    expect(idx(m, pn!), "the panel comes after the top bar").toBeGreaterThan(idx(m, header));
    const rows = m.buttons(pn!.kids);
    expect(rows.map((b) => m.text([b])), "all destinations").toEqual([...TAB_ORDER, "Instellingen"]); // RETARGETED by HC-62: Instellingen is the last menu row (after a divider)
    expect(rows.filter(isCur).map((b) => m.text([b])), "the current row").toEqual(["Taken"]);
  });
  it("c3: Escape closes the panel and the section stays", async () => {
    const m = await app(P1);
    await goto(m, "Taken");
    expect(inTopBar(m), "hamburger in the top bar").toBe(true);
    await m.click(hamburger(m)!);
    await pressKey(m, "Escape", pathTo(m, m.buttons(panel(m)!.kids)[0]!));
    expect(panel(m), "closed").toBeUndefined();
    expect(String(hamburger(m)!.props["aria-expanded"])).toBe("false");
    await m.click(hamburger(m)!);
    expect(m.buttons(panel(m)!.kids).filter(isCur).map((b) => m.text([b]))).toEqual(["Taken"]);
  });
  it("c3: a tap outside the panel closes it without navigating", async () => {
    const m = await app(P1);
    await goto(m, "Taken");
    expect(inTopBar(m), "hamburger in the top bar").toBe(true);
    await m.click(hamburger(m)!);
    await tapAt(m, pathTo(m, m.all((n) => n.tag === "main")[0]!));
    expect(panel(m), "closed").toBeUndefined();
    await m.click(hamburger(m)!);
    expect(m.buttons(panel(m)!.kids).filter(isCur).map((b) => m.text([b]))).toEqual(["Taken"]);
  });
});
