// Fake DOM + loader for public/wall.js (no DOM library in the repo): shared by wall-js.test.ts and the Board parity test (my-week/ui/board.test.tsx).
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync("public/wall.js", "utf8");
export const IDS = ["hint", "nav", "tasks", "both", "tasks-h", "kids", "prev", "today", "next", "weeklabel", "days", "tiles", "progress", "more", "empty"];

export class El {
  children: El[] = []; attrs: Record<string, string> = {}; listeners: Record<string, (() => void)[]> = {};
  text = ""; hidden = false; disabled = false; className = ""; type = "";
  constructor(public tag: string) {}
  get textContent(): string { return this.text + this.children.map((c) => c.textContent).join(""); }
  set textContent(v: string) { this.children = []; this.text = String(v); }
  get firstChild() { return this.children[0]; }
  appendChild(c: El) { this.children.push(c); return c; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  getAttribute(k: string) { return this.attrs[k] ?? null; }
  addEventListener(t: string, f: () => void) { (this.listeners[t] ??= []).push(f); }
  click() { if (!this.disabled) for (const f of this.listeners["click"] ?? []) f(); }
  all(cls: string): El[] { return [...this.children.flatMap((c) => c.all(cls)), ...(this.className.split(" ").includes(cls) ? [this] : [])].sort(() => 0); }
}
export const walk = (e: El, f: (x: El) => void) => { f(e); e.children.forEach((c) => walk(c, f)); };
export const find = (e: El, pred: (x: El) => boolean) => { const out: El[] = []; walk(e, (x) => { if (pred(x)) out.push(x); }); return out; };

export interface Call { url: string; init?: any }
export function boot(opts: { hash?: string; search?: string; stored?: string; respond: (c: Call) => { status: number; body?: unknown } | "offline" }) {
  const els = Object.fromEntries(IDS.map((id) => [id, new El("x")]));
  els["hint"]!.hidden = true;
  const doc = {
    getElementById: (id: string) => els[id], createElement: (t: string) => new El(t), visibilityState: "visible",
    addEventListener: (t: string, f: (e?: unknown) => void) => { (doc as any)._l[t] = f; }, _l: {} as Record<string, (e?: unknown) => void>,
  };
  const store: Record<string, string> = opts.stored ? { "wall.kid": opts.stored } : {};
  const calls: Call[] = [];
  const fetch = (url: string, init?: any) => {
    const c = { url, init }; calls.push(c);
    const r = opts.respond(c);
    if (r === "offline") return Promise.reject(new Error("offline"));
    return Promise.resolve({ status: r.status, ok: r.status >= 200 && r.status < 300, json: () => Promise.resolve(r.body) });
  };
  const ctx = vm.createContext({
    document: doc, navigator: {}, URLSearchParams, Number, Math, JSON, encodeURIComponent, Promise, Error,
    location: { hash: opts.hash ?? "#t=abcdefghijklmnopqrstuvwx", search: opts.search ?? "" },
    localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
    fetch, setTimeout: (...a: [() => void, number]) => globalThis.setTimeout(...a), clearTimeout: (t: any) => globalThis.clearTimeout(t),
    setInterval: (...a: [() => void, number]) => globalThis.setInterval(...a),
  });
  vm.runInContext(SRC, ctx);
  return { els, calls, store, doc, touch: () => doc._l["pointerdown"]?.() };
}
export const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
