// Client for the views API plus the polling hook (every <= 5 s while the page is visible).
// Failures are told apart (HC-33 slice 7): a real "not signed in" answer is Unauthorized; no network is Offline; anything else
// (5xx, a body that is not JSON) is Unavailable. Only Unauthorized may lead to the login screen.
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

export const POLL_MS = 5000;
export class Unauthorized extends Error {}
export class Offline extends Error {}
export class Unavailable extends Error {}

export const OFFLINE_NOTE = "Geen verbinding. Ik probeer het opnieuw.";

/**
 * Decide what a response (or the lack of one) means. Not signed in = HTTP 401, or a redirect to the sign-in of Cloudflare Access
 * (fetch with redirect "manual" answers type "opaqueredirect", status 0), or an HTML page where JSON was expected (an Access or
 * portal login page). A rejected fetch (network down, DNS, timeout) = Offline. Everything else that is not ok = Unavailable.
 */
export function classify(res: { ok: boolean; status: number; type?: string; headers?: { get?(n: string): string | null } } | null): "ok" | "unauthorized" | "offline" | "unavailable" {
  if (!res) return "offline";
  if (res.status === 401 || res.type === "opaqueredirect") return "unauthorized";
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
  if (verdict === "offline") throw new Offline();
  if (verdict === "unavailable") throw new Unavailable(`HTTP ${res!.status}`);
  try { return (await res!.json()) as T; } catch { throw new Unavailable("not JSON"); }
}

/** In-session memory of what each view last showed (module state: gone on reload or sign-out, never written to the device). */
const memory = new Map<string, unknown>();
export const forgetSession = (): void => memory.clear();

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

  const reload = useCallback(async () => {
    if (path === null) return;
    try {
      const d = await api<T>(path);
      memory.set(path, d);
      if (live.current !== path) return; // the view moved on while this answer was on its way
      setData(d);
      setError(null);
    } catch (e) {
      if (e instanceof Unauthorized) unauth.current?.();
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
