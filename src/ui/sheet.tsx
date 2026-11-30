// Modal sheet (HC-32): role=dialog + aria-modal, Tab stays inside, Escape and a tap on the backdrop close it, and focus
// goes back to the control that opened it. Used by "+ Plan" and the Controleren edit form.
import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { useBackLayer } from "./history";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const canFocus = (x: unknown): x is HTMLElement => typeof (x as { focus?: unknown } | null)?.focus === "function";

/** The control that is about to open a sheet: the event's element (iOS does not focus tapped buttons) or else the focused element. */
export function openerOf(e?: Event | null): HTMLElement | null {
  const active = typeof document === "undefined" ? null : document.activeElement;
  return [e?.currentTarget, active].find(canFocus) ?? null;
}

export function Sheet({ label, onClose, opener, children }: { label: string; onClose: () => void; opener?: HTMLElement | null; children: (close: () => void) => ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLElement | null | undefined>(undefined);
  if (from.current === undefined) from.current = opener ?? openerOf();
  const close = () => {
    onClose();
    const o = from.current;
    if (o && o.isConnected !== false) { o.focus?.(); return; }
    // The opener is gone (e.g. its row was removed by the save): focus the first control of the current tab instead.
    if (typeof document !== "undefined" && typeof document.querySelector === "function") document.querySelector<HTMLElement>(`.tab ${FOCUSABLE.split(",").join(", .tab ")}, main button`)?.focus?.();
  };
  useEffect(() => { box.current?.focus?.(); }, []);
  useBackLayer(true, close); // browser Back closes the sheet before the app is left
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== "Tab") return;
    const items = Array.from((e.currentTarget as HTMLElement | null)?.querySelectorAll?.<HTMLElement>(FOCUSABLE) ?? []);
    if (!items.length) return;
    const first = items[0]!, last = items[items.length - 1]!;
    const active = typeof document === "undefined" ? null : document.activeElement;
    if (e.shiftKey && (active === first || active === box.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div class="sheet-back" onClick={close}>
      <div ref={box} class="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
        {children(close)}
      </div>
    </div>
  );
}
