// Shared by the ipad-kanban acceptance suites. There is no DOM library in this repo, so components are rendered
// by a tiny stateful vnode renderer (hooks are real enough for useState/useRef; effects never run; useEffect-driven
// document listeners such as Cmd+K or Esc-on-document are therefore NOT reachable here and are listed as manual).
// Data comes through the real `usePoll` replaced by a fixture lookup (see pollMock); `fetch` is stubbed and recorded.
import { vi } from "vitest";
import type { VNode } from "preact";

export interface N { tag: string; props: Record<string, any>; kids: (N | string)[] }
type Slots = unknown[];
const store = new Map<string, Slots>();
let visited = new Set<string>();
let ctx: { slots: Slots; i: number } | null = null;
let current: Mount | null = null;
let rendering = false;

const dirty = () => { if (current && !rendering) queueMicrotask(() => current?.render()); else if (current) current.again = true; };

export const hooksMock = {
  useState(init: unknown) {
    const c = ctx!; const idx = c.i++;
    if (!(idx in c.slots)) c.slots[idx] = typeof init === "function" ? (init as () => unknown)() : init;
    const set = (v: unknown) => {
      const nv = typeof v === "function" ? (v as (x: unknown) => unknown)(c.slots[idx]) : v;
      if (!Object.is(nv, c.slots[idx])) { c.slots[idx] = nv; dirty(); }
    };
    return [c.slots[idx], set];
  },
  useReducer(red: (s: unknown, a: unknown) => unknown, init: unknown) {
    const c = ctx!; const idx = c.i++;
    if (!(idx in c.slots)) c.slots[idx] = init;
    return [c.slots[idx], (a: unknown) => { c.slots[idx] = red(c.slots[idx], a); dirty(); }];
  },
  useRef(v: unknown) { const c = ctx!; const idx = c.i++; if (!(idx in c.slots)) c.slots[idx] = { current: v }; return c.slots[idx]; },
  useMemo(f: () => unknown) { ctx!.i++; return f(); },
  useCallback(f: unknown) { ctx!.i++; return f; },
  useEffect() { ctx!.i++; },
  useLayoutEffect() { ctx!.i++; },
  useId() { return `id${ctx!.i++}`; },
  useContext() { return undefined; },
};

/** usePoll replacement: returns whatever the test put in `fixtures[path]`. */
export const fixtures: Record<string, unknown> = {};
export const pollMock = (path: string) => ({ data: (fixtures[path] ?? null) as unknown, error: null, reload: async () => undefined });

function expand(v: any, path: string, out: (N | string)[]): void {
  if (v == null || typeof v === "boolean") return;
  if (typeof v === "string" || typeof v === "number") { out.push(String(v)); return; }
  if (Array.isArray(v)) { v.forEach((c, i) => expand(c, `${path}[${i}]`, out)); return; }
  const node = v as VNode<any>;
  const props = (node.props ?? {}) as Record<string, any>;
  if (typeof node.type === "function") {
    const p = `${path}/${(node.type as any).name || "anon"}${node.key != null ? `#${node.key}` : ""}`;
    visited.add(p);
    if (!store.has(p)) store.set(p, []);
    const prev = ctx; ctx = { slots: store.get(p)!, i: 0 };
    let res: unknown;
    try { res = (node.type as (p: unknown) => unknown)(props); } finally { ctx = prev; }
    expand(res, p, out);
    return;
  }
  const kids: (N | string)[] = [];
  expand(props.children, `${path}/${String(node.type)}${node.key != null ? `#${node.key}` : ""}`, kids);
  out.push({ tag: String(node.type), props, kids });
}

export class Mount {
  tree: N[] = []; again = false;
  constructor(public root: unknown) { store.clear(); current = this; this.render(); }
  render() {
    current = this; rendering = true; let n = 0;
    do {
      this.again = false; visited = new Set();
      const out: (N | string)[] = [];
      expand(this.root, "", out);
      this.tree = out.filter((x): x is N => typeof x !== "string");
      for (const k of [...store.keys()]) if (!visited.has(k)) store.delete(k);
    } while (this.again && ++n < 25);
    rendering = false;
  }
  /** Call a handler prop (onClick, onInput, ...) like the browser would and re-render. */
  async fire(node: N, handler: string, ev: Record<string, unknown> = {}) {
    const fn = node.props[handler];
    if (typeof fn !== "function") throw new Error(`no ${handler} on <${node.tag}>`);
    const target = { value: ev.value, checked: ev.checked };
    await fn({ preventDefault() {}, stopPropagation() {}, currentTarget: target, target, ...ev });
    await this.settle();
  }
  click(node: N) { return this.fire(node, "onClick"); }
  async settle() { await new Promise((r) => setTimeout(r, 0)); this.render(); }
  all(pred: (n: N) => boolean, from: (N | string)[] = this.tree): N[] {
    const out: N[] = [];
    const walk = (xs: (N | string)[]) => { for (const x of xs) if (typeof x !== "string") { if (pred(x)) out.push(x); walk(x.kids); } };
    walk(from);
    return out;
  }
  flat(from: (N | string)[] = this.tree): N[] { return this.all(() => true, from); }
  byAttr(attr: string, value?: string) { return this.all((n) => n.props[attr] !== undefined && (value === undefined || String(n.props[attr]) === value)); }
  button(name: string | RegExp, from?: (N | string)[]) {
    return this.all((n) => (n.tag === "button" || n.props.role === "button") && match(name, nameOf(n)), from)[0];
  }
  buttons(from?: (N | string)[]) { return this.all((n) => n.tag === "button" || n.props.role === "button", from); }
  text(from: (N | string)[] = this.tree) { return squash(textOf(from)); }
}

export const textOf = (x: N | string | (N | string)[]): string =>
  Array.isArray(x) ? x.map(textOf).join(" ") : typeof x === "string" ? x : x.kids.map(textOf).join(" ");
export const squash = (s: string) => s.replace(/\s+/g, " ").trim();
export const nameOf = (n: N) => squash(typeof n.props["aria-label"] === "string" ? n.props["aria-label"] : textOf(n));
const match = (m: string | RegExp, s: string) => (typeof m === "string" ? s === m : m.test(s));
export const selected = (n: N) => [n.props["aria-pressed"], n.props["aria-selected"], n.props["aria-current"], n.props["aria-checked"]].some((v) => v === true || v === "true" || v === "page");

/** Fetch stub: records every call, answers 200 with `{card: ...}`-less empty JSON unless `fail` is set. */
export const calls: { method: string; url: string; body: any }[] = [];
export function stubFetch(opts: { fail?: boolean } = {}) {
  calls.length = 0;
  // Freeze Date to the fixtures' today (2026-11-25, Amsterdam): src/ui/App.tsx reads the real clock (TD-038).
  // Restored by tests/acceptance/setup-clock.ts (global afterEach).
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-25T09:00:00+01:00"));
  vi.stubGlobal("fetch", async (url: string, init?: any) => {
    calls.push({ method: init?.method ?? "GET", url: String(url), body: init?.body ? JSON.parse(init.body) : undefined });
    if (opts.fail && init?.method && init.method !== "GET") return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ card: { id: "x" } }) };
  });
}
export const writes = () => calls.filter((c) => c.method !== "GET");
