import { beforeEach, describe, expect, it } from "vitest";
import { parseParents } from "./allowlist";
import { standinAuth } from "./provider";
import { sha256Hex } from "./sessions";
import { createTestApp } from "../../platform/testing";

type T = ReturnType<typeof createTestApp>;
const SESSION = "__Host-hc_session";
const OAUTH = "__Host-hc_oauth";
const cookieOf = (res: Response, name: string) => {
  const line = res.headers.getSetCookie().find((c) => c.startsWith(name + "="));
  return line ? line.split(";")[0]! : null;
};

async function signIn(t: T, email: string | null) {
  standinAuth.signedInAs = email;
  const login = await t.request("/auth/login");
  expect(login.status).toBe(302);
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  return t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, OAUTH)! } });
}

beforeEach(() => { standinAuth.signedInAs = null; });

describe("sign-in", () => {
  it("allowlisted parent gets a session and protected routes return 200", async () => {
    const t = createTestApp();
    const cb = await signIn(t, "Parent-A@example.test");
    expect(cb.status).toBe(302);
    const session = cookieOf(cb, SESSION)!;
    expect(session).toBeTruthy();
    const set = cb.headers.getSetCookie().find((c) => c.startsWith(SESSION + "="))!;
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/Secure/i);
    expect(set).toMatch(/SameSite=Lax/i);
    const me = await t.request("/api/app/me", { headers: { Cookie: session } });
    expect(me.status).toBe(200);
    expect(await me.json()).toEqual({ owner: "Dan" });
  });

  it("stores only the hash of the session id, with 30-day expiry", async () => {
    const t = createTestApp();
    const session = cookieOf(await signIn(t, "parent-b@example.test"), SESSION)!;
    const id = session.split("=")[1]!;
    const rows = (await t.db.prepare("SELECT * FROM sessions").all<{ id_hash: string; expires_at: string }>()).results;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id_hash).toBe(await sha256Hex(id));
    expect(rows[0]!.id_hash).not.toBe(id);
    expect(rows[0]!.expires_at).toBe("2026-10-21T10:00:00.000Z");
  });

  it("non-allowlisted address: no session, generic denied page, 401 on protected routes", async () => {
    const t = createTestApp();
    const cb = await signIn(t, "stranger@example.test");
    expect(cb.status).toBe(403);
    const body = await cb.text();
    expect(body).toContain("Geen toegang");
    expect(body).not.toContain("example.test");
    expect(cookieOf(cb, SESSION)).toBeNull();
    expect((await t.db.prepare("SELECT * FROM sessions").all()).results).toHaveLength(0);
    expect((await t.request("/api/app/me")).status).toBe(401);
  });

  it.each([undefined, "", "[]", "not json", '{"email":"x"}'])("fails closed with PARENTS=%j", async (parents) => {
    const t = createTestApp({ env: { PARENTS: parents } });
    expect((await signIn(t, "parent-a@example.test")).status).toBe(403);
    expect(parseParents(parents)).toEqual([]);
  });

  it("rejects a callback with a wrong state or no oauth cookie", async () => {
    const t = createTestApp();
    standinAuth.signedInAs = "parent-a@example.test";
    const login = await t.request("/auth/login");
    const oauth = cookieOf(login, OAUTH)!;
    expect((await t.request("/auth/callback?code=standin&state=wrong", { headers: { Cookie: oauth } })).status).toBe(403);
    expect((await t.request("/auth/callback?code=standin&state=x")).status).toBe(403);
  });

  it("sign-in is unavailable without a provider, and google is not wired without secrets", async () => {
    expect((await createTestApp({ env: { AUTH_PROVIDER: undefined } }).request("/auth/login")).status).toBe(503);
    expect((await createTestApp({ env: { AUTH_PROVIDER: "google" } }).request("/auth/login")).status).toBe(503);
  });
});

describe("session guard", () => {
  it("returns 401 without a session, with a bogus one, and after expiry", async () => {
    const t = createTestApp();
    expect((await t.request("/api/app/me")).status).toBe(401);
    expect((await t.request("/api/app/me", { headers: { Cookie: SESSION + "=bogus" } })).status).toBe(401);
    const session = cookieOf(await signIn(t, "parent-a@example.test"), SESSION)!;
    t.clock.set("2026-10-22T10:00:00Z");
    expect((await t.request("/api/app/me", { headers: { Cookie: session } })).status).toBe(401);
  });

  it("removing the address from config revokes the session", async () => {
    const t = createTestApp();
    const session = cookieOf(await signIn(t, "parent-a@example.test"), SESSION)!;
    t.env.PARENTS = JSON.stringify([{ email: "parent-b@example.test", owner: "Partner" }]);
    expect((await t.request("/api/app/me", { headers: { Cookie: session } })).status).toBe(401);
  });

  it("writes need same-origin and JSON", async () => {
    const t = createTestApp();
    const session = cookieOf(await signIn(t, "parent-a@example.test"), SESSION)!;
    const post = (h: Record<string, string>) => t.request("/api/app/me", { method: "POST", headers: { Cookie: session, ...h } });
    expect((await post({ "Content-Type": "application/json" })).status).toBe(403);
    expect((await post({ Origin: "https://evil.test", "Content-Type": "application/json" })).status).toBe(403);
    expect((await post({ Origin: "http://localhost", "Content-Type": "text/plain" })).status).toBe(415);
    expect((await post({ Origin: "http://localhost", "Content-Type": "application/json" })).status).toBe(404); // passed the guard
  });
});

describe("sign-out", () => {
  it("deletes the session", async () => {
    const t = createTestApp();
    const session = cookieOf(await signIn(t, "parent-a@example.test"), SESSION)!;
    const out = await t.request("/auth/logout", { method: "POST", headers: { Cookie: session, Origin: "http://localhost" } });
    expect(out.status).toBe(200);
    expect((await t.db.prepare("SELECT * FROM sessions").all()).results).toHaveLength(0);
    expect((await t.request("/api/app/me", { headers: { Cookie: session } })).status).toBe(401);
  });
  it("rejects cross-origin sign-out", async () => {
    expect((await createTestApp().request("/auth/logout", { method: "POST" })).status).toBe(403);
  });
});
