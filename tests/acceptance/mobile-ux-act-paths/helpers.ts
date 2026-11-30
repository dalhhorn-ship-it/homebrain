// Shared by the HC-32 acceptance suite (PRD mobile-ux-act-paths, slices 1-3). Same approach as the ipad-kanban sets: the real Shell
// is rendered by the tiny stateful vnode renderer (tests/acceptance/ipad-kanban-layout/harness.ts). There is NO browser and NO layout
// engine here, so everything geometric is APPROXIMATED:
//   - widths map to the shell's `layout` prop: P1 360 and P2 390 -> phone, T 820 -> tablet, 1280 -> laptop (the 744/1180 breakpoints
//     are in public/app.css);
//   - tap areas, font sizes, stacking and clipping are read from the SHIPPED stylesheets (public/app.css + public/tokens.css) with a
//     small cascade engine (cssom below: media queries, specificity, var(), inheritance, a few units). It resolves what the rendered
//     elements (tag, class, attributes, inline style) get, not what a browser would paint;
//   - effects run (see `hooks`) against a fake document/window so Escape / tap-outside / focus can be exercised; real focus order,
//     scrolling and hit testing cannot.
// Real-browser (Playwright, three viewports) checks of the same criteria stay a manual follow-up (PRD "Risks and assumptions").
import { vi } from "vitest";
import { readFileSync } from "node:fs";
import { Mount, fixtures, hooksMock, textOf, nameOf, type N } from "../ipad-kanban-layout/harness";
import { TODAY, kids, load } from "../ipad-kanban-layout/data";
import { buildOverview } from "../../../src/features/views/domain/views";

export { fixtures, Mount, textOf, nameOf };
export type { N };

// ---------------------------------------------------------------------------------------------------------------- viewports
export const P1 = { w: 360, h: 640, layout: "phone" } as const;
export const P2 = { w: 390, h: 844, layout: "phone" } as const;
export const T = { w: 820, h: 1180, layout: "tablet" } as const;
export const L = { w: 1280, h: 800, layout: "laptop" } as const;
export type VP = { w: number; h: number; layout: "phone" | "tablet" | "laptop" };

// ---------------------------------------------------------------------------------------------------------------- environment
class Bus {
  map = new Map<string, Set<(e: any) => void>>();
  addEventListener(t: string, f: (e: any) => void) { (this.map.get(t) ?? this.map.set(t, new Set()).get(t)!).add(f); }
  removeEventListener(t: string, f: (e: any) => void) { this.map.get(t)?.delete(f); }
  dispatch(t: string, e: any) { for (const f of [...(this.map.get(t) ?? [])]) f({ type: t, preventDefault() {}, stopPropagation() {}, ...e }); }
}
export const doc = new Bus() as Bus & { visibilityState: string; activeElement: any };
export const win = new Bus() as Bus & { innerWidth: number; innerHeight: number };

export interface Call { method: string; url: string; body: any }
export const net: { calls: Call[]; fail: boolean; routes: ((c: Call) => unknown | undefined)[] } = { calls: [], fail: false, routes: [] };
export const writes = () => net.calls.filter((c) => c.method !== "GET");

const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };

/** Fresh fake browser per test: fake document/window, storage that survives a "reload" (a new Mount), history/location, fetch, timers. */
export function installEnv(vp: VP = P1) {
  net.calls.length = 0; net.fail = false; net.routes.length = 0;
  doc.map.clear(); win.map.clear();
  doc.visibilityState = "visible"; doc.activeElement = null;
  win.innerWidth = vp.w; win.innerHeight = vp.h;
  const loc: any = { hostname: "localhost", search: "", hash: "", pathname: "/", href: "http://localhost/" };
  const sync = (url?: string | null) => { if (!url) return; const u = new URL(String(url), "http://localhost/"); loc.search = u.search; loc.hash = u.hash; loc.pathname = u.pathname; };
  vi.stubGlobal("document", doc); vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", memStore()); vi.stubGlobal("sessionStorage", memStore());
  vi.stubGlobal("location", loc);
  vi.stubGlobal("history", { replaceState: (_: unknown, __: string, url?: string) => sync(url), pushState: (_: unknown, __: string, url?: string) => sync(url), back() {} });
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date("2026-11-25T09:00:00+01:00")); // = TODAY of the shared fixtures, Amsterdam
  vi.stubGlobal("fetch", async (url: string, init?: any) => {
    const call: Call = { method: init?.method ?? "GET", url: String(url), body: init?.body ? JSON.parse(init.body) : undefined };
    net.calls.push(call);
    const custom = net.routes.map((r) => r(call)).find((x) => x !== undefined);
    if (custom !== undefined) return { ok: true, status: 200, json: async () => custom };
    if (net.fail && call.method !== "GET") return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ card: { id: "x" } }) };
  });
  // Real timers are awaited by Mount.settle; with fake timers it would hang, so settle by draining microtasks instead.
  (Mount.prototype as any).settle = async function () { for (let i = 0; i < 40; i++) await Promise.resolve(); this.render(); };
}
export const route = (re: RegExp, answer: (c: Call) => unknown | undefined) => { net.routes.push((c) => (re.test(c.url) ? answer(c) : undefined)); };

