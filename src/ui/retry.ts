// Start-screen retry while the session check has no usable answer (HC-33 review): backs off (5, 10, 30, 60 s), waits while the tab is
// hidden, never runs two checks at once, and starts over (5 s steps, immediate check) on `online` or a manual retry.
export const RETRY_STEPS_MS = [5000, 10000, 30000, 60000];

export interface Retry { reset(): void; stop(): void }

export function createRetry(run: () => Promise<unknown>, isHidden: () => boolean, steps: number[] = RETRY_STEPS_MS): Retry {
  let step = 0; let busy = false; let stopped = false; let reset = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => { timer = setTimeout(fire, steps[Math.min(step, steps.length - 1)]); };
  const attempt = (backOff: boolean) => {
    if (busy || stopped) return;
    busy = true;
    void run().catch(() => undefined).then(() => {
      busy = false; if (stopped) return;
      if (reset) { reset = false; attempt(false); return; } // a reset came in while this check ran: check again right after it, back-off over
      if (backOff) step++;
      schedule();
    });
  };
  function fire() { if (stopped) return; if (isHidden()) { schedule(); return; } attempt(true); }
  schedule();
  return {
    reset() { step = 0; if (timer) clearTimeout(timer); if (busy) { reset = true; return; } attempt(false); }, // a running check is followed by a new one when it ends
    stop() { stopped = true; if (timer) clearTimeout(timer); },
  };
}
