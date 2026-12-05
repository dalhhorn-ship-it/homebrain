// HC-35 phone hamburger menu (PRD top-tabs-schema-nieuws-things, criteria 15-19). Through the real Shell with the effects-running hooks and
// the shipped CSS cascade of the HC-32 suite (tests/acceptance/mobile-ux-act-paths/helpers.ts). Widths map to the shell's layout prop:
// 360 and 390 -> phone, 820 -> tablet, 1280 -> laptop. APPROXIMATED, not a browser: tap areas and "44 px" come from the resolved CSS,
// "no horizontal page scroll" is checked as "no element on the path to the button is wider than the viewport or scrolls sideways".
// Manual (no DOM focus in this renderer): focus moves into the panel on open, is kept inside, and returns to the hamburger on close
// (c16, c17); and the phone Back button (see phone.back.ui.test.ts). The hamburger is found as a button named /Menu/ (PRD: label "Menu"),
// the rows as buttons named exactly like the eight destinations; where the hamburger sits is left open (always visible only).
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, P1, P2, T, computed, installEnv, loadAll, mountApp, pathTo, pressKey, px, tapAt, tapArea, textOf, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";
import { TAB_ORDER } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); });

const hamburger = (m: Mount) => m.buttons().find((b) => /\bMenu\b/.test(m.text([b])) || /\bMenu\b/.test(String(b.props["aria-label"] ?? "")));
const rows = (m: Mount) => TAB_ORDER.map((n) => m.buttons().find((b) => m.text([b]) === n));
const isCurrent = (n: N) => n.props["aria-current"] !== undefined && n.props["aria-current"] !== false && n.props["aria-current"] !== "false";
const panelOpen = (m: Mount) => rows(m).every(Boolean);
const flatIndex = (m: Mount, n: N) => m.flat().indexOf(n);
async function app(vp: VP) { installEnv(vp); loadAll(); return mountApp(vp); }
async function open(m: Mount) { await m.click(hamburger(m)!); expect(panelOpen(m), "the panel lists the eight destinations").toBe(true); }
async function pick(m: Mount, name: string) { await m.click(m.buttons().find((b) => m.text([b]) === name)!); }

