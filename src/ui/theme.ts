// Theme choice (HC-50): Systeem | Licht | Donker, kept per device in localStorage["theme"]; applied as html[data-theme] "day" | "night" and <meta name="theme-color">.
// public/theme-init.js does the same before first paint (no flash). Print pages and the wall do not read it.
import { readPref, writePref } from "./prefs";

export const THEME_KEY = "theme";
export type ThemeChoice = "system" | "light" | "dark";
export const THEME_CHOICES: { id: ThemeChoice; label: string }[] = [{ id: "system", label: "Systeem" }, { id: "light", label: "Licht" }, { id: "dark", label: "Donker" }];
export const THEME_COLOR = { night: "#0b0c0e", day: "#f5f6f8" } as const;
const QUERY = "(prefers-color-scheme: dark)";

export function readTheme(): ThemeChoice {
  const v = readPref(THEME_KEY);
  return v === "light" || v === "dark" ? v : "system";
}
const listeners = new Set<(c: ThemeChoice) => void>();
/** The shell follows the choice through this (no reload): save it, tell the listeners. */
export const onThemeChange = (f: (c: ThemeChoice) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function setTheme(c: ThemeChoice): void { writePref(THEME_KEY, c); listeners.forEach((f) => f(c)); }

const media = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null);

export function resolveTheme(c: ThemeChoice, prefersDark: boolean): "day" | "night" {
  return c === "dark" || (c === "system" && prefersDark) ? "night" : "day";
}

/** Set data-theme and theme-color for a choice (system resolved now). */
export function applyTheme(c: ThemeChoice): "day" | "night" {
  const t = resolveTheme(c, !!media()?.matches);
  if (typeof document !== "undefined" && document.documentElement && typeof document.documentElement.setAttribute === "function") {
    document.documentElement.setAttribute("data-theme", t);
    document.querySelector?.('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[t]);
  }
  return t;
}

/** Apply now and, for "system", follow the OS setting without a reload. Returns the cleanup. */
export function watchTheme(c: ThemeChoice): () => void {
  applyTheme(c);
  const m = c === "system" ? media() : null;
  if (!m) return () => undefined;
  const on = () => { applyTheme(c); };
  m.addEventListener?.("change", on);
  return () => m.removeEventListener?.("change", on);
}
