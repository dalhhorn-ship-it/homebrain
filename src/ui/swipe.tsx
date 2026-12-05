// A list row a parent can act on without opening it (HC-61, PRD mobile-cockpit-dws criteria 20-25, design D):
// swipe left reveals a 96 px "Verwijderen" (delete only on tap), swipe right reveals the task action ("Klaar" / "Terug naar open",
// committed at once past 55% of the width). Non-swipe fallback for everyone else: tap, long-press (500 ms) or Enter opens a detail sheet
// with the same actions as 44 px buttons; the Delete key removes the focused row. Rows that may not be deleted do not use this at all.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Sheet } from "./sheet";

export const ACTION_W = 96;
export const COMMIT_RATIO = 0.55;
export const LONG_PRESS_MS = 500;
const LOCK_PX = 8; // movement before the direction is decided
const MAX_ANGLE = 30; // degrees off horizontal: steeper is a scroll, not a swipe
const FLICK = 0.5; // px per ms
const RESIST = 0.3;

/** Only one row stays open: opening a row closes the one that was open. */
let closeOpen: { owner: object; close: () => void } | null = null;

export interface RowAction { label: string; run: () => void }
interface Touchy { clientX: number; clientY: number }
const touchOf = (e: { touches?: ArrayLike<Touchy>; changedTouches?: ArrayLike<Touchy> }, end = false): Touchy | undefined =>
  (end ? e.changedTouches?.[0] ?? e.touches?.[0] : e.touches?.[0] ?? e.changedTouches?.[0]);

export function SwipeRow(p: {
  class: string;
  title: string;
  onRemove: () => void;
  /** Task action on a right swipe and in the sheet; a Date has none. */
  right?: RowAction;
  /** Plain text lines for the detail sheet. */
  detail?: ComponentChildren;
  attrs?: Record<string, string>;
  children: ComponentChildren;
}) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [sheet, setSheet] = useState(false);
  const li = useRef<HTMLElement | null>(null);
  const me = useRef<object>({});
  const g = useRef({ x: 0, y: 0, t: 0, base: 0, lock: "" as "" | "h" | "v", raw: 0, width: 360, timer: null as ReturnType<typeof setTimeout> | null, suppress: false });

  const rest = () => { setX(0); setDragging(false); if (closeOpen?.owner === me.current) closeOpen = null; };
  const settleAt = (to: number) => {
    setDragging(false);
    if (to === 0) { rest(); return; }
    if (closeOpen && closeOpen.owner !== me.current) closeOpen.close();
    closeOpen = { owner: me.current, close: rest };
    setX(to);
  };
  const cancelPress = () => { if (g.current.timer) clearTimeout(g.current.timer); g.current.timer = null; };
  const openSheet = () => { rest(); setSheet(true); };

  // A tap or touch outside a revealed row closes it.
  useEffect(() => {
    if (x === 0) return undefined;
    const away = (e: Event) => { if (!(li.current?.contains?.(e.target as Node) ?? true)) rest(); };
    document.addEventListener("touchstart", away);
    document.addEventListener("pointerdown", away);
    return () => { document.removeEventListener("touchstart", away); document.removeEventListener("pointerdown", away); };
  }, [x === 0]);

  const start = (e: any) => {
    const t = touchOf(e);
    if (!t) return;
    const s = g.current;
    cancelPress();
    Object.assign(s, { x: t.clientX, y: t.clientY, t: Date.now(), base: x, lock: "", raw: x, suppress: false });
    const w = (e.currentTarget as HTMLElement | null)?.getBoundingClientRect?.().width;
    s.width = w || (typeof window !== "undefined" && window.innerWidth) || 360;
    s.timer = setTimeout(() => { s.timer = null; s.suppress = true; openSheet(); }, LONG_PRESS_MS);
  };
  const move = (e: any) => {
    const t = touchOf(e);
    const s = g.current;
    if (!t || s.lock === "v") return;
    const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.lock) {
      if (Math.hypot(dx, dy) < LOCK_PX) return;
      cancelPress(); // moving is not a long-press
      s.lock = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI > MAX_ANGLE ? "v" : "h"; // vertical scroll wins
      if (s.lock === "v") return;
      s.suppress = true;
      setDragging(true);
    }
    e.preventDefault?.();
    s.raw = s.base + dx;
    const r = s.raw;
    setX(r < -ACTION_W ? -ACTION_W + (r + ACTION_W) * RESIST : r > 0 ? (p.right ? Math.min(r, s.width) : 0) : r);
  };
  const end = (e: any) => {
    const s = g.current;
    cancelPress();
    if (s.suppress) setTimeout(() => { s.suppress = false; }, 400); // the click that may follow a gesture is not a tap
    if (s.lock !== "h") return;
    const t = touchOf(e, true);
    const pos = t ? s.base + (t.clientX - s.x) : s.raw;
    const dt = Date.now() - s.t;
    const v = dt >= 1 && t ? (t.clientX - s.x) / dt : 0;
    if (p.right && pos >= COMMIT_RATIO * s.width) { rest(); p.right.run(); }
    else if (pos <= -ACTION_W || (v < -FLICK && pos < -24)) settleAt(-ACTION_W);
    else if (p.right && (pos >= ACTION_W || (v > FLICK && pos > 24))) settleAt(ACTION_W);
    else settleAt(0);
  };

  const click = (e: any) => {
    if (g.current.suppress) { g.current.suppress = false; return; }
    if (x !== 0) { rest(); return; }
    if ((e.target as HTMLElement | null)?.closest?.("button, a, input, select, textarea, label")) return; // the row's own controls keep working
    setSheet(true);
  };
  const key = (e: any) => {
    if (e.target !== e.currentTarget) return; // a key on an inner button is that button's
    if (e.key === "Enter") { e.preventDefault?.(); setSheet(true); }
    else if (e.key === "Delete") { e.preventDefault?.(); p.onRemove(); }
  };
  const stop = (e: Event) => e.stopPropagation();
  const act = (fn: () => void) => (e: Event) => { e.stopPropagation(); rest(); fn(); };

  return (
    <li
      ref={li as never} class={`${p.class} swipe-row`} {...p.attrs} tabIndex={0} aria-label={`${p.title}, acties beschikbaar`} data-dragging={dragging ? "true" : undefined}
      data-swipe={x < 0 ? "left" : x > 0 ? "right" : undefined} style={x ? { transform: `translateX(${x}px)` } : undefined}
      onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end} onClick={click} onKeyDown={key}
    >
      {p.children}
      {x < 0 ? <button type="button" class="swipe-act del" onClick={act(p.onRemove)}>Verwijderen</button> : null}
      {x > 0 && p.right ? <button type="button" class="swipe-act ok" style={{ width: `${Math.max(ACTION_W, x)}px` }} onClick={act(p.right.run)}>{p.right.label}</button> : null}
      {sheet ? (
        <div class="sheet-wrap" onClick={stop} onKeyDown={stop}>
          <Sheet label={p.title} onClose={() => setSheet(false)}>
            {(close) => (
              <>
                <h2 class="sheet-title">{p.title}</h2>
                {p.detail}
                <div class="sheet-actions">
                  {p.right ? <button type="button" class="btn sheet-act" onClick={() => { close(); p.right!.run(); }}>{p.right.label}</button> : null}
                  <button type="button" class="btn sheet-act danger" onClick={() => { close(); p.onRemove(); }}>Verwijderen</button>
                  <button type="button" class="btn sheet-act" onClick={close}>Sluiten</button>
                </div>
              </>
            )}
          </Sheet>
        </div>
      ) : null}
    </li>
  );
}
