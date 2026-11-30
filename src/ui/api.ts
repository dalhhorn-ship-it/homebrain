// Client for the views API plus the polling hook (every <= 5 s while the page is visible).
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

export const POLL_MS = 5000;
export class Unauthorized extends Error {}
/** Non-2xx answer; `detail` is the server's `message` when it sent one (e.g. "date: Ongeldige datum"). */
export class ApiError extends Error {
  constructor(readonly status: number, readonly detail: string | null) { super(`HTTP ${status}`); }
}

export async function api<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
  const res = await fetch(`/api/app${path}`, {
    method: init?.method ?? "GET",
    credentials: "same-origin",
    headers: init ? { "Content-Type": "application/json" } : undefined,
    body: init ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 401) throw new Unauthorized();
  if (!res.ok) {
    let detail: string | null = null;
    try { const b = (await res.json()) as { message?: unknown }; if (typeof b?.message === "string") detail = b.message; } catch { /* no JSON body */ }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export interface Poll<T> { data: T | null; error: string | null; reload: () => Promise<void> }

/** Loads `path` now and again every `ms` while the document is visible; reloads when the tab becomes visible. */
export function usePoll<T>(path: string | null, onUnauthorized?: () => void, ms = POLL_MS): Poll<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const unauth = useRef(onUnauthorized);
  unauth.current = onUnauthorized;

  const reload = useCallback(async () => {
    if (path === null) return;
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      if (e instanceof Unauthorized) unauth.current?.();
      else setError("Verbinding mislukt. Ik probeer het opnieuw.");
    }
  }, [path]);

  useEffect(() => {
    setData(null);
    void reload();
    const tick = () => { if (document.visibilityState === "visible") void reload(); };
    const t = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [reload, ms]);

  return { data, error, reload };
}
