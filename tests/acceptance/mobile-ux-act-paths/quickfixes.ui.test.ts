// HC-32 slice 1 (PRD mobile-ux-act-paths, criteria 1-5): banner link, Meer count, Taken filter menus. Through the Shell with fixtures.
// Approximated (no browser): "every option fully visible and a hit test lands on it" (c3) is checked as "the menu is not clipped by an
// overflow container, is positioned above the page and offers the options"; see helpers.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P1, P2, T, L, computed, cls, gotoTab, handlerOf, installEnv, isSel, loadAll, mountApp, pathTo, pressKey, px, tapAt, visibleName, type Mount, type N, type VP } from "./helpers";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

const BANNER = /voorstel(len)?\s+wacht(en)?\s+op\s+jouw\s+check/i;
const clickable = (m: Mount, re: RegExp) => {
  const hits = m.all((n) => re.test(visibleName(n)) && (typeof n.props.onClick === "function" || n.tag === "a"));
  return hits[hits.length - 1];
};

describe("HC-32 slice 1: banner and Meer count", () => {
  for (const vp of [P1, P2, T]) {
    it(`c1: the Overzicht banner opens the Controleren list directly, not the Meer menu (${vp.w}px)`, async () => {
      installEnv(vp); loadAll({ review: 2 });
      const m = await mountApp(vp);
      const banner = clickable(m, BANNER);
      expect(banner, "banner 'n voorstellen wachten op jouw check'").toBeTruthy();
      expect(visibleName(banner!)).toMatch(/\b2\b/);
      await m.click(banner!);
      const t = m.text();
      expect(t, "the proposals are listed").toContain("Voorstel 1");
      expect(t).toContain("Voorstel 2");
      // the Meer menu lists the sections; it must not be what the banner leads to
      // HC-35 c6/c7: Schoolnieuws is a top tab now (visible on tablet), so the Meer menu is recognised by "Wandscherm" instead (HC-48: Mijn week is a top tab)
      expect(m.button(/^Wandscherm/), "Meer menu entry Wandscherm").toBeUndefined();
      expect(m.button("Automatisering"), "Meer menu entry Automatisering").toBeUndefined();
      // the marker is only meaningful if the Meer menu itself carries it (HC-40: Meer lists "Mijn week")
      await gotoTab(m, "Meer");
      expect(m.button(/^Wandscherm/), "the Meer menu lists Wandscherm").toBeTruthy();
    });
  }

  it("c2: Meer shows the number of open proposals next to Controleren, and no number (or 0) when there are none", async () => {
    installEnv(P1); loadAll({ review: 3 });
    let m = await mountApp(P1);
    await gotoTab(m, "Meer");
    const b = m.button(/^Controleren/);
    expect(b, "Controleren entry in Meer").toBeTruthy();
    expect(visibleName(b!)).toMatch(/\b3\b/);

    installEnv(P1); loadAll({ review: 0 });
    m = await mountApp(P1);
    await gotoTab(m, "Meer");
    const none = m.button(/^Controleren/);
    expect(none, "Controleren entry in Meer").toBeTruthy();
    expect(visibleName(none!)).toMatch(/^Controleren(\s*\(?0\)?)?$/);
  });
});

// ---- Taken filter menus ------------------------------------------------------------------------------------------------------------
const PILLS = ["Kind", "Eigenaar", "Deadline"] as const;
const pill = (m: Mount, name: string) => m.button(new RegExp(`^${name}\\b`));
const openMenus = (m: Mount) => m.all((n) => n.props.role === "menu");
const optionsOf = (m: Mount, menu: N) => m.all((n) => (n.tag === "button" || ["menuitem", "option", "menuitemradio"].includes(n.props.role)) , menu.kids);
async function toTaken(vp: VP) {
  installEnv(vp); loadAll();
  const m = await mountApp(vp);
  await gotoTab(m, "Taken");
  return m;
}
const CLIPS = new Set(["auto", "scroll", "hidden", "clip"]);

/** The menu can actually be used: not clipped by an overflow container, above the page, inside the viewport (approximation of c3, see header). */
function reachable(m: Mount, menu: N, vp: VP) {
  const path = pathTo(m, menu);
  const st = computed(path, vp.w);
  const fixed = st.position === "fixed";
  // 1) not clipped: a non-fixed menu must not live inside an overflow container of the sub-bar or a short fixed-height container
  if (!fixed) {
    const ancestors = path.slice(0, -1).filter((a) => !a.props["data-layout"]);
    for (const a of ancestors) {
      const s = computed(pathTo(m, a), vp.w);
      const clip = [s["overflow-x"], s["overflow-y"]].some((v) => v !== undefined && CLIPS.has(v));
      if (!clip) continue;
      const inSubbar = cls(a).includes("subbar") || a.props["data-slot"] === "subbar";
      const h = px(s.height ?? s["max-height"], { w: vp.w, fs: 16 });
      expect(inSubbar || (h !== null && h < 200), `menu is clipped by <${a.tag} class="${cls(a).join(" ")}"> (overflow ${s["overflow-x"]}/${s["overflow-y"]})`).toBe(false);
    }
  }
  // 2) above the page and inside the viewport
  expect(["fixed", "absolute"], "menu is positioned").toContain(st.position);
  expect(Number(st["z-index"]), "menu has a z-index").toBeGreaterThanOrEqual(1);
  const left = px(st.left, { w: vp.w, fs: 16 }); const minW = px(st["min-width"], { w: vp.w, fs: 16 }) ?? 0;
  if (fixed && left !== null) expect(left + minW).toBeLessThanOrEqual(vp.w);
}

