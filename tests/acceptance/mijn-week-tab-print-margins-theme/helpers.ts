// HC-48/49/50 acceptance helpers (PRD mijn-week-tab-print-margins-theme). Public surface only: the signed-in Shell through the test renderer
// of tests/acceptance/mobile-ux-act-paths, the shipped public/ files, the print route. The theme contract (storage key, data-theme values,
// control shape) is in CONTRACT.md and lives ONLY in the ADAPTERS at the bottom of this file. No helper here defaults an undefined argument.
import fs from "node:fs";
import { vi } from "vitest";
import { Mount as MountCls, doc, fixtures, gotoTab, installEnv, isSel, loadAll, route, tapArea, visibleName, win, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";
export { gotoTab, installEnv, isSel, loadAll, tapArea, visibleName, win, doc, type Mount, type N, type VP };

export const TAB_ORDER = ["Overzicht", "Mijn week", "Kalender", "Schema", "Toetsen", "Taken", "Schoolnieuws", "Things to do", "Meer"] as const;
export const NIGHT_BG = "#0b0c0e";
export const DAY_BG = "#f5f6f8";

const KIDS = [{ id: "k-loui", name: "Loui" }, { id: "k-edial", name: "Edial" }];
const model = (kid: string) => ({
  kid: KIDS.find((k) => k.id === kid || k.name === kid) ?? KIDS[0], kids: KIDS, today: "2026-11-25",
  week: { monday: "2026-11-23", sunday: "2026-11-29", isoWeek: 48, label: "23 - 29 november" }, prev: "2026-11-16", next: "2026-12-02",
  days: Array.from({ length: 7 }, (_, i) => ({ date: `2026-11-${23 + i}`, note: null, blocks: i === 2 ? [{ start: "16:00", end: "17:15", title: `Voetbal ${kid}`, tag: "Sport" }] : [] })),
  tasks: [{ id: `t-${kid}`, title: `Spelling oefenen ${kid}`, due: "2026-11-26", done: false, late: false }], more: 0, progress: { done: 0, total: 1 },
});
const TICKS = { ticks: [{ id: "w1", title: "Gelezen boek", kid: "Loui", done: true, at: "2026-11-25T08:00:00Z" }] };
export const TICK_TEXT = "Gelezen boek";

/** The real Shell (real feature registry) with week data offered on every plausible path (the data route is the architect's call). */
export async function mountShell(vp: VP) {
  installEnv(vp); loadAll();
  const state = { active: false };
  route(/\/wall\/link$/, (c) => {
    if (c.method === "POST") { state.active = true; return { id: "w1", token: "tok_fake_wall_link_0001", url: "/wall#t=tok_fake_wall_link_0001", mode: "family" }; }
    if (c.method === "DELETE") { state.active = false; return { ok: true }; }
    return { active: state.active, mode: state.active ? "family" : null, createdAt: state.active ? "2026-11-24T10:00:00Z" : null };
  });
  route(/\/wall\/ticks/, () => TICKS);
  route(/week/, (c) => (c.method === "GET" ? model(new URL(c.url, "http://x").searchParams.get("kid") ?? "Loui") : undefined));
  fixtures["/wall/link"] = { active: false, mode: null, createdAt: null };
  fixtures["/wall/ticks"] = TICKS;
  for (const p of ["/my-week", "/wall/week", "/loui-week", "/my-week/week"]) fixtures[p] = model("Loui");
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { h } = await import("preact");
  const mk = () => new MountCls(h(Shell as any, { me: "Dan", registry: buildRegistry(featureUis as Record<string, any>), layout: vp.layout, onUnauthorized: () => undefined, onLogout: () => undefined }));
  const m = mk();
  await m.settle();
  return { m, mk };
}

export const nav = (m: Mount) => m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0];
export const navLabels = (m: Mount) => m.buttons(nav(m)?.kids).map((b) => m.text([b]));
export const btns = (m: Mount, re: RegExp) => m.all((n) => (n.tag === "button" || n.props.role === "button" || n.props.role === "radio" || n.props.role === "tab") && re.test(visibleName(n) || String(n.props["aria-label"] ?? "")));
export const exact = (m: Mount, name: string) => btns(m, new RegExp(`^${name}$`))[0];
export const outsideNav = (m: Mount) => { const bar = new Set<N>(m.buttons(nav(m)?.kids)); return btns(m, /./).filter((b) => !bar.has(b)); };
export const text = (m: Mount) => m.text().replace(/\s+/g, " ");
export const link = (m: Mount, re: RegExp) => m.all((n) => n.tag === "a" && re.test(visibleName(n)))[0];

// ---------------------------------------------------------------------------------------------------------------- ADAPTERS (CONTRACT.md)
export const THEME_KEY = "theme";
export interface ThemeEnv { dark: boolean; attr: () => string | null; color: () => string | null; setDark: (dark: boolean) => void; listeners: () => number }

