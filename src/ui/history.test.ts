// HC-33 slice 7: Back closes layers (sheet, drawer, Meer section) before the app is left, without breaking deep links or Forward.
import { afterEach, describe, expect, it, vi } from "vitest";

const effects: (() => void | (() => void))[] = [];
vi.mock("preact/hooks", () => ({ useRef: (v: unknown) => ({ current: v }), useEffect: (f: () => void | (() => void)) => void effects.push(f) }));
import { clearHash, collapseDead, depthOf, popTo, pushLayer, releaseLayer, useBackLayer } from "./history";

function fakeBrowser() {
  const listeners = new Set<(e: any) => void>();
  const entries: { state: unknown; url: string }[] = [{ state: null, url: "/#meer" }];
  let at = 0; let left = false;
  const fire = () => [...listeners].forEach((f) => f({ state: entries[at]!.state }));
  const hist = {
    get state() { return entries[at]!.state; },
    pushState: (state: unknown, _t: string, url?: string) => { entries.length = at + 1; entries.push({ state, url: url ?? entries[at]!.url }); at++; },
    // like a browser: the traversal happens on a later task, relative to the entry we are on by then
    go: (n: number) => { setTimeout(() => { if (at + n < 0) { left = true; return; } if (at + n > entries.length - 1) return; at += n; fire(); }, 0); },
    replaceState: (state: unknown, _t: string, url?: string) => { entries[at] = { state, url: url ?? entries[at]!.url }; },
    back: () => hist.go(-1),
  };
  vi.stubGlobal("history", hist);
  vi.stubGlobal("window", { addEventListener: (_t: string, f: (e: any) => void) => listeners.add(f), removeEventListener: (_t: string, f: (e: any) => void) => listeners.delete(f) });
  return { hist, entries: () => entries, at: () => at, left: () => left, listeners };
}
const tick = async () => { for (let i = 0; i < 3; i++) await new Promise<void>((r) => setTimeout(r, 0)); };
afterEach(() => { vi.unstubAllGlobals(); effects.length = 0; });

/** One mounted layer: runs the hook's effect; returns its cleanup (the unmount). */
function layer(onBack: () => void) {
  effects.length = 0;
  useBackLayer(true, onBack);
  return effects.pop()!() as () => void;
}

describe("history layers", () => {
  it("opening pushes one entry with the same URL (a /#meer deep link survives); Back closes the layer and stays in the app", async () => {
    const b = fakeBrowser(); const close = vi.fn();
    layer(close);
    expect(b.entries()).toHaveLength(2);
    expect(b.entries()[1]!.url).toBe("/#meer");
    expect(depthOf(b.hist.state)).toBe(1);
    b.hist.back(); await tick();
    expect(close).toHaveBeenCalledTimes(1);
    expect(b.left()).toBe(false);
    b.hist.back(); await tick(); // nothing open now: the next Back leaves the page
    expect(b.left()).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("closing in the UI steps the entry back and does not call onBack", async () => {
    const b = fakeBrowser(); const close = vi.fn();
    const unmount = layer(close);
    unmount(); await tick();
    expect(b.at()).toBe(0);
    expect(close).not.toHaveBeenCalled();
    expect(b.listeners.size).toBe(0);
  });

  it("two layers: Back closes the top one first, then the one below", async () => {
    const b = fakeBrowser(); const a = vi.fn(); const s = vi.fn();
    layer(a); layer(s);
    b.hist.back(); await tick();
    expect(s).toHaveBeenCalledTimes(1); expect(a).not.toHaveBeenCalled();
    b.hist.back(); await tick();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b.left()).toBe(false);
  });

  it("a layer closed out of order leaves a dead entry that is stepped over once the layer above is gone", async () => {
    const b = fakeBrowser(); const a = vi.fn(); const s = vi.fn();
    const closeA = layer(a); const closeS = layer(s);
    closeA(); await tick(); // below the sheet: its entry cannot be removed yet
    expect(b.at()).toBe(2);
    closeS(); await tick();
    expect(b.at()).toBe(0); // both entries are gone
  });

  it("Forward to the entry of a closed layer does not close or reopen anything; a later layer still works", async () => {
    const b = fakeBrowser(); const a = vi.fn();
    layer(a);
    b.hist.back(); await tick(); expect(a).toHaveBeenCalledTimes(1);
    b.hist.go(1); await tick();
    expect(a).toHaveBeenCalledTimes(1);
    const next = vi.fn(); layer(next);
    b.hist.back(); await tick();
    expect(next).toHaveBeenCalledTimes(1);
    expect(b.left()).toBe(false);
  });

  it("works without a history object and keeps the dead-entry bookkeeping consistent", () => {
    vi.stubGlobal("history", undefined);
    expect(pushLayer()).toBe(0);
    expect(() => releaseLayer(0)).not.toThrow();
    const s = { entries: 3, dead: new Set([3, 2]), owner: null, flush: false };
    expect(collapseDead(s)).toBe(2);
    expect(s.entries).toBe(1);
    expect(popTo(0)).toBe(0);
  });

  // The finding: one render commit unmounts layer A (search) and mounts layer B (task drawer).
  it("release then push in the same tick: the new layer takes over the entry; it stays open and Back costs exactly one step", async () => {
    const b = fakeBrowser(); const a = vi.fn(); const d = vi.fn();
    const closeA = layer(a);
    closeA(); const closeD = layer(d); // same tick
    await tick();
    expect(d).not.toHaveBeenCalled(); expect(a).not.toHaveBeenCalled();
    expect(b.at()).toBe(1); expect(b.entries()).toHaveLength(2);
    b.hist.back(); await tick();
    expect(d).toHaveBeenCalledTimes(1);
    expect(b.at()).toBe(0); expect(b.left()).toBe(false);
    b.hist.back(); await tick();
    expect(b.left()).toBe(true);
    void closeD;
  });

  it("Escape-close (UI release) then Back does not leave the app; Forward is harmless", async () => {
    const b = fakeBrowser(); const a = vi.fn();
    const close = layer(a);
    close(); await tick();
    expect(b.at()).toBe(0);
    b.hist.go(1); await tick(); // Forward onto the closed layer's entry
    expect(a).not.toHaveBeenCalled();
    expect(b.listeners.size).toBe(0);
    b.hist.back(); await tick();
    expect(b.left()).toBe(false); // back on the app's own entry, not out of the app
  });

  it("with the real /#meer entry: a layer opens and closes and clearHash keeps the layer state", async () => {
    const b = fakeBrowser();
    vi.stubGlobal("location", { hash: "#meer", pathname: "/", search: "" });
    const close = layer(vi.fn());
    clearHash();
    expect(depthOf(b.hist.state)).toBe(1);
    close(); await tick();
    expect(b.at()).toBe(0);
    expect(b.entries()[0]!.url).toBe("/#meer");
  });
});

describe("clearHash (HC-33 review point 5)", () => {
  it("removes the handled fragment with replaceState and keeps the history state", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("history", { state: { hbLayer: 2 }, replaceState });
    vi.stubGlobal("location", { hash: "#meer", pathname: "/", search: "?x=1" });
    clearHash();
    expect(replaceState).toHaveBeenCalledWith({ hbLayer: 2 }, "", "/?x=1");
  });
  it("does nothing without a fragment", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("history", { state: null, replaceState });
    vi.stubGlobal("location", { hash: "", pathname: "/", search: "" });
    clearHash();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