/** Advance fake time (timers + Date) and let the UI re-render. */
export async function wait(m: Mount, ms: number) { vi.advanceTimersByTime(ms); await m.settle(); }

// useEffect that really runs (the shared hooksMock ignores effects): after the render that changed its deps, with cleanup of the previous run.
const pending: (() => void)[] = [];
let flushing = false;
const flush = () => { if (flushing) return; flushing = true; queueMicrotask(() => { flushing = false; while (pending.length) pending.shift()!(); }); };
function effect(fn: () => void | (() => void), deps?: unknown[]) {
  const slot = (hooksMock as any).useRef({ deps: undefined as unknown[] | undefined, cleanup: null as null | (() => void), ran: false });
  const s = slot.current;
  const changed = !s.ran || deps === undefined || !deps.every((d, i) => Object.is(d, s.deps?.[i])) || deps.length !== s.deps?.length;
  if (!changed) return;
  s.ran = true; s.deps = deps;
  pending.push(() => { s.cleanup?.(); const c = fn(); s.cleanup = typeof c === "function" ? c : null; });
  flush();
}
export const hooks = { ...hooksMock, useEffect: effect, useLayoutEffect: effect };
/** usePoll replacement: fixture by exact path, else by path without the query string. */
export const poll = (path: string | null) => {
  const data = path === null ? null : (fixtures[path] ?? fixtures[path.split("?")[0]!] ?? null);
  return { data: data as unknown, error: null, reload: async () => undefined };
};

// ---------------------------------------------------------------------------------------------------------------- app + data
export async function mountApp(vp: VP = P1, opts: { features?: boolean } = {}) {
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { h } = await import("preact");
  const uis: Record<string, any> = {};
  if (opts.features !== false) {
    uis.review = (await import("../../../src/features/review/ui/index")).ui;
    uis.plan = (await import("../../../src/features/plan/ui/index")).ui;
    uis.runs = (await import("../../../src/features/runs/ui/index")).ui;
    uis.schedule = (await import("../../../src/features/schedule/ui/index")).ui;
    uis["loui-week"] = (await import("../../../src/features/loui-week/ui/index")).ui;
    uis.views = (await import("../../../src/features/views/ui/index")).ui;
    uis.uitjes = (await import("../../../src/features/uitjes/ui/index")).ui;
  }
  const m = new Mount(h(Shell as any, { me: "Dan", registry: buildRegistry(uis), layout: vp.layout, onUnauthorized: () => undefined, onLogout: () => undefined }));
  await m.settle();
  return m;
}
// HC-35 criteria 15-18: on phone the bottom tab bar is gone; a "Menu" hamburger opens a panel (nav "Hoofdmenu") with all eight destinations.
// On tablet/laptop the same nav is the top bar. Navigation helpers therefore open the menu first when no "Hoofdmenu" nav is showing.
const hoofdmenuNav = (m: Mount) => m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0];
export const menuButton = (m: Mount) => m.all((n) => n.tag === "button" && n.props["data-menu"] === "button")[0];
export async function openMenu(m: Mount) { if (!hoofdmenuNav(m)) { const b = menuButton(m); if (!b) throw new Error("Menu button missing"); await m.click(b); } }
export const tabButton = (m: Mount, name: string) => { const nav = hoofdmenuNav(m); return nav && m.buttons(nav.kids).find((b) => m.text([b]) === name); };
export async function gotoTab(m: Mount, name: string) { await openMenu(m); const t = tabButton(m, name); if (!t) throw new Error(`tab ${name} missing`); await m.click(t); }
/** Meer -> section (by visible title). Schoolnieuws, Schema and Uitjes moved to top tabs (HC-35 criteria 6, 7, 14): they are reached there. */
const MOVED: [RegExp, string][] = [[/^Schoolnieuws$/i, "Schoolnieuws"], [/^Schema$/i, "Schema"], [/^Uitjes$|^Things to do$/i, "Things to do"]];
export async function gotoMeer(m: Mount, section: string | RegExp) {
  const moved = MOVED.find(([re]) => (typeof section === "string" ? re.test(section) : section.source.length > 0 && re.test(section.source.replace(/^\^|\$$/g, ""))));
  if (moved) { await gotoTab(m, moved[1]); return; }
  await gotoTab(m, "Meer");
  const b = m.button(section);
  if (!b) throw new Error(`Meer section ${String(section)} missing`);
  await m.click(b);
}
export const aliveCards = () => (fixtures["/views/tasks"] as any).cards as any[];

