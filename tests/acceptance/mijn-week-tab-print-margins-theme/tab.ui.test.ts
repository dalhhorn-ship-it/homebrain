// HC-48 (PRD mijn-week-tab-print-margins-theme c1-c5): Mijn week as a top tab; Meer keeps Wandscherm. Real Shell through the test renderer.
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, P1, T } from "../mobile-ux-act-paths/helpers";
import { TAB_ORDER, TICK_TEXT, btns, exact, gotoTab, isSel, link, mountShell, nav, navLabels, outsideNav, text } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("HC-48: Mijn week top tab", () => {
  for (const vp of [T, L]) {
    it(`c1: the top tabs read ${TAB_ORDER.join(", ")} in that order (${vp.w}px)`, async () => {
      const { m } = await mountShell(vp);
      expect(nav(m), "nav Hoofdmenu").toBeTruthy();
      expect(navLabels(m)).toEqual([...TAB_ORDER]);
    });
  }

  it("c2: the Mijn week tab shows the kid filter Edial / Loui / Allebei, week navigation and Afdrukken (A4), with the week content", async () => {
    const { m } = await mountShell(L);
    await gotoTab(m, "Mijn week");
    await m.settle();
    for (const k of ["Edial", "Loui", "Allebei"]) expect(exact(m, k), k).toBeTruthy();
    expect(exact(m, "Vandaag"), "week navigation").toBeTruthy();
    expect(link(m, /^Afdrukken \(A4\)$/), "Afdrukken (A4)").toBeTruthy();
    expect(text(m)).toContain("Voetbal Loui");
  });

  it("c3: a chosen filter is restored after a reload (new mount) on the tab", async () => {
    const { m, mk } = await mountShell(L);
    await gotoTab(m, "Mijn week");
    await m.settle();
    await m.click(exact(m, "Loui")!);
    await m.settle();
    expect(isSel(exact(m, "Loui")!), "Loui selected").toBe(true);
    const m2 = mk();
    await m2.settle();
    await gotoTab(m2, "Mijn week");
    await m2.settle();
    expect(isSel(exact(m2, "Loui")!), "Loui restored").toBe(true);
    expect(isSel(exact(m2, "Allebei")!)).toBe(false);
  });

  it("c4: Meer holds the Wandscherm link card and tick log, and no Mijn week row or week view", async () => {
    const { m } = await mountShell(L);
    await gotoTab(m, "Meer");
    expect(btns(m, /^Wandscherm/).length, "Wandscherm row").toBeGreaterThan(0);
    expect(outsideNav(m).filter((b) => /^Mijn week/.test(m.text([b]))), "no Mijn week row in Meer").toHaveLength(0);
    await m.click(btns(m, /^Wandscherm/)[0]!);
    await m.settle();
    expect(text(m), "tick log").toContain(TICK_TEXT);
    expect(btns(m, /(maak|aanmaken|nieuwe link|genereer|toevoegen|link maken|wandscherm)/i).length, "link card control").toBeGreaterThan(0);
    expect(exact(m, "Allebei"), "no kid filter").toBeUndefined();
    expect(link(m, /Afdrukken/), "no print link").toBeUndefined();
  });

  it("c5: on the phone the Menu lists Mijn week right after Overzicht and it opens the same view", async () => {
    const { m } = await mountShell(P1);
    const hb = m.all((n) => n.tag === "button" && n.props["data-menu"] === "button")[0];
    expect(hb, "Menu button").toBeTruthy();
    await m.click(hb!);
    expect(navLabels(m)).toEqual([...TAB_ORDER, "Instellingen"]); // RETARGETED by HC-62: Instellingen is the last menu row (after a divider)
    await m.click(m.buttons(nav(m)?.kids).find((b) => m.text([b]) === "Mijn week")!);
    await m.settle();
    for (const k of ["Edial", "Loui", "Allebei"]) expect(exact(m, k), k).toBeTruthy();
    expect(link(m, /^Afdrukken \(A4\)$/), "Afdrukken (A4)").toBeTruthy();
  });
});
