// Short confirmation with an optional "Ongedaan maken" (HC-32). One message at a time; it stays at least 5 seconds.
import { useRef, useState } from "preact/hooks";

/** `ms` = how long the message stays (default TOAST_MS). */
export type Notify = (text: string, undo?: () => void, ms?: number) => void;
export const TOAST_MS = 8000;
interface ToastState { id: number; text: string; undo?: () => void }

/** State for the shell: `notify` shows a message (replacing the previous one), `dismiss` hides it. */
export function useToast(ms = TOAST_MS) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismiss = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; setToast(null); };
  const notify: Notify = (text, undo, stay) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: ++seq.current, text, undo });
    timer.current = setTimeout(dismiss, stay ?? ms);
  };
  return { toast, notify, dismiss };
}

/** Always-present live region (announced by screen readers); the message sits above the tab bar. */
export function ToastHost({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
  return (
    <div class="toast-host" role="status" aria-live="polite">
      {toast ? (
        <div class="toast" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo ? <button type="button" class="btn" onClick={() => { const u = toast.undo; onDismiss(); u?.(); }}>Ongedaan maken</button> : null}
        </div>
      ) : null}
    </div>
  );
}
