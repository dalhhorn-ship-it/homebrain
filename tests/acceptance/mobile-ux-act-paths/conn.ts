// Environment for the HC-32 slice 7 tests (poor connection and navigation): the REAL usePoll and api() run here (effects, timers,
// fetch), against a fake network that can go offline, answer 401, hold answers back and fail writes. Hooks are helpers.hooks with
// useCallback/useMemo memoised by their dependencies (the shared mock re-creates them every render, which would re-run every poll effect).
// Still no browser: history is a small stack model that fires popstate/hashchange on back(); storage, IndexedDB and Cache Storage are spies.
import { vi } from "vitest";
import { hooks as base, installEnv, win, fixtures, Mount, P1, type VP } from "./helpers";
import { hooksMock } from "../ipad-kanban-layout/harness";

function memo<T>(make: () => T, deps?: unknown[]): T {
  const slot = (hooksMock as any).useRef({ deps: undefined as unknown[] | undefined, val: undefined as unknown, ran: false });
  const s = slot.current;
  if (!s.ran || !deps || !deps.every((d, i) => Object.is(d, s.deps?.[i])) || deps.length !== s.deps?.length) { s.val = make(); s.deps = deps; s.ran = true; }
  return s.val as T;
}
export const hooks = { ...base, useCallback: (f: unknown, deps?: unknown[]) => memo(() => f, deps), useMemo: (f: () => unknown, deps?: unknown[]) => memo(f, deps) };

export interface Net {
  online: boolean; unauth: boolean;
  /** GET paths (regexp on the /api/app path) whose answer waits until release() */
  hold: RegExp[]; holdWrites: RegExp[]; held: (() => void)[];
  /** write paths that answer 500 */
  failWrites: RegExp[]; failAll: boolean;
  calls: { method: string; path: string; body: any; t: number }[];
  release(): Promise<void>;
}
export const wire: Net = { online: true, unauth: false, hold: [], holdWrites: [], held: [], failWrites: [], failAll: false, calls: [], async release() { const h = [...this.held]; this.held.length = 0; h.forEach((f) => f()); for (let i = 0; i < 40; i++) await Promise.resolve(); } };

export interface Spy { storage: { key: string; value: string }[]; idb: string[]; caches: string[]; pushes: { state: unknown; url?: string }[]; left: boolean }
export const spy: Spy = { storage: [], idb: [], caches: [], pushes: [], left: false };

export function bootEnv(vp: VP = P1) {
  installEnv(vp);
  wire.online = true; wire.unauth = false; wire.hold = []; wire.holdWrites = []; wire.held = []; wire.failWrites = []; wire.failAll = false; wire.calls = [];
  spy.storage = []; spy.idb = []; spy.caches = []; spy.pushes = []; spy.left = false;
  const t0 = Date.now();
  fixtures["/me"] = { owner: "Dan" };
  vi.stubGlobal("fetch", async (url: string, init?: any) => {
    const method = init?.method ?? "GET";
    const path = String(url).replace(/^\/api\/app/, "").split("?")[0]!;
    wire.calls.push({ method, path, body: init?.body ? JSON.parse(init.body) : undefined, t: Date.now() - t0 });
    if (!wire.online) throw new TypeError("Failed to fetch");
    if (wire.unauth) return { ok: false, status: 401, json: async () => ({}) };
    if ((method === "GET" ? wire.hold : wire.holdWrites).some((r) => r.test(path))) await new Promise<void>((res) => wire.held.push(res));
    if (!wire.online) throw new TypeError("Failed to fetch");
    if (method !== "GET" && (wire.failAll || wire.failWrites.some((r) => r.test(path)))) return { ok: false, status: 500, json: async () => ({}) };
    const body = method === "GET" ? fixtures[path] : { card: { id: "x" } };
    if (method === "GET" && body === undefined) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(body)) };
  });
  const mem = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { spy.storage.push({ key: k, value: String(v) }); mem.set(k, String(v)); }, removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } });
  vi.stubGlobal("indexedDB", { open: (name: string) => { spy.idb.push(String(name)); return {}; } });
  vi.stubGlobal("caches", { open: async (name: string) => { spy.caches.push(`open:${name}`); return { put: async (k: unknown) => { spy.caches.push(`put:${String((k as any)?.url ?? k)}`); }, add: async () => { spy.caches.push("add"); }, addAll: async () => { spy.caches.push("addAll"); } }; }, match: async () => undefined, keys: async () => [], delete: async () => true });
  // history: a stack that fires popstate (and hashchange) on back(); leaving the app at the first entry is recorded
  const loc: any = (globalThis as any).location;
  const entries: { state: unknown; url: string }[] = [{ state: null, url: "/" }];
  let at = 0;
  const go = (url?: string | null) => { if (!url) return; const u = new URL(String(url), "http://localhost/"); loc.search = u.search; loc.hash = u.hash; loc.pathname = u.pathname; };
  const fire = () => { go(entries[at]!.url); win.dispatch("popstate", { state: entries[at]!.state }); win.dispatch("hashchange", {}); };
  vi.stubGlobal("history", {
    get state() { return entries[at]!.state; },
    get length() { return entries.length; },
    pushState: (state: unknown, _t: string, url?: string | null) => { spy.pushes.push({ state, url: url ?? undefined }); entries.length = at + 1; entries.push({ state, url: url ? String(url) : entries[at]!.url }); at++; go(url); },
    replaceState: (state: unknown, _t: string, url?: string | null) => { entries[at] = { state, url: url ? String(url) : entries[at]!.url }; go(url); },
    back: () => { if (at === 0) { spy.left = true; return; } at--; fire(); },
    forward: () => { if (at < entries.length - 1) { at++; fire(); } },
    go: (n: number) => { if (n < 0) for (let i = 0; i < -n; i++) (globalThis as any).history.back(); },
  });
  return { entries: () => entries, atIndex: () => at };
}

export async function bootApp(vp: VP = P1): Promise<Mount> {
  const { App } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { h } = await import("preact");
  const m = new Mount(h(App as any, { registry: buildRegistry(featureUis as any) }));
  await settleAll(m);
  return m;
}
export async function settleAll(m: Mount, rounds = 6) { for (let i = 0; i < rounds; i++) await m.settle(); }