/** Fake browser pieces the theme code needs, on top of installEnv(): documentElement, theme-color meta, matchMedia. `initial` is the data-theme the page was served with. */
export function themeEnv(o: { dark: boolean; initial: string | null }): ThemeEnv {
  const attrs = new Map<string, string>();
  if (o.initial !== null) attrs.set("data-theme", o.initial);
  const kebab = (k: string) => "data-" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
  const root: any = {
    setAttribute: (k: string, v: string) => void attrs.set(k, String(v)), getAttribute: (k: string) => attrs.get(k) ?? null,
    removeAttribute: (k: string) => void attrs.delete(k), hasAttribute: (k: string) => attrs.has(k),
    dataset: new Proxy({}, { get: (_, k) => attrs.get(kebab(String(k))), set: (_, k, v) => { attrs.set(kebab(String(k)), String(v)); return true; } }),
    style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  };
  let content = NIGHT_BG;
  const meta: any = {
    tagName: "META", getAttribute: (k: string) => (k === "content" ? content : k === "name" ? "theme-color" : null),
    setAttribute: (k: string, v: string) => { if (k === "content") content = String(v); },
    get content() { return content; }, set content(v: string) { content = String(v); },
  };
  const hit = (sel: string) => /theme-color/.test(sel);
  Object.assign(doc, {
    documentElement: root, head: { appendChild() {}, querySelector: (s: string) => (hit(s) ? meta : null) }, body: { style: {}, classList: root.classList },
    querySelector: (s: string) => (hit(s) ? meta : null), querySelectorAll: (s: string) => (hit(s) ? [meta] : []),
    getElementsByTagName: (t: string) => (t.toLowerCase() === "meta" ? [meta] : []), getElementsByName: (n: string) => (n === "theme-color" ? [meta] : []),
  });
  const ls = new Set<(e: any) => void>();
  const env: ThemeEnv = {
    dark: o.dark, attr: () => attrs.get("data-theme") ?? null, color: () => content, listeners: () => ls.size,
    setDark(d: boolean) { env.dark = d; for (const f of [...ls]) f({ type: "change", matches: /dark/.test("(prefers-color-scheme: dark)") ? d : !d, media: "(prefers-color-scheme: dark)" }); },
  };
  const mm = (q: string) => ({
    media: q, get matches() { return /dark/.test(q) ? env.dark : /light/.test(q) ? !env.dark : false; },
    addEventListener: (_: string, f: (e: any) => void) => void ls.add(f), removeEventListener: (_: string, f: (e: any) => void) => void ls.delete(f),
    addListener: (f: (e: any) => void) => void ls.add(f), removeListener: (f: (e: any) => void) => void ls.delete(f), onchange: null,
  });
  vi.stubGlobal("matchMedia", mm); (win as any).matchMedia = mm;
  return env;
}

/** The Thema options on Meer > Instellingen (by accessible/visible name). */
export async function openThema(m: Mount) {
  await gotoTab(m, "Meer");
  const entry = btns(m, /^Instellingen/)[0];
  if (!entry) throw new Error("Meer has no Instellingen section");
  await m.click(entry);
  await m.settle();
}
export const themeOption = (m: Mount, name: "Systeem" | "Licht" | "Donker") => exact(m, name);
export const stored = () => localStorage.getItem(THEME_KEY);

// ---------------------------------------------------------------------------------------------------------------- shipped files
export const publicFile = (f: string) => fs.readFileSync(`public/${f}`, "utf8");
export function headScripts(html: string): { code: string; beforeStyle: boolean }[] {
  const head = html.slice(0, html.search(/<\/head>/i));
  const firstCss = head.search(/<link[^>]*rel=["']?stylesheet/i);
  const out: { code: string; beforeStyle: boolean }[] = [];
  for (const m of head.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const a = m[1] ?? "";
    if (/type\s*=\s*["']?module/i.test(a) || /\b(defer|async)\b/i.test(a)) continue;
    const src = a.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    const code = src ? publicFile(src.replace(/^\//, "").split("?")[0]!) : (m[2] ?? "");
    out.push({ code, beforeStyle: firstCss < 0 || (m.index ?? 0) < firstCss });
  }
  return out;
}
/** Runs the no-flash script against the fake page: returns the data-theme it set. */
export function runHeadScript(code: string, o: { stored: string | null; dark: boolean }): string | null {
  const env = themeEnv({ dark: o.dark, initial: null });
  const store = new Map<string, string>();
  if (o.stored !== null) store.set(THEME_KEY, o.stored);
  const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  const w: any = { localStorage: ls, matchMedia: (win as any).matchMedia, document: doc, addEventListener() {} };
  new Function("window", "document", "localStorage", "matchMedia", "self", "globalThis", code)(w, doc, ls, w.matchMedia, w, w);
  return env.attr();
}

// ---------------------------------------------------------------------------------------------------------------- colour maths
export const palette = (theme: "night" | "day") => {
  const css = publicFile("tokens.css");
  const blocks = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => (theme === "night" ? /:root|data-theme="night"/ : /data-theme="day"/).test(m[1]!)).map((m) => m[2]).join("\n");
  return (name: string) => { const m = blocks.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`)); if (!m) throw new Error(`token --${name} missing in ${theme}`); return m[1]!; };
};
const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
