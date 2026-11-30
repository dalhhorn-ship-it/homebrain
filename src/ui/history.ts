// Browser Back closes what is open before the app is left (HC-33 criterion 51).
// Every open sheet, drawer, search dialog or Meer section is a "layer": opening it pushes one history entry (same URL, so deep links
// such as /#meer and the Forward button keep working); Back (popstate to a lower depth) closes the layers above that depth; closing
// by the UI steps the entry back again. A layer that is closed out of order leaves its entry "dead" until the layers above it are gone.
import { useEffect, useRef } from "preact/hooks";

interface Stack { entries: number; dead: Set<number>; owner: unknown; flush: boolean }
const stack: Stack = { entries: 0, dead: new Set(), owner: null, flush: false };

/** The depth stored in a history entry's state (0 = an entry that is not ours). */
export const depthOf = (state: unknown): number => {
  const d = (state as { hbLayer?: unknown } | null)?.hbLayer;
  return typeof d === "number" ? d : 0;
};

const hist = (): History | null => (typeof history === "undefined" ? null : history);

/** Pops dead entries that have become the top; returns how many steps back that takes. */
export function collapseDead(s: Stack = stack): number {
  let back = 0;
  while (s.entries > 0 && s.dead.has(s.entries)) { s.dead.delete(s.entries); s.entries--; back++; }
  return back;
}

const stepBack = (h: History, n: number): void => { try { h.go(-n); } catch { /* no history to step in */ } };

/** Drops the URL fragment once it has been handled (a reload must not reopen on it again); the entry's history state is kept. */
export function clearHash(): void {
  const h = hist();
  if (!h || typeof location === "undefined" || !location.hash) return;
  try { h.replaceState(h.state, "", location.pathname + location.search); } catch { /* keep the fragment */ }
}

/** Push the entry for a new layer; returns its depth, or 0 when there is no history to use. */
export function pushLayer(): number {
  const h = hist(); if (!h) return 0;
  if (stack.owner !== h) { stack.owner = h; stack.entries = 0; stack.dead.clear(); stack.flush = false; } // a replaced history object (tests): start clean
  // A layer was released in this same tick (one render commit closes one layer and opens another): its entry is still the one we are on
  // and its step back has not been issued yet. History traversal is asynchronous, so reuse that entry instead of pushing a second one.
  if (stack.flush && stack.dead.has(stack.entries) && depthOf(h.state) === stack.entries) {
    const depth = stack.entries;
    try { h.replaceState({ hbLayer: depth }, ""); stack.dead.delete(depth); return depth; } catch { /* fall through to a normal push */ }
  }
  // The entry we are on may belong to a layer that is gone (Forward onto it, or a reload): treat it as a dead entry below the new layer.
  const here = depthOf(h.state);
  for (let d = stack.entries + 1; d <= here; d++) stack.dead.add(d);
  stack.entries = Math.max(stack.entries, here);
  const depth = ++stack.entries;
  try { h.pushState({ hbLayer: depth }, ""); } catch { stack.entries--; return 0; }
  return depth;
}

/** The UI closed layer `depth` itself: step its entry back (once the layers above it are gone, and not before this tick has ended, so a layer opened in the same tick can take the entry over). */
export function releaseLayer(depth: number): void {
  const h = hist(); if (!h || !depth || stack.owner !== h) return;
  stack.dead.add(depth);
  if (stack.flush) return;
  stack.flush = true;
  queueMicrotask(() => {
    stack.flush = false;
    if (stack.owner !== h) return;
    const back = collapseDead();
    if (back) stepBack(h, back);
  });
}

/** Back went to an entry of depth `target`: forget the layers above it; returns how many extra steps back are due for dead entries. */
export function popTo(target: number): number {
  if (stack.entries > target) stack.entries = target;
  for (const d of [...stack.dead]) if (d > stack.entries) stack.dead.delete(d);
  return collapseDead();
}

/** While `active`, Back calls `onBack` (which must close the layer) instead of leaving the app. */
export function useBackLayer(active: boolean, onBack: () => void): void {
  const cb = useRef(onBack);
  cb.current = onBack;
  useEffect(() => {
    if (!active) return undefined;
    const depth = pushLayer();
    if (!depth) return undefined;
    let popped = false;
    const onPop = (e: { state?: unknown }) => {
      if (popped || depth <= depthOf(e.state)) return;
      popped = true;
      const extra = popTo(depthOf(e.state));
      cb.current();
      if (extra) { const h = hist(); if (h) stepBack(h, extra); }
    };
    window.addEventListener("popstate", onPop as EventListener);
    return () => {
      window.removeEventListener("popstate", onPop as EventListener);
      if (!popped) releaseLayer(depth);
    };
  }, [active]);
}
