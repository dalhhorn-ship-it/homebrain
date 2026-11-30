import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { applySecurityHeaders, createApp, PRINT_PAGE_HEADER, safeEqual, VERSION } from "./app";
import type { AppEnv, Feature } from "./feature";
import { TEST_AUTOMATION_TOKEN, createTestApp } from "./testing";

describe("health", () => {
  it("returns status and version with security headers", async () => {
    const t = createTestApp();
    const res = await t.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", version: VERSION });
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
  });
  it("unknown routes are JSON 404", async () => {
    const res = await createTestApp().request("/nope");
    expect(res.status).toBe(404);
  });
});

describe("zone guards", () => {
  const ok = () => { const r = new Hono<AppEnv>(); r.get("/ping", (c) => c.json({ ok: true })); return r; };
  const feat: Feature = { routes: { app: ok(), automation: ok(), wall: ok(), public: ok() } };
  const t = (env = {}) => createTestApp({ features: { x: feat }, env });

  it("app and wall zones deny by default", async () => {
    expect((await t().request("/api/app/ping")).status).toBe(401);
    expect((await t().request("/api/wall/ping")).status).toBe(401);
  });
  it("app zone uses the guard a feature supplies", async () => {
    const guarded: Feature = { ...feat, guards: { app: async (c, next) => (c.req.header("x-s") ? next() : c.json({ error: "no" }, 401)) } };
    const a = createTestApp({ features: { x: guarded } });
    expect((await a.request("/api/app/ping")).status).toBe(401);
    expect((await a.request("/api/app/ping", { headers: { "x-s": "1" } })).status).toBe(200);
  });
  it("automation needs the bearer token and fails closed when unset", async () => {
    const h = (v: string) => ({ headers: { Authorization: v } });
    expect((await t().request("/api/automation/v1/ping")).status).toBe(401);
    expect((await t().request("/api/automation/v1/ping", h("Bearer wrong"))).status).toBe(401);
    expect((await t().request("/api/automation/v1/ping", h(`Bearer ${TEST_AUTOMATION_TOKEN}`))).status).toBe(200);
    const unset = t({ AUTOMATION_TOKEN: undefined });
    expect((await unset.request("/api/automation/v1/ping", h("Bearer "))).status).toBe(401);
    expect((await unset.request("/api/automation/v1/ping", h("Bearer undefined"))).status).toBe(401);
  });
  it("a short automation token still works but is logged once (TD-013)", async () => {
    const base = createTestApp();
    const events: string[] = [];
    const app = createApp({ env: { ...base.env, AUTOMATION_TOKEN: "short" }, db: base.db, clock: base.clock, features: { x: feat }, log: { info: (e) => { events.push(e); }, error() {} } });
    for (let i = 0; i < 2; i++) expect((await app.request("/api/automation/v1/ping", { headers: { Authorization: "Bearer short" } })).status).toBe(200);
    expect(events).toEqual(["automation_token_weak"]);
  });
  it("public routes mount under /auth and need no guard", async () => {
    expect((await t().request("/auth/ping")).status).toBe(200);
  });
  it("safeEqual compares correctly", async () => {
    expect(await safeEqual("a", "a")).toBe(true);
    expect(await safeEqual("a", "b")).toBe(false);
  });
});

describe("production safety (ADR 0003 T15)", () => {
  it("refuses to serve with stand-ins in production", async () => {
    const t = createTestApp({ env: { ENVIRONMENT: "production" } });
    expect((await t.request("/health")).status).toBe(503);
  });
  it("serves in production with real adapters", async () => {
    const t = createTestApp({ env: { ENVIRONMENT: "production", ADAPTERS: "google", AUTH_PROVIDER: "google" } });
    expect((await t.request("/health")).status).toBe(200);
  });
});

describe("Content-Security-Policy (HC-33 review point 3)", () => {
  const WEAK = "default-src *; script-src 'unsafe-inline' 'unsafe-eval'";
  const DEFAULT = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
  const weak = () => {
    const r = new Hono<AppEnv>();
    r.get("/html", (c) => { c.header("Content-Security-Policy", WEAK); return c.html("<p>x</p>"); });
    r.get("/json", (c) => { c.header("Content-Security-Policy", WEAK); return c.json({ a: 1 }); });
    r.get("/asset.js", (c) => { c.header("Content-Security-Policy", WEAK); c.header("Content-Type", "text/javascript"); return c.body("1"); });
    r.get("/print", (c) => { c.header("Content-Security-Policy", "script-src 'sha256-abc'"); c.header(PRINT_PAGE_HEADER, "1"); return c.html("<p>p</p>"); });
    return r;
  };
  const t = () => createTestApp({ features: { x: { routes: { public: weak() } } } });
  it("a normal route always gets exactly the default policy, whatever it tried to set", async () => {
    for (const path of ["/auth/html", "/auth/json", "/auth/asset.js"]) {
      expect((await t().request(path)).headers.get("content-security-policy")).toBe(DEFAULT);
    }
  });
  it("only a route that marks itself as a print page keeps its own policy, and the marker is not sent", async () => {
    const res = await t().request("/auth/print");
    expect(res.headers.get("content-security-policy")).toBe("script-src 'sha256-abc'");
    expect(res.headers.has(PRINT_PAGE_HEADER)).toBe(false);
  });
  it("the shell and static responses (no opt-in) are overwritten", () => {
    const h = new Headers({ "Content-Security-Policy": WEAK, [PRINT_PAGE_HEADER]: "1" });
    applySecurityHeaders(h);
    expect(h.get("content-security-policy")).toBe(DEFAULT);
    expect(h.has(PRINT_PAGE_HEADER)).toBe(false);
  });
});
