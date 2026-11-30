// Behaviour of public/wall.js (HC-37 criteria 1-8, 10-12) run in node against a tiny fake DOM (no DOM library in the repo).
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SRC = readFileSync("public/wall.js", "utf8");
const IDS = ["hint", "nav", "tasks", "both", "tasks-h", "kids", "prev", "today", "next", "weeklabel", "days", "tiles", "progress", "more", "empty"];

class El {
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
const walk = (e: El, f: (x: El) => void) => { f(e); e.children.forEach((c) => walk(c, f)); };
const find = (e: El, pred: (x: El) => boolean) => { const out: El[] = []; walk(e, (x) => { if (pred(x)) out.push(x); }); return out; };

const week = (over: object = {}) => ({
  kid: { id: "L", name: "Loui" }, kids: [{ id: "E", name: "Edial" }, { id: "L", name: "Loui" }],
  week: { monday: "2026-11-30", sunday: "2026-12-06", isoWeek: 49, label: "30 november t/m 6 december" },
  today: "2026-12-02", prev: "2026-11-23", next: "2026-12-07",
  days: ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"].map((date, i) => ({
    date, note: null, blocks: i === 0 ? [{ start: "08:30", end: "14:30", title: "<b>School</b>", tag: "School" }] : [],
  })),
  tasks: [{ id: "c1", title: "Rekenen", due: "2026-12-03", done: false, late: false }, { id: "c2", title: "Lezen", due: "2026-12-03", done: true, late: false }],
  more: 2, progress: { done: 1, total: 2 }, ...over,
});