export interface Review { id: string; title: string; proposed?: any; needs?: string | null; reasonLabel?: string; targetType?: string }
export const reviewItem = (o: Review) => ({
  id: o.id, reason: "low_confidence", reasonLabel: o.reasonLabel ?? "Onzeker, graag controleren", confidence: 0.5, createdAt: "2026-11-24T10:00:00Z",
  targetType: o.targetType ?? "date", title: o.title, targetMissing: false, needs: o.needs ?? null,
  proposed: o.proposed ?? { start: "2026-12-03", end: null, allDay: true, kind: "event", kidId: "loui", visibility: "family", due: null },
  sources: [], mail: null,
});
export const PLAN_TYPES = [
  { id: "verjaardag", label: "Verjaardag", level: "family" }, { id: "afspraak", label: "Afspraak", level: "cockpit" }, { id: "anders", label: "Anders", level: "cockpit" },
];
export const LONG_PREP = "Cadeau voor oma Riet uitzoeken, inpakken en een kaart laten tekenen door de kinderen voor het feest";

/** Standard fixtures: the shared kanban data plus every endpoint the Meer sections and the + Plan sheet read. */
export function loadAll(o: { review?: number; cards?: any[]; drafts?: { id: string; text: string; createdAt: string }[] } = {}) {
  load(o.cards ? { cards: o.cards } : {});
  const n = o.review ?? 0;
  const items = Array.from({ length: n }, (_, i) => reviewItem({ id: `r${i + 1}`, title: `Voorstel ${i + 1}` }));
  const base = fixtures["/views/overview"] as any;
  fixtures["/views/overview"] = { ...buildOverview({ me: "Dan", today: TODAY, dates: [], cards: [], summaries: [], reviewOpen: n }), ...base, reviewCount: n };
  fixtures["/review"] = { items };
  fixtures["/plan/options"] = { me: "Dan", today: TODAY, kids, projects: [{ id: "p1", name: "Verhuizing" }], types: PLAN_TYPES };
  fixtures["/plan/drafts"] = { drafts: o.drafts ?? [] };
  fixtures["/runs"] = { runs: [runView()] };
  fixtures["/runs/watch"] = { warning: false, message: "" };
  fixtures["/schedule"] = { entries: [{ id: "s1", kid_id: "loui", title: "Zwemmen", place: "Zwembad", weekday: 3, start_time: "16:00", end_time: "17:00", day_part: null, valid_from: "2026-09-01", valid_until: null, skip_school_holidays: false, exceptions: [] }] };
  fixtures["/loui-week"] = { weekStart: "2026-11-23", icons: false, days: ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"].map((d, i) => ({ date: `2026-11-${23 + i}`, weekday: d, label: `${23 + i} nov`, school: i < 5 ? "School" : null, holiday: null, schedule: [], events: [], tests: [], practise: [], bring: [] })), soon: [], soonMore: 0 };
  fixtures["/uitjes"] = { brief: null };
  fixtures["/views/news"] = fixtures["/views/news"] ?? { me: "Dan", kids, news: [] };
  route(/\/plan\/template/, () => ({ cards: [
    { title: LONG_PREP, owner: "Dan", type: "taak", due: "2026-12-01" },
    { title: "Kaart kopen", owner: "Partner", type: "taak", due: "2026-12-02" },
  ] }));
}
export const runView = () => ({
  id: "run1", startedAt: "2026-11-24T06:00:00Z", label: "Schoolmail", status: "ok", statusLabel: "Gelukt", expandedByDefault: false, read: 12, skipped: 3, senders: [],
  made: { dates: 2, cards: 1, review: 1, created: 0 }, items: [{ title: "Studiedag", source: "fx-import-001" }], dropSplit: { past: 1, boilerplate: 2 },
  sentOn: 0, heldBack: 0, heldBackActive: false, tokensIn: 1000, tokensOut: 200, durationSeconds: 12, errorReasons: [],
});

// ---------------------------------------------------------------------------------------------------------------- tree helpers
/** Ancestors-or-self path from the root to `target` (outermost first). */
export function pathTo(m: Mount, target: N): N[] {
  const walk = (xs: (N | string)[], acc: N[]): N[] | null => {
    for (const x of xs) {
      if (typeof x === "string") continue;
      if (x === target) return [...acc, x];
      const r = walk(x.kids, [...acc, x]);
      if (r) return r;
    }
    return null;
  };
  return walk(m.tree, []) ?? [target];
}
export const cls = (n: N) => String(n.props.class ?? n.props.className ?? "").split(/\s+/).filter(Boolean);
export const within = (m: Mount, root: N | undefined, pred: (n: N) => boolean) => (root ? m.all(pred, root.kids) : []);
/** Innermost element whose text holds every needle. */
export function holding(m: Mount, needles: string[], from?: (N | string)[]): N | undefined {
  const hits = m.all((n) => { const t = textOf(n); return needles.every((x) => t.includes(x)); }, from);
  return hits[hits.length - 1];
}
/** First element in `path` (innermost first) that carries the handler prop. */
export const handlerOf = (path: N[], h: string) => [...path].reverse().find((n) => typeof n.props[h] === "function");
export const visibleName = (n: N) => textOf(n).replace(/\s+/g, " ").trim();
export const isSel = (n: N) => [n.props["aria-pressed"], n.props["aria-selected"], n.props["aria-current"], n.props["aria-checked"]].some((v) => v === true || v === "true" || v === "page");
export const colLabel = (n: N) => /^.+, \d+ taken?$/.test(String(n.props["aria-label"] ?? ""));
export const columns = (m: Mount) => m.all(colLabel);

export async function typeInto(m: Mount, input: N, value: string) {
  for (const h of ["onInput", "onChange"]) if (typeof input.props[h] === "function") await m.fire(input, h, { value });
}

/** A browser-ish event sequence on the element `at` (chain from the root), dispatched to document/window listeners and the element's own handlers. */
export function fakeTarget(path: N[]) {
  const matches = (sel: string) => [...path].reverse().find((n) => matchesSimple(n, sel)) ?? null;
  return { closest: (sel: string) => matches(sel), contains: (x: unknown) => path.includes(x as N), tagName: path[path.length - 1]?.tag.toUpperCase(), nodeType: 1, getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) };
}
export async function tapAt(m: Mount, path: N[]) {
  const target = fakeTarget(path);
  for (const t of ["pointerdown", "mousedown", "touchstart", "pointerup", "mouseup", "touchend", "click"]) { doc.dispatch(t, { target, clientX: 5, clientY: 5 }); win.dispatch(t, { target, clientX: 5, clientY: 5 }); }
  await m.settle();
}
export async function pressKey(m: Mount, key: string, path: N[]) {
  const target = fakeTarget(path);
  for (const n of [...path].reverse()) if (typeof n.props.onKeyDown === "function") { n.props.onKeyDown({ key, target, currentTarget: target, preventDefault() {}, stopPropagation() {} }); break; }
  doc.dispatch("keydown", { key, target }); win.dispatch("keydown", { key, target });
  await m.settle();
}