describe("HC-32 slice 1: Taken filter menus", () => {
  for (const vp of [P1, T, L]) {
    for (const name of PILLS) {
      it(`c3: ${name} opens a menu whose options are all available and not clipped (${vp.w}px)`, async () => {
        const m = await toTaken(vp);
        const b = pill(m, name);
        expect(b, `${name} filter chip`).toBeTruthy();
        await m.click(b!);
        const menus = openMenus(m);
        expect(menus, "exactly one open menu").toHaveLength(1);
        const menu = menus[0]!;
        const opts = optionsOf(m, menu);
        expect(opts.length, "options").toBeGreaterThanOrEqual(2);
        if (name === "Kind") { const t = visibleName(menu); expect(t).toContain("Loui"); expect(t).toContain("Edial"); }
        for (const o of opts) expect(typeof o.props.onClick, `option ${visibleName(o)} is tappable`).toBe("function");

        reachable(m, menu, vp);
      });
    }
  }

  const titles = (m: Mount) => m.text();
  for (const vp of [P1, L]) {
    it(`c4: choosing a Kind option filters, the chip shows it, and its remove control restores the view (${vp.w}px)`, async () => {
      const m = await toTaken(vp);
      expect(titles(m)).toContain("Zwemspullen meenemen"); expect(titles(m)).toContain("Breuken oefenen");
      await m.click(pill(m, "Kind")!);
      reachable(m, openMenus(m)[0]!, vp); // the options must be reachable before they can be chosen
      const opt = optionsOf(m, openMenus(m)[0]!).find((o) => /Loui/.test(visibleName(o)))!;
      expect(opt, "option Loui").toBeTruthy();
      await m.click(opt);
      expect(titles(m)).toContain("Zwemspullen meenemen"); // c1 has kid loui
      expect(titles(m)).not.toContain("Breuken oefenen"); // c4 has kid edial
      expect(visibleName(pill(m, "Kind")!), "the chip shows the choice").toContain("Loui");
      const x = m.buttons().find((b) => /(wissen|verwijder|reset|✕|×)/i.test(visibleName(b) + String(b.props["aria-label"] ?? "")) && /(kind|✕|×)/i.test(visibleName(b) + String(b.props["aria-label"] ?? "")));
      expect(x, "a control on the chip that removes the filter").toBeTruthy();
      await m.click(x!);
      expect(titles(m)).toContain("Breuken oefenen");
      expect(visibleName(pill(m, "Kind")!)).not.toContain("Loui");
    });

    it(`c4: Eigenaar filters by owner (${vp.w}px)`, async () => {
      const m = await toTaken(vp);
      await m.click(pill(m, "Eigenaar")!);
      reachable(m, openMenus(m)[0]!, vp);
      const opt = optionsOf(m, openMenus(m)[0]!).find((o) => /Partner/.test(visibleName(o)))!;
      expect(opt, "option Partner").toBeTruthy();
      await m.click(opt);
      expect(titles(m)).toContain("Breuken oefenen"); // owner Partner
      expect(titles(m)).not.toContain("Zwemspullen meenemen"); // owner Dan
      expect(visibleName(pill(m, "Eigenaar")!)).toContain("Partner");
    });

    it(`c4: Deadline filters, shows the choice on the chip and can be removed (${vp.w}px)`, async () => {
      const m = await toTaken(vp);
      const before = titles(m);
      await m.click(pill(m, "Deadline")!);
      reachable(m, openMenus(m)[0]!, vp);
      const labels = optionsOf(m, openMenus(m)[0]!).map(visibleName);
      expect(labels.length).toBeGreaterThanOrEqual(2);
      let changed: string | null = null;
      for (const label of labels) {
        const opt = optionsOf(m, openMenus(m)[0] ?? ({ kids: [] } as any)).find((o) => visibleName(o) === label);
        if (!opt) { await m.click(pill(m, "Deadline")!); continue; }
        await m.click(opt);
        if (titles(m) !== before) { changed = label; break; }
        await m.click(pill(m, "Deadline")!);
      }
      expect(changed, "at least one Deadline option narrows the list").not.toBeNull();
      expect(visibleName(pill(m, "Deadline")!)).toContain(changed!);
      const x = m.buttons().find((b) => /(wissen|verwijder|reset|✕|×)/i.test(visibleName(b) + String(b.props["aria-label"] ?? "")) && /(deadline|✕|×)/i.test(visibleName(b) + String(b.props["aria-label"] ?? "")));
      expect(x, "remove control").toBeTruthy();
      await m.click(x!);
      expect(titles(m)).toBe(before);
    });
  }

  for (const vp of [P1, L]) {
    for (const how of ["tap outside", "Escape"] as const) {
      it(`c5: ${how} closes the open filter menu without changing the filter (${vp.w}px)`, async () => {
        const m = await toTaken(vp);
        const before = titles(m);
        await m.click(pill(m, "Kind")!);
        expect(openMenus(m)).toHaveLength(1);
        reachable(m, openMenus(m)[0]!, vp);
        if (how === "Escape") await pressKey(m, "Escape", pathTo(m, pill(m, "Kind")!));
        else {
          const main = m.all((n) => n.tag === "main")[0]!;
          await tapAt(m, pathTo(m, main));
          if (openMenus(m).length) { // a backdrop element with its own handler is an equally valid design
            const back = m.all((n) => /backdrop|scrim|overlay|sheet-back/.test(cls(n).join(" ")) && typeof n.props.onClick === "function")[0];
            if (back) await m.click(back);
          }
        }
        expect(openMenus(m), "menu is closed").toHaveLength(0);
        expect(titles(m)).toBe(before);
        expect(visibleName(pill(m, "Kind")!)).toBe("Kind");
        expect(isSel(pill(m, "Kind")!)).toBe(false);
        void handlerOf;
      });
    }
  }
});
