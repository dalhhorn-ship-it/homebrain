// Shared helpers for hc-phase1-foundation acceptance tests. Public surface only: createTestApp(), HTTP, src/core store API.
import { createTestApp } from "../../../src/platform/testing";

export { createTestApp };

export const PARENT_A = "parent-a@example.test";
export const PARENT_B = "parent-b@example.test";
export const OUTSIDER = "stranger@example.test";

/** Registered features plus a probe route inside the parent zone (so "protected route returns 200" is checkable). */
export async function probeApp(opts: Parameters<typeof createTestApp>[0] = {}) {
  const { Hono } = await import("hono");
  const { features } = await import("../../../src/generated/features.server");
  const routes = new Hono();
  routes.get("/probe", (c) => c.json({ ok: true }));
  return createTestApp({ ...opts, features: { ...features, zzprobe: { routes: { app: routes as any } } } });
}

/** Completes sign-in through the stand-in provider and returns the cookie header for follow-up requests ("" if none). */
export async function signIn(t: ReturnType<typeof createTestApp>, email: string): Promise<string> {
  t.standins.auth.signedInAs = email;
  const jar = new Map<string, string>();
  const take = (res: Response) => {
    for (const sc of (res.headers as any).getSetCookie?.() ?? []) {
      const [pair] = sc.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i);
      const val = pair.slice(i + 1);
      if (val === "" || /max-age=0/i.test(sc)) jar.delete(name); else jar.set(name, val);
    }
  };
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  let path = "/auth/login";
  for (let i = 0; i < 6; i++) {
    const res = await t.request(path, { headers: { cookie: cookie() }, redirect: "manual" });
    take(res);
    const loc = res.headers.get("location");
    if (!loc || res.status < 300 || res.status >= 400) break;
    path = loc.startsWith("http") ? new URL(loc).pathname + new URL(loc).search : loc;
  }
  return cookie();
}
