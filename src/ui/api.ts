// Client for the views API plus the polling hook (every <= 5 s while the page is visible).
// Failures are told apart (HC-33 slice 7): a real "not signed in" answer is Unauthorized; no network is Offline; anything else
// (5xx, a body that is not JSON) is Unavailable. Only Unauthorized may lead to the login screen.
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

export const POLL_MS = 5000;
export class Unauthorized extends Error {}
/** Signed in, but not allowed (HTTP 403): retrying or the login screen would not help. */
export class Forbidden extends Error {}
export class Offline extends Error {}
export class Unavailable extends Error {}
/** Non-2xx answer; `detail` is the server's `message` when it sent one (e.g. "date: Ongeldige datum"). */
export class ApiError extends Unavailable {
  constructor(readonly status: number, readonly detail: string | null) { super(`HTTP ${status}`); }
}

export const OFFLINE_NOTE = "Geen verbinding. Ik probeer het opnieuw.";

/**
 * Decide what a response (or the lack of one) means. Not signed in = HTTP 401, or a redirect to the sign-in of Cloudflare Access
 * (fetch with redirect "manual" answers type "opaqueredirect", status 0), or an HTML page where JSON was expected (an Access or
 * portal login page). A rejected fetch (network down, DNS, timeout) = Offline. Everything else that is not ok = Unavailable.
 */
export function classify(res: { ok: boolean; status: number; type?: string; headers?: { get?(n: string): string | null } } | null): "ok" | "unauthorized" | "forbidden" | "offline" | "unavailable" {
  if (!res) return "offline";
  if (res.status === 401 || res.type === "opaqueredirect") return "unauthorized";
  if (res.status === 403) return "forbidden";
  const kind = res.headers?.get?.("content-type") ?? "";
  if (res.ok && /text\/html/i.test(kind)) return "unauthorized";
  return res.ok ? "ok" : "unavailable";
}

export async function api<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
  let res: Response | null = null;
  try {
    res = await fetch(`/api/app${path}`, {
      method: init?.method ?? "GET",
      credentials: "same-origin",
      redirect: "manual", // an expired Access session redirects to another origin: that must read as "signed out", not as a network error
      headers: init ? { "Content-Type": "application/json" } : undefined,
      body: init ? JSON.stringify(init.body) : undefined,
    });
  } catch { res = null; }
  const verdict = classify(res);
  if (verdict === "unauthorized") throw new Unauthorized();
  if (verdict === "forbidden") throw new Forbidden();
  if (verdict === "offline") throw new Offline();
  if (verdict === "unavailable") {
    let detail: string | null = null;
    try { const b = (await res!.json()) as { message?: unknown }; if (typeof b?.message === "string") detail = b.message; } catch { /* no JSON body */ }
    throw new ApiError(res!.status, detail);
  }
  try { return (await res!.json()) as T; } catch { throw new Unavailable("not JSON"); }
}

/** In-session memory of what each view last showed (module state: gone on reload or sign-out, never written to the device). */
const memory = new Map<string, unknown>();
export const forgetSession = (): void => memory.clear();

/** Numbers answers in the order their requests were made; an answer older than one already applied is stale and must be ignored. */
export function sequencer() {
  let issued = 0; let applied = 0;
  return { issue: (): number => ++issued, accept: (n: number): boolean => { if (n < applied) return false; applied = n; return true; }, stale: (n: number): boolean => n < applied };
}

/** Per key (a card): which call is the newest, so only that call may settle its optimistic state. */
export function newestPerKey() {
  const n: Record<string, number> = {};
  return { take: (k: string): number => (n[k] = (n[k] ?? 0) + 1), isNewest: (k: string, i: number): boolean => n[k] === i };
}

export interface Poll<T> { data: T | null; error: string | null; reload: () => Promise<void> }

/** Loads `path` now and again every `ms` while the document is visible; reloads when the tab becomes visible. Earlier data of this session shows at once. */
export function usePoll<T>(path: string | null, onUnauthorized?: () => void, ms = POLL_MS): Poll<T> {
  const remembered = (p: string | null) => (p === null ? null : ((memory.get(p) as T | undefined) ?? null));
  const [data, setData] = useState<T | null>(() => remembered(path));
  const [error, setError] = useState<string | null>(null);
  const unauth = useRef(onUnauthorized);
  unauth.current = onUnauthorized;
  const live = useRef(path);
  live.current = path;
  const seq = useRef<{ path: string | null; s: ReturnType<typeof sequencer> }>({ path, s: sequencer() });
  if (seq.current.path !== path) seq.current = { path, s: sequencer() };

  const reload = useCallback(async () => {
    if (path === null) return;
    const mine = seq.current.s.issue(); const sq = seq.current.s;
    try {
      const d = await api<T>(path);
      if (!sq.accept(mine)) return; // an older answer that arrived after a newer one: it would show stale data again
      memory.set(path, d);
      if (live.current !== path) return; // the view moved on while this answer was on its way
      setData(d);
      setError(null);
    } catch (e) {
      if (e instanceof Unauthorized) unauth.current?.();
      else if (sq.stale(mine)) return; // a newer answer is already shown: this older failure must not put an error note over it
      else if (live.current === path) setError(e instanceof Offline ? OFFLINE_NOTE : "De server antwoordt niet goed. Ik probeer het opnieuw.");
    }
  }, [path]);

  useEffect(() => {
    setData(remembered(path));
    setError(null);
    void reload();
    const tick = () => { if (document.visibilityState === "visible") void reload(); };
    const t = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [reload, ms]);

  return { data, error, reload };
}
