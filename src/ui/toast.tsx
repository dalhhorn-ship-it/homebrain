// Short confirmation with an optional "Ongedaan maken" (HC-32). One message at a time; it stays at least 5 seconds.
import { useRef, useState } from "preact/hooks";

/**
 * `ms` = how long the message stays (default TOAST_MS). `commit` = work that waits for the undo window: it runs at once when
 * another message replaces this one (so no undoable action stays pending without a visible undo). The result dismisses this
 * message again (a no-op once it was replaced); a screen calls it when it leaves and withdraws the offer.
 */
export type Notify = (text: string, undo?: () => void, ms?: number, commit?: () => void) => () => void;
export const TOAST_MS = 8000;
interface ToastState { id: number; text: string; undo?: () => void }

/** State for the shell: `notify` shows a message (replacing the previous one), `dismiss` hides it. */
export function useToast(ms = TOAST_MS) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commit = useRef<(() => void) | null>(null);
  const stay = useRef(ms);
  const dismiss = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; commit.current = null; setToast(null); };
  const notify: Notify = (text, undo, wait, onCommit) => {
    if (timer.current) clearTimeout(timer.current);
    const pending = commit.current; // replaced before its window ended: do it now
    commit.current = onCommit ?? null;
    pending?.();
    const id = ++seq.current;
    setToast({ id, text, undo });
    stay.current = wait ?? ms;
    timer.current = setTimeout(dismiss, stay.current);
    return () => { if (seq.current === id) dismiss(); };
  };
  /** HC-61: the message stays while a control in it has focus (a keyboard or screen-reader user needs time); the clock restarts on blur. */
  const hold = (on: boolean) => {
    if (!toast) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = on ? null : setTimeout(dismiss, stay.current);
  };
  return { toast, notify, dismiss, hold };
}

/** Always-present live region (announced by screen readers); the message sits above the tab bar. */
export function ToastHost({ toast, onDismiss, onHold }: { toast: ToastState | null; onDismiss: () => void; onHold?: (on: boolean) => void }) {
  return (
    <div class="toast-host" role="status" aria-live="polite">
      {toast ? (
        <div class="toast" key={toast.id} onFocusIn={() => onHold?.(true)} onFocusOut={() => onHold?.(false)}>
          <span>{toast.text}</span>
          {toast.undo ? <button type="button" class="btn" onClick={() => { const u = toast.undo; onDismiss(); u?.(); }}>Ongedaan maken</button> : null}
        </div>
      ) : null}
    </div>
  );
}
