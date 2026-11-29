import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { safeEqual, VERSION } from "./app";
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