// ---------------------------------------------------------------------------------------------------------------- css engine
interface Rule { sels: Sel[]; decl: Record<string, string>; order: number }
interface Sel { parts: { comb: " " | ">" | ""; c: Compound }[]; spec: number }
interface Compound { tag: string | null; classes: string[]; attrs: { name: string; op: string | null; value: string | null }[]; nots: Compound[]; root: boolean; dead: boolean }

let rulesCache: { w: number; rules: Rule[] } | null = null;
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");
function block(s: string, i: number): [string, number] { // s[i] === "{"; returns inner and index after "}"
  let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === "{") d++; else if (s[j] === "}") { d--; if (!d) return [s.slice(i + 1, j), j + 1]; } }
  return [s.slice(i + 1), s.length];
}
function mediaOk(cond: string, w: number): boolean {
  const feats = [...cond.matchAll(/\(([^)]*)\)/g)].map((x) => x[1]!.trim());
  if (!feats.length) return false;
  return feats.every((f) => {
    const m = f.match(/^(max|min)-width\s*:\s*([\d.]+)px$/);
    if (!m) return false; // prefers-*, hover, orientation ...: not applied
    return m[1] === "max" ? w <= Number(m[2]) : w >= Number(m[2]);
  });
}
function parseDecl(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let depth = 0, cur = "";
  const parts: string[] = [];
  for (const ch of s) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === ";" && !depth) { parts.push(cur); cur = ""; } else cur += ch; }
  parts.push(cur);
  for (const p of parts) {
    const i = p.indexOf(":"); if (i < 0) continue;
    const k = p.slice(0, i).trim().toLowerCase(); const v = p.slice(i + 1).replace(/!important/i, "").trim();
    if (k) out[k] = v;
  }
  return out;
}
function parseRules(css: string, w: number, order: { n: number }, out: Rule[]) {
  let i = 0; const s = strip(css);
  const walk = (src: string) => {
    let p = 0;
    while (p < src.length) {
      const b = src.indexOf("{", p); if (b < 0) break;
      const prelude = src.slice(p, b).trim();
      const [inner, next] = block(src, b);
      p = next;
      if (prelude.startsWith("@media")) { if (mediaOk(prelude.slice(6), w)) walk(inner); continue; }
      if (prelude.startsWith("@")) continue;
      const sels = splitTop(prelude, ",").map(parseSel).filter((x): x is Sel => !!x);
      if (sels.length) out.push({ sels, decl: parseDecl(inner), order: order.n++ });
    }
  };
  void i; walk(s);
}
const splitTop = (s: string, sep: string) => { const out: string[] = []; let d = 0, cur = ""; for (const ch of s) { if (ch === "(" || ch === "[") d++; if (ch === ")" || ch === "]") d--; if (ch === sep && !d) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()).filter(Boolean); };
function parseCompound(src: string): Compound {
  const c: Compound = { tag: null, classes: [], attrs: [], nots: [], root: false, dead: false };
  let i = 0;
  const tag = src.match(/^[a-zA-Z][\w-]*|^\*/); if (tag) { c.tag = tag[0] === "*" ? null : tag[0]!.toLowerCase(); i = tag[0]!.length; }
  while (i < src.length) {
    const ch = src[i]!;
    if (ch === ".") { const m = src.slice(i).match(/^\.([\w-]+)/)!; c.classes.push(m[1]!); i += m[0].length; }
    else if (ch === "#") { const m = src.slice(i).match(/^#([\w-]+)/)!; c.attrs.push({ name: "id", op: "=", value: m[1]! }); i += m[0].length; }
    else if (ch === "[") { const j = src.indexOf("]", i); const m = src.slice(i + 1, j).match(/^([\w-]+)\s*(?:([~|^$*]?=)\s*"?([^"]*)"?)?$/); if (m) c.attrs.push({ name: m[1]!, op: m[2] ?? null, value: m[3] ?? null }); else c.dead = true; i = j + 1; }
    else if (ch === ":") {
      const m = src.slice(i).match(/^::?([\w-]+)(\(([^)]*)\))?/)!;
      if (src[i + 1] === ":") c.dead = true;
      else if (m[1] === "root") c.root = true;
      else if (m[1] === "not" && m[3] !== undefined) c.nots.push(parseCompound(m[3]));
      else c.dead = true; // :hover :focus :has :first-child ... are not applied
      i += m[0].length;
    } else { c.dead = true; i++; }
  }
  return c;
}
function parseSel(src: string): Sel | null {
  const toks = src.replace(/\s*>\s*/g, " > ").split(/\s+/).filter(Boolean);
  const parts: Sel["parts"] = []; let comb: " " | ">" | "" = "";
  for (const t of toks) { if (t === ">") { comb = ">"; continue; } if (t === "+" || t === "~") return null; parts.push({ comb: parts.length ? (comb || " ") : "", c: parseCompound(t) }); comb = ""; }
  if (!parts.length || parts.some((p) => p.c.dead)) return null;
  let spec = 0;
  for (const p of parts) spec += (p.c.tag ? 1 : 0) + p.c.classes.length * 100 + p.c.attrs.length * 100 + p.c.nots.reduce((a, n) => a + n.classes.length * 100 + n.attrs.length * 100, 0) + (p.c.root ? 100 : 0);
  return { parts, spec };
}
function attrOf(n: N, name: string): string | null {
  if (name === "class") return cls(n).join(" ") || null;
  const v = n.props[name === "for" ? "htmlFor" : name];
  if (v === undefined || v === null || v === false && !name.startsWith("aria-") && !name.startsWith("data-")) return null;
  return String(v);
}
function matchCompound(n: N, c: Compound): boolean {
  if (c.root) return n.tag === "html";
  if (c.tag && n.tag !== c.tag) return false;
  const have = cls(n);
  if (!c.classes.every((x) => have.includes(x))) return false;
  for (const a of c.attrs) {
    const v = attrOf(n, a.name);
    if (v === null) return false;
    if (a.op === null || a.op === undefined) continue;
    if (a.op === "=" && v !== a.value) return false;
    if (a.op === "~=" && !v.split(/\s+/).includes(a.value!)) return false;
    if (a.op === "^=" && !v.startsWith(a.value!)) return false;
    if (a.op === "$=" && !v.endsWith(a.value!)) return false;
    if (a.op === "*=" && !v.includes(a.value!)) return false;
  }
  return !c.nots.some((x) => matchCompound(n, x));
}
function matchesSimple(n: N, sel: string): boolean { const s = sel.split(",").map((x) => parseCompound(x.trim())); return s.some((c) => !c.dead && matchCompound(n, c)); }
function matchSel(chain: N[], idx: number, sel: Sel, k = sel.parts.length - 1): boolean {
  const el = chain[idx]; if (!el || !matchCompound(el, sel.parts[k]!.c)) return false;
  if (k === 0) return true;
  const comb = sel.parts[k]!.comb;
  if (comb === ">") return matchSel(chain, idx - 1, sel, k - 1);
  for (let j = idx - 1; j >= 0; j--) if (matchSel(chain, j, sel, k - 1)) return true;
  return false;
}

const UA: Record<string, Record<string, string>> = {
  button: { "font-size": "13.333px", "line-height": "normal", display: "inline-block" }, input: { "font-size": "13.333px", "line-height": "normal", display: "inline-block" },
  select: { "font-size": "13.333px", "line-height": "normal", display: "inline-block" }, textarea: { "font-size": "13.333px", "line-height": "normal", display: "inline-block" },
  span: { display: "inline" }, a: { display: "inline" }, label: { display: "inline" }, strong: { display: "inline" }, em: { display: "inline" }, small: { display: "inline" },
  li: { display: "list-item" }, h1: { "font-size": "32px", display: "block" }, h2: { "font-size": "24px", display: "block" }, h3: { "font-size": "18.72px", display: "block" },
  dl: { display: "block" }, dt: { display: "block" }, dd: { display: "block" }, fieldset: { display: "block" }, legend: { display: "block" }, form: { display: "block" },
};
const INHERITED = new Set(["font-size", "line-height", "white-space"]);
const UNITLESS = new Set(["z-index", "flex", "flex-grow", "flex-shrink", "line-height", "opacity", "font-weight", "order"]);

export type Style = Record<string, string>;
function expand(d: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) {
    const box = (name: string) => { const t = v.split(/\s+(?![^(]*\))/); const [a, b = a, c = a, e = b] = t; out[`${name}-top`] = a!; out[`${name}-right`] = b; out[`${name}-bottom`] = c!; out[`${name}-left`] = e; };
    if (k === "padding") box("padding");
    else if (k === "padding-block") { const t = v.split(/\s+/); out["padding-top"] = t[0]!; out["padding-bottom"] = t[1] ?? t[0]!; }
    else if (k === "padding-inline") { const t = v.split(/\s+/); out["padding-left"] = t[0]!; out["padding-right"] = t[1] ?? t[0]!; }
    else if (k === "font") { if (v === "inherit") { out["font-size"] = "inherit"; out["line-height"] = "inherit"; } else { const m = v.match(/(?:^|\s)([\d.]+(?:px|rem|em))(?:\/(\S+))?\s/); if (m) { out["font-size"] = m[1]!; if (m[2]) out["line-height"] = m[2]; } } }
    else if (k === "flex") { const t = v.split(/\s+/); if (v === "none") out["flex-grow"] = "0"; else { out["flex-grow"] = t[0]!; if (t[2]) out["flex-basis"] = t[2]; } }
    else if (k === "background") { out["background-color"] = v; out["background"] = v; }
    else if (k === "overflow") { const t = v.split(/\s+/); out["overflow-x"] = t[0]!; out["overflow-y"] = t[1] ?? t[0]!; }
    else out[k] = v;
  }
  return out;
}
function inlineStyle(n: N): Record<string, string> {
  const s = n.props.style; if (!s) return {};
  if (typeof s === "string") return parseDecl(s);
  const o: Record<string, string> = {};
  for (const [k, v] of Object.entries(s as Record<string, unknown>)) { if (v === undefined || v === null || v === false) continue; const kk = k.replace(/[A-Z]/g, (x) => `-${x.toLowerCase()}`); o[kk] = typeof v === "number" && !UNITLESS.has(kk) ? `${v}px` : String(v); }
  return o;
}
const virtual = (tag: string, props: Record<string, unknown> = {}): N => ({ tag, props, kids: [] });
const CSS = ["public/tokens.css", "public/app.css"].map((f) => readFileSync(f, "utf8")).join("\n");

/** Computed style (subset) of the last element of `path`, as the shipped stylesheets would give it at viewport width `w`. */
export function computed(path: N[], w: number, extraCss = ""): Style {
  if (!rulesCache || rulesCache.w !== w || extraCss) { const rules: Rule[] = []; parseRules(CSS + "\n" + extraCss, w, { n: 0 }, rules); if (!extraCss) rulesCache = { w, rules }; else return compute(path, w, rules); }
  return compute(path, w, rulesCache.rules);
}
function compute(path: N[], w: number, rules: Rule[]): Style {
  const chain = [virtual("html"), virtual("body"), ...path];
  let parent: Style = {};
  let cur: Style = {};
  for (let i = 0; i < chain.length; i++) {
    const el = chain[i]!;
    const hits: { spec: number; order: number; decl: Record<string, string> }[] = [];
    for (const r of rules) for (const s of r.sels) if (matchSel(chain, i, s)) hits.push({ spec: s.spec, order: r.order, decl: r.decl });
    hits.sort((a, b) => a.spec - b.spec || a.order - b.order);
    const st: Style = {};
    for (const [k, v] of Object.entries(parent)) if (INHERITED.has(k) || k.startsWith("--")) st[k] = v;
    for (const [k, v] of Object.entries(UA[el.tag] ?? {})) if (!INHERITED.has(k) || !(k in st) || el.tag in UA) st[k] = v;
    const own = [...hits.map((h) => h.decl), inlineStyle(el)];
    for (const d of own) for (const [k, v] of Object.entries(expand(d))) st[k] = v;
    // resolve var() and inherit keywords
    for (const [k, v] of Object.entries(st)) if (v.includes("var(")) st[k] = subst(v, st);
    if (st["font-size"] === "inherit") st["font-size"] = parent["font-size"] ?? "16px";
    if (st["line-height"] === "inherit") st["line-height"] = parent["line-height"] ?? "normal";
    if (!st["font-size"]) st["font-size"] = parent["font-size"] ?? "16px";
    // font-size in em/rem/% relative to parent
    const fs = px(st["font-size"], { w, fs: px(parent["font-size"] ?? "16px", { w, fs: 16 }) ?? 16 });
    if (fs !== null) st["font-size"] = `${fs}px`;
    // keep unitless line-height as a multiplier
    parent = st; cur = st;
  }
  return cur;
}
function subst(v: string, st: Style, depth = 0): string {
  if (depth > 6) return v;
  return v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, (_, name: string, fb?: string) => { const x = st[name]; return x !== undefined ? subst(x, st, depth + 1) : (fb ?? ""); });
}
/** A CSS length to px (null when it cannot be resolved: %, auto, min(), ...). */
export function px(v: string | undefined, ctx: { w: number; fs: number }): number | null {
  if (v === undefined) return null;
  let s = v.trim();
  if (s === "0") return 0;
  const calc = s.match(/^calc\((.*)\)$/); if (calc) s = calc[1]!;
  if (calc || /[+*/]|\s-\s/.test(s)) {
    const toks = s.split(/\s+/); let acc: number | null = null; let op = "+";
    for (const t of toks) { if (["+", "-", "*", "/"].includes(t)) { op = t; continue; } const x = /^[\d.]+$/.test(t) ? Number(t) : px(t, ctx); if (x === null) return null; acc = acc === null ? x : op === "+" ? acc + x : op === "-" ? acc - x : op === "*" ? acc * x : acc / x; }
    return acc;
  }
  const m = s.match(/^(-?[\d.]+)(px|rem|em|vw|vh|vmin)?$/); if (!m) return null;
  const n = Number(m[1]);
  switch (m[2]) { case "px": case undefined: return n; case "rem": return n * 16; case "em": return n * ctx.fs; case "vw": return (n * ctx.w) / 100; case "vh": return (n * 800) / 100; default: return null; }
}
const lineH = (st: Style, w: number) => { const fs = px(st["font-size"], { w, fs: 16 }) ?? 16; const lh = st["line-height"]; if (!lh || lh === "normal") return fs * 1.2; if (/^[\d.]+$/.test(lh)) return Number(lh) * fs; return px(lh, { w, fs }) ?? fs * 1.2; };
const inline = (st: Style) => st.display === "inline";