interface Call { url: string; init?: any }
function boot(opts: { hash?: string; search?: string; stored?: string; respond: (c: Call) => { status: number; body?: unknown } | "offline" }) {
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
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const tile = (els: Record<string, El>, id: string) => find(els["tiles"]!, (x) => x.tag === "button" && x.attrs["data-id"] === id)[0]!;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("wall.js", () => {
  it("renders the week: header, seven columns, today labelled, blocks as text, free day, tasks, progress, +N meer", async () => {
    const w = boot({ stored: "L", respond: () => ({ status: 200, body: week() }) });
    await flush();
    expect(w.calls[0]!.url).toBe("/api/wall/week?kid=L");
    expect(w.calls[0]!.init.headers.Authorization).toBe("Bearer abcdefghijklmnopqrstuvwx");
    expect(w.els["weeklabel"]!.textContent).toBe("Week 49 · 30 november t/m 6 december");
    const days = find(w.els["days"]!, (x) => x.className.startsWith("day"));
    expect(days).toHaveLength(7);
    expect(days.filter((d) => d.className.includes("today"))).toHaveLength(1);
    expect(days[2]!.className).toContain("today");
    expect(days[2]!.textContent).toContain("Vandaag");
    expect(days[0]!.textContent).toContain("08:30-14:30");
    expect(days[0]!.textContent).toContain("<b>School</b>"); // literal text, not markup
    expect(days[0]!.textContent).not.toContain("Vrije dag");
    expect(days[1]!.textContent).toContain("Vrije dag, geen vaste blokken");
    expect(find(w.els["kids"]!, (x) => x.tag === "button").map((b) => [b.textContent, b.attrs["aria-pressed"]])).toEqual([["Edial", "false"], ["Loui", "true"], ["Allebei", "false"]]);
    expect(w.els["progress"]!.textContent).toBe("1 / 2 klaar");
    expect(w.els["more"]!.textContent).toBe("+2 meer");
    expect(tile(w.els, "c1").attrs["aria-checked"]).toBe("false");
    expect(tile(w.els, "c2").attrs["aria-checked"]).toBe("true");
    expect(w.store["wall.kid"]).toBe("L");
  });

  it("an empty week says so and hides +N", async () => {
    const w = boot({ respond: () => ({ status: 200, body: week({ tasks: [], more: 0, progress: { done: 0, total: 0 } }) }) });
    await flush();
    expect(w.els["empty"]!.hidden).toBe(false);
    expect(w.els["more"]!.hidden).toBe(true);
    expect(w.els["progress"]!.textContent).toBe("");
  });

  it("remembers the kid: sends the saved kid, and the switch saves and reloads", async () => {
    const w = boot({ stored: "E", respond: (c) => ({ status: 200, body: week(c.url.includes("kid=E") ? { kid: { id: "E", name: "Edial" } } : {}) }) });
    await flush();
    expect(w.calls[0]!.url).toBe("/api/wall/week?kid=E");
    find(w.els["kids"]!, (x) => x.textContent === "Loui")[0]!.click();
    await flush();
    expect(w.calls[1]!.url).toBe("/api/wall/week?kid=L");
    expect(w.store["wall.kid"]).toBe("L");
  });

  it("<, > and Vandaag move the week; the buttons stop at the bounds", async () => {
    const w = boot({ stored: "L", respond: () => ({ status: 200, body: week() }) });
    await flush();
    w.els["next"]!.click(); await flush();
    expect(w.calls[1]!.url).toContain("week=2026-12-07");
    w.els["prev"]!.click(); await flush();
    expect(w.calls[2]!.url).toContain("week=2026-11-23");
    w.els["today"]!.click(); await flush();
    expect(w.calls[3]!.url).toBe("/api/wall/week?kid=L");
    const edge = boot({ respond: () => ({ status: 200, body: week({ prev: null, next: null }) }) });
    await flush();
    expect(edge.els["prev"]!.disabled).toBe(true);
    expect(edge.els["next"]!.disabled).toBe(true);
  });

  it("a tap ticks at once, posts only {done}, then reloads; tapping again undoes", async () => {
    let done = false;
    const w = boot({ respond: (c) => (c.init?.method === "POST" ? (done = JSON.parse(c.init.body).done, { status: 200, body: { id: "c1", done, changed: true } }) : { status: 200, body: week({ tasks: [{ id: "c1", title: "Rekenen", due: "2026-12-03", done, late: false }], progress: { done: Number(done), total: 1 }, more: 0 }) }) });
    await flush();
    tile(w.els, "c1").click();
    expect(tile(w.els, "c1").attrs["aria-checked"]).toBe("true"); // before any answer
    expect(w.els["progress"]!.textContent).toBe("1 / 1 klaar");
    await flush();
    const post = w.calls.find((c) => c.init?.method === "POST")!;
    expect(post.url).toBe("/api/wall/cards/c1/done");
    expect(JSON.parse(post.init.body)).toEqual({ done: true });
    expect(post.init.headers["Content-Type"]).toBe("application/json");
    expect(w.els["hint"]!.hidden).toBe(true);
    expect(tile(w.els, "c1").attrs["aria-checked"]).toBe("true");
    tile(w.els, "c1").click(); await flush();
    expect(JSON.parse(w.calls.filter((c) => c.init?.method === "POST")[1]!.init.body)).toEqual({ done: false });
    expect(tile(w.els, "c1").attrs["aria-checked"]).toBe("false");
  });

  it("a failed or offline tick rolls the tile back and says so", async () => {
    for (const fail of [{ status: 500 }, "offline" as const]) {
      const w = boot({ respond: (c) => (c.init?.method === "POST" ? fail : { status: 200, body: week() }) });
      await flush();
      const t = tile(w.els, "c1");
      t.click();
      expect(t.attrs["aria-checked"]).toBe("true");
      await flush();
      expect(t.attrs["aria-checked"]).toBe("false");
      expect(t.disabled).toBe(false);
      expect(w.els["progress"]!.textContent).toBe("1 / 2 klaar");
      expect(w.els["hint"]!.hidden).toBe(false);
      expect(w.els["hint"]!.textContent).toBe("Opslaan lukte niet, probeer opnieuw");
    }
  });

  it("a revoked or missing token shows Deze link werkt niet meer and no data", async () => {
    const dead = boot({ respond: () => ({ status: 401, body: { error: "unauthorized" } }) });
    await flush();
    expect(dead.els["hint"]!.textContent).toContain("Deze link werkt niet meer");
    expect(dead.els["days"]!.children).toHaveLength(0);
    for (const id of ["tasks-h", "kids", "nav"]) expect(dead.els[id]!.hidden, id).toBe(true); // heading, kid switch and the < Vandaag > controls are gone
    const none = boot({ hash: "", respond: () => ({ status: 200, body: week() }) });
    await flush();
    expect(none.calls).toHaveLength(0);
    expect(none.els["hint"]!.textContent).toContain("Deze link werkt niet meer");
  });

  it("offline keeps the last data and says so", async () => {
    let up = true;
    const w = boot({ search: "?refresh=30000", respond: () => (up ? { status: 200, body: week() } : "offline") });
    await flush();
    up = false;
    vi.advanceTimersByTime(30_000); await flush();
    expect(w.els["hint"]!.textContent).toBe("Offline, laatste gegevens getoond");
    expect(w.els["days"]!.children).toHaveLength(7);
  });

  it("an out-of-range week falls back to this week", async () => {
    const w = boot({ stored: "L", respond: (c) => (c.url.includes("week=") ? { status: 400, body: { error: "week_out_of_range" } } : { status: 200, body: week() }) });
    await flush();
    w.els["next"]!.click(); await flush();
    expect(w.calls.at(-1)!.url).toBe("/api/wall/week?kid=L");
    expect(w.els["weeklabel"]!.textContent).toContain("Week 49");
  });

  it("refreshes every 5 minutes (override with ?refresh=)", async () => {
    const w = boot({ respond: () => ({ status: 200, body: week() }) });
    await flush();
    vi.advanceTimersByTime(5 * 60_000); await flush();
    expect(w.calls).toHaveLength(2);
    const fast = boot({ search: "?refresh=40000", respond: () => ({ status: 200, body: week() }) });
    await flush();
    vi.advanceTimersByTime(40_000); await flush();
    expect(fast.calls).toHaveLength(2);
  });

  it("returns to the current week and the saved kid after 5 minutes without touch, and a touch restarts the wait", async () => {
    const w = boot({ stored: "E", search: "?refresh=3600000", respond: (c) => ({ status: 200, body: week({ kid: { id: c.url.includes("kid=L") ? "L" : "E", name: "x" } }) }) });
    await flush();
    w.els["next"]!.click(); await flush();
    expect(w.calls.at(-1)!.url).toContain("week=2026-12-07");
    const n = w.calls.length;
    vi.advanceTimersByTime(4 * 60_000); w.touch();
    vi.advanceTimersByTime(4 * 60_000);
    expect(w.calls).toHaveLength(n); // touched in between: still on the other week
    vi.advanceTimersByTime(60_000 + 1000); await flush();
    expect(w.calls.at(-1)!.url).toBe("/api/wall/week?kid=E");
  });

  describe("Allebei (HC-40)", () => {
    const KIDS = [{ id: "E", name: "Edial" }, { id: "L", name: "Loui" }];
    const tasks = (p: string, n: number, more = 0) => ({ tasks: Array.from({ length: n }, (_, i) => ({ id: `${p}${i}`, title: `Taak ${p}${i}`, due: "2026-12-03", done: i === 0, late: false })), more });
    const both = (over: object[] = [{}, {}]) => ({ weeks: [week({ kid: KIDS[0], kids: KIDS, ...tasks("e", 2), ...over[0] }), week({ kid: KIDS[1], kids: KIDS, ...tasks("l", 3, 2), ...over[1] })] });
    const serve = (c: Call) => ({ status: 200, body: c.url.includes("kid=both") ? both() : week({ kid: { id: c.url.includes("kid=E") ? "E" : "L", name: "x" }, kids: KIDS }) });

    it("defaults to Allebei: reads kid=both, two kid rows of seven cells, Vrij, two panels with progress and +N meer", async () => {
      const w = boot({ respond: serve });
      await flush();
      expect(w.calls[0]!.url).toBe("/api/wall/week?kid=both");
      expect(w.els["both"]!.hidden).toBe(false);
      expect(w.els["days"]!.hidden).toBe(true);
      const rows = find(w.els["both"]!, (x) => x.className.startsWith("row kid-"));
      expect(rows.map((r) => r.className)).toEqual(["row kid-a", "row kid-b"]);
      expect(rows.map((r) => r.children[0]!.textContent)).toEqual(["Edial", "Loui"]);
      for (const r of rows) expect(find(r, (x) => x.className.startsWith("cell"))).toHaveLength(7);
      expect(rows[0]!.textContent).toContain("<b>School</b>");
      expect(rows[0]!.textContent).toContain("Vrij");
      const panels = find(w.els["both"]!, (x) => x.className.startsWith("panel kid-"));
      expect(panels.map((p) => p.children[0]!.textContent)).toEqual(["Edial1 / 2 klaar", "Loui1 / 3 klaar+2 meer"]);
      expect(find(w.els["kids"]!, (x) => x.tag === "button").map((b) => [b.textContent, b.attrs["aria-pressed"]])).toEqual([["Edial", "false"], ["Loui", "false"], ["Allebei", "true"]]);
    });

    it("the switch saves the choice (including Allebei) and a saved single kid is read singly", async () => {
      const w = boot({ stored: "E", respond: serve });
      await flush();
      expect(w.calls[0]!.url).toBe("/api/wall/week?kid=E");
      find(w.els["kids"]!, (x) => x.textContent === "Allebei")[0]!.click();
      await flush();
      expect(w.calls[1]!.url).toBe("/api/wall/week?kid=both");
      expect(w.store["wall.kid"]).toBe("both");
    });

    it("a saved kid that is gone falls back to Allebei", async () => {
      const w = boot({ stored: "gone", respond: serve });
      await flush();
      expect(w.calls.map((c) => c.url)).toEqual(["/api/wall/week?kid=gone", "/api/wall/week?kid=both"]);
      expect(w.store["wall.kid"]).toBe("both");
    });

    it("one kid: no Allebei in the switch, single view", async () => {
      const one = [{ id: "L", name: "Loui" }];
      const w = boot({ respond: () => ({ status: 200, body: { weeks: [week({ kids: one })] } }) });
      await flush();
      expect(w.els["both"]!.hidden).toBe(true);
      expect(find(w.els["kids"]!, (x) => x.tag === "button").map((b) => b.textContent)).toEqual(["Loui"]);
    });

    it("a tap in a panel ticks at once and updates only that panel's progress, then reloads Allebei", async () => {
      const w = boot({ respond: (c) => (c.init?.method === "POST" ? { status: 200, body: { id: "x", done: true, changed: true } } : serve(c)) });
      await flush();
      const t = find(w.els["both"]!, (x) => x.tag === "button" && x.attrs["data-id"] === "l1")[0]!;
      t.click();
      expect(t.attrs["aria-checked"]).toBe("true");
      const panels = find(w.els["both"]!, (x) => x.className.startsWith("panel kid-"));
      expect(panels[1]!.textContent).toContain("2 / 3 klaar");
      expect(panels[0]!.textContent).toContain("1 / 2 klaar");
      await flush();
      expect(w.calls.at(-1)!.url).toBe("/api/wall/week?kid=both");
    });

    it("idle return restores Allebei", async () => {
      const w = boot({ search: "?refresh=3600000", respond: serve });
      await flush();
      w.els["next"]!.click(); await flush();
      expect(w.calls.at(-1)!.url).toContain("kid=both&week=2026-12-07");
      vi.advanceTimersByTime(5 * 60_000 + 1000); await flush();
      expect(w.calls.at(-1)!.url).toBe("/api/wall/week?kid=both");
    });
  });
});