describe("HC-35 phone: the hamburger replaces the bottom bar", () => {
  for (const vp of [P1, P2]) {
    it(`c15: no bottom tab bar; a 44 px 'Menu' button showing the current section is visible, also after switching section (${vp.w}px)`, async () => {
      const m = await app(vp);
      const hb = hamburger(m);
      expect(hb, "hamburger button named Menu").toBeTruthy();
      expect(m.text(m.all((n) => String(n.props["class"] ?? "") === "topbar-title")), "shows the current section").toContain("Overzicht");
      for (const n of TAB_ORDER) expect(m.buttons().find((b) => m.text([b]) === n), `no tab/row '${n}' while the menu is closed`).toBeUndefined();
      const a = tapArea(m, hb!, vp.w);
      expect(a.width, "hamburger width").toBeGreaterThanOrEqual(44);
      expect(a.height, "hamburger height").toBeGreaterThanOrEqual(44);
      for (const n of pathTo(m, hb!)) {
        const st = computed(pathTo(m, n), vp.w);
        expect(["auto", "scroll"], `<${n.tag}> scrolls sideways`).not.toContain(st["overflow-x"]);
        for (const k of ["width", "min-width"]) { const v = px(st[k], { w: vp.w, fs: 16 }); if (v !== null) expect(v, `${n.tag} ${k}`).toBeLessThanOrEqual(vp.w); }
      }
      await open(m); await pick(m, "Taken");
      expect(hamburger(m), "still there on Taken").toBeTruthy();
      expect(m.text(m.all((n) => String(n.props["class"] ?? "") === "topbar-title"))).toContain("Taken");
    });
  }

  it("c16: tapping the hamburger lists all eight destinations in tab order, one per row, each at least 44 px tall, the current one marked aria-current", async () => {
    const m = await app(P1);
    await open(m);
    const r = rows(m) as N[];
    const idx = r.map((n) => flatIndex(m, n));
    expect(idx, "tab order").toEqual([...idx].sort((a, b) => a - b));
    for (const [i, n] of r.entries()) {
      expect(tapArea(m, n, P1.w).height, `${TAB_ORDER[i]} row height`).toBeGreaterThanOrEqual(44);
      expect(isCurrent(n), `${TAB_ORDER[i]} aria-current`).toBe(TAB_ORDER[i] === "Overzicht");
    }
  });

  it("c16: the marked row follows the section (after Schema the Schema row is the current one)", async () => {
    const m = await app(P1);
    await open(m); await pick(m, "Schema");
    await open(m);
    const r = rows(m) as N[];
    expect(r.map(isCurrent)).toEqual(TAB_ORDER.map((n) => n === "Schema"));
  });

  it("c17: choosing a row opens that section and closes the menu", async () => {
    const m = await app(P1);
    await open(m); await pick(m, "Schoolnieuws");
    expect(panelOpen(m), "menu closed").toBe(false);
    expect(m.text(m.all((n) => String(n.props["class"] ?? "") === "topbar-title"))).toContain("Schoolnieuws");
    await open(m); await pick(m, "Things to do");
    expect(panelOpen(m)).toBe(false);
    expect(m.text(m.all((n) => String(n.props["class"] ?? "") === "topbar-title"))).toContain("Things to do");
  });

  it("c17 + Scope: choosing Meer closes the menu and shows the Meer menu", async () => {
    const m = await app(P1);
    await open(m); await pick(m, "Meer");
    expect(panelOpen(m), "menu closed").toBe(false);
    expect(m.buttons().some((b) => /^Controleren/.test(m.text([b]))), "the Meer menu").toBe(true);
  });

  it("c17: Escape closes the menu without navigating", async () => {
    const m = await app(P1);
    await open(m); await pick(m, "Taken");
    await open(m);
    const r = rows(m)[0]!;
    await pressKey(m, "Escape", pathTo(m, r));
    expect(panelOpen(m), "closed by Escape").toBe(false);
    expect(m.text(m.all((n) => String(n.props["class"] ?? "") === "topbar-title")), "still on Taken").toContain("Taken");
  });

  it("c17: a tap outside the panel closes the menu without navigating", async () => {
    const m = await app(P1);
    await open(m); await pick(m, "Taken");
    await open(m);
    const main = m.all((n) => n.tag === "main")[0]!;
    await tapAt(m, pathTo(m, main));
    expect(panelOpen(m), "closed by a tap outside").toBe(false);
    expect(m.text(m.all((n) => String(n.props["class"] ?? "") === "topbar-title")), "still on Taken").toContain("Taken");
  });

  it("c19: the hamburger has an accessible name and aria-expanded that follows the menu state", async () => {
    const m = await app(P1);
    const hb = () => hamburger(m)!;
    const name = () => String(hb().props["aria-label"] ?? textOf(hb())).trim();
    expect(name().length).toBeGreaterThan(0);
    expect(String(hb().props["aria-expanded"]), "closed").toBe("false");
    await m.click(hb());
    expect(String(hb().props["aria-expanded"]), "open").toBe("true");
    expect(name().length).toBeGreaterThan(0);
    await pressKey(m, "Escape", pathTo(m, rows(m)[0]!));
    expect(String(hb().props["aria-expanded"]), "closed again").toBe("false");
  });
});

describe("HC-35 tablet and laptop keep all eight top tabs", () => {
  for (const vp of [T, L]) {
    it(`c18: all eight tabs show in the top bar in order and no hamburger appears (${vp.w}px)`, async () => {
      const m = await app(vp);
      const nav = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0];
      expect(nav, "tab bar").toBeTruthy();
      expect(m.buttons(nav!.kids).map((b) => m.text([b]))).toEqual([...TAB_ORDER]);
      expect(hamburger(m), "no hamburger").toBeUndefined();
    });
  }
});