/** Box the user can tap: [width, height] in px as far as the stylesheet says; content-based estimate when nothing is declared. */
export function tapArea(m: Mount, n: N, w: number): { width: number; height: number } {
  const st = computed(pathTo(m, n), w);
  const fs = px(st["font-size"], { w, fs: 16 }) ?? 16; const ctx = { w, fs };
  const p = (k: string) => px(st[k], ctx) ?? 0;
  const text = textOf(n).replace(/\s+/g, " ").trim();
  const contentH = lineH(st, w) + p("padding-top") + p("padding-bottom");
  const contentW = Math.max(1, text.length) * fs * 0.55 + p("padding-left") + p("padding-right");
  const h = inline(st) ? lineH(st, w) : Math.max(px(st.height, ctx) ?? contentH, px(st["min-height"], ctx) ?? 0);
  const wd = inline(st) ? contentW : Math.max(px(st.width, ctx) ?? contentW, px(st["min-width"], ctx) ?? 0);
  return { width: wd, height: h };
}
export const fontPx = (m: Mount, n: N, w: number) => px(computed(pathTo(m, n), w)["font-size"], { w, fs: 16 }) ?? 0;
export const styleOf = (m: Mount, n: N, w: number) => computed(pathTo(m, n), w);

/** Does `child` get a line of its own inside `parent` (not side by side with a sibling)? */
export function ownLine(m: Mount, child: N, w: number): boolean {
  const path = pathTo(m, child); const parent = path[path.length - 2]; if (!parent) return true;
  const ps = computed(path.slice(0, -1), w); const cs = computed(path, w);
  const d = ps.display ?? "block";
  const flexRow = (d === "flex" || d === "inline-flex") && !/column/.test(ps["flex-direction"] ?? "row");
  if (flexRow) return /^wrap/.test(ps["flex-wrap"] ?? "") && (cs.width === "100%" || cs["flex-basis"] === "100%");
  if (d === "grid" || d === "inline-grid") return true;
  const cd = cs.display ?? "block";
  return !["inline", "inline-block", "inline-flex"].includes(cd) || cs.width === "100%";
}
