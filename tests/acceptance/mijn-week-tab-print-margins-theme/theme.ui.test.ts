// HC-50 (PRD c9-c12, c14): the Thema control and what it does to the page (contract in CONTRACT.md). Real Shell, fake document/matchMedia.
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, P1 } from "../mobile-ux-act-paths/helpers";
import { DAY_BG, NIGHT_BG, THEME_KEY, headScripts, isSel, mountShell, openThema, publicFile, runHeadScript, stored, tapArea, themeEnv, themeOption } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** A page served with data-theme "night" (as public/index.html is) on a device that is dark or light; `pre` seeds the stored choice. */
async function boot(o: { dark: boolean; pre: string | null }) {
  const s = await mountShell(P1);
  const env = themeEnv({ dark: o.dark, initial: "night" });
  if (o.pre !== null) localStorage.setItem(THEME_KEY, o.pre);
  const again = s.mk();
  await again.settle();
  return { m: again, mk: s.mk, env };
}

describe("HC-50: the Thema control", () => {
  it("c9: Instellingen offers Systeem, Licht and Donker in a group named Thema, Systeem selected on a fresh device; 44 px targets", async () => {
    const { m } = await boot({ dark: true, pre: null });
    await openThema(m);
    expect(m.text()).toContain("Thema");
    for (const n of ["Systeem", "Licht", "Donker"] as const) {
      const o = themeOption(m, n);
      expect(o, n).toBeTruthy();
      const a = tapArea(m, o!, P1.w);
      expect(a.width, `${n} width`).toBeGreaterThanOrEqual(44);
      expect(a.height, `${n} height`).toBeGreaterThanOrEqual(44);
    }
    expect(isSel(themeOption(m, "Systeem")!)).toBe(true);
    expect(isSel(themeOption(m, "Licht")!)).toBe(false);
    expect(isSel(themeOption(m, "Donker")!)).toBe(false);
  });

  it("c10: Licht switches to day at once and stays after a reload; Donker to night", async () => {
    const { m, mk, env } = await boot({ dark: true, pre: null });
    await openThema(m);
    await m.click(themeOption(m, "Licht")!);
    await m.settle();
    expect(env.attr(), "applied without reload").toBe("day");
    expect(stored()).toBe("light");
    expect(isSel(themeOption(m, "Licht")!)).toBe(true);
    const env2 = themeEnv({ dark: true, initial: "night" });
    const m2 = mk();
    await m2.settle();
    expect(env2.attr(), "after reload").toBe("day");
    await openThema(m2);
    expect(isSel(themeOption(m2, "Licht")!), "Licht still selected").toBe(true);
    await m2.click(themeOption(m2, "Donker")!);
    await m2.settle();
    expect(env2.attr()).toBe("night");
    expect(stored()).toBe("dark");
    const env3 = themeEnv({ dark: false, initial: "day" });
    const m3 = mk();
    await m3.settle();
    expect(env3.attr(), "Donker beats a light device after reload").toBe("night");
  });

  it("c11: Systeem follows a dark device and a light device at load, and a later device change without reload", async () => {
    for (const dark of [true, false]) {
      const { env } = await boot({ dark, pre: null });
      expect(env.attr(), dark ? "dark device" : "light device").toBe(dark ? "night" : "day");
    }
    const { env } = await boot({ dark: true, pre: "system" });
    expect(env.attr()).toBe("night");
    env.setDark(false);
    await Promise.resolve();
    expect(env.attr(), "followed the device change").toBe("day");
    env.setDark(true);
    expect(env.attr()).toBe("night");
  });

  it("c11: choosing Licht stops following the device", async () => {
    const { m, env } = await boot({ dark: true, pre: null });
    await openThema(m);
    await m.click(themeOption(m, "Licht")!);
    await m.settle();
    env.setDark(true);
    env.setDark(false);
    env.setDark(true);
    expect(env.attr()).toBe("day");
  });

  it("c14: the theme-color meta follows the active theme", async () => {
    const { m, env } = await boot({ dark: true, pre: null });
    expect(env.color()).toBe(NIGHT_BG);
    await openThema(m);
    await m.click(themeOption(m, "Licht")!);
    await m.settle();
    expect(env.color()).toBe(DAY_BG);
    await m.click(themeOption(m, "Donker")!);
    await m.settle();
    expect(env.color()).toBe(NIGHT_BG);
    await m.click(themeOption(m, "Systeem")!);
    await m.settle();
    env.setDark(false);
    expect(env.color(), "system on a light device").toBe(DAY_BG);
  });
});

describe("HC-50 c12: no flash of the wrong theme", () => {
  const html = () => publicFile("index.html");
  it("c12: index.html runs a synchronous classic script in <head> before the first stylesheet", () => {
    const s = headScripts(html());
    expect(s.length, "a blocking head script").toBeGreaterThan(0);
    expect(s.some((x) => x.beforeStyle), "before the first stylesheet").toBe(true);
  });
  it("c12: that script sets data-theme from the stored choice or the device before first paint", () => {
    const code = headScripts(html()).filter((x) => x.beforeStyle).map((x) => x.code).join("\n");
    expect(runHeadScript(code, { stored: "light", dark: true })).toBe("day");
    expect(runHeadScript(code, { stored: "dark", dark: false })).toBe("night");
    expect(runHeadScript(code, { stored: "system", dark: true })).toBe("night");
    expect(runHeadScript(code, { stored: "system", dark: false })).toBe("day");
    expect(runHeadScript(code, { stored: null, dark: false }), "fresh device = Systeem").toBe("day");
    expect(runHeadScript(code, { stored: null, dark: true })).toBe("night");
  });
});
