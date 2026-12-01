// HC-50: theme choice (Systeem | Licht | Donker), storage, resolving, theme-color, following the OS, and the no-flash head script.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTheme, onThemeChange, readTheme, resolveTheme, setTheme, THEME_COLOR, watchTheme } from "./theme";

function env(stored: string | null, dark: boolean) {
  const attrs: Record<string, string> = {};
  const meta: Record<string, string> = {};
  const listeners: (() => void)[] = [];
  const mq = { matches: dark, addEventListener: (_: string, f: () => void) => listeners.push(f), removeEventListener: (_: string, f: () => void) => { listeners.splice(listeners.indexOf(f), 1); } };
  const store: Record<string, string> = stored === null ? {} : { theme: stored };
  const localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  const document = {
    documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; } },
    querySelector: () => ({ setAttribute: (k: string, v: string) => { meta[k] = v; } }),
  };
  const window = { matchMedia: () => mq };
  return { attrs, meta, mq, listeners, store, localStorage, document, window };
}

afterEach(() => vi.unstubAllGlobals());

describe("theme", () => {
  it("resolves system by the OS preference, light and dark by themselves", () => {
    expect(resolveTheme("system", true)).toBe("night");
    expect(resolveTheme("system", false)).toBe("day");
    expect(resolveTheme("light", true)).toBe("day");
    expect(resolveTheme("dark", false)).toBe("night");
  });

  it("an absent or unknown stored value is system", () => {
    for (const [v, want] of [[null, "system"], ["x", "system"], ["light", "light"], ["dark", "dark"]] as const) {
      const e = env(v, false);
      vi.stubGlobal("localStorage", e.localStorage);
      expect(readTheme()).toBe(want);
    }
  });

  it("applyTheme sets data-theme and theme-color for both palettes", () => {
    const e = env(null, false);
    vi.stubGlobal("window", e.window); vi.stubGlobal("document", e.document);
    expect(applyTheme("dark")).toBe("night");
    expect(e.attrs["data-theme"]).toBe("night"); expect(e.meta.content).toBe("#0b0c0e");
    expect(applyTheme("light")).toBe("day");
    expect(e.attrs["data-theme"]).toBe("day"); expect(e.meta.content).toBe(THEME_COLOR.day);
  });

  it("system follows the change event without reload; cleanup stops it", () => {
    const e = env(null, false);
    vi.stubGlobal("window", e.window); vi.stubGlobal("document", e.document);
    const stop = watchTheme("system");
    expect(e.attrs["data-theme"]).toBe("day");
    e.mq.matches = true; e.listeners.forEach((f) => f());
    expect(e.attrs["data-theme"]).toBe("night");
    stop();
    expect(e.listeners).toHaveLength(0);
  });

  it("setTheme stores the choice and tells the shell", () => {
    const e = env(null, false);
    vi.stubGlobal("localStorage", e.localStorage);
    const seen: string[] = [];
    const off = onThemeChange((c) => seen.push(c));
    setTheme("dark");
    off(); setTheme("light");
    expect(e.store.theme).toBe("light");
    expect(seen).toEqual(["dark"]);
  });

  it("the head script (public/theme-init.js) sets the same values before first paint and runs before the first stylesheet", () => {
    const src = readFileSync("public/theme-init.js", "utf8");
    for (const [stored, dark, want, color] of [[null, true, "night", "#0b0c0e"], [null, false, "day", "#f5f6f8"], ["light", true, "day", "#f5f6f8"], ["dark", false, "night", "#0b0c0e"], ["junk", true, "night", "#0b0c0e"]] as const) {
      const e = env(stored, dark);
      runInNewContext(src, { window: e.window, document: e.document, localStorage: e.localStorage });
      expect([e.attrs["data-theme"], e.meta.content]).toEqual([want, color]);
    }
    const html = readFileSync("public/index.html", "utf8");
    expect(html).toMatch(/<script src="\/theme-init\.js"><\/script>/);
    expect(html.indexOf("/theme-init.js")).toBeLessThan(html.indexOf('rel="stylesheet"'));
  });
});
