import { describe, expect, it } from "vitest";
import { standinAdaptersInProduction, standinInProduction, type Env } from "./env";
import worker from "./worker";

const base = { DB: {} as Env["DB"] } as Env;

describe("standinInProduction fails closed (TD-003)", () => {
  it("refuses stand-ins when ENVIRONMENT is unset or unknown", () => {
    expect(standinInProduction({ ...base, ADAPTERS: "standin", AUTH_PROVIDER: "standin" })).toBe(true);
    expect(standinInProduction({ ...base, ENVIRONMENT: "staging", ADAPTERS: "standin" })).toBe(true);
    expect(standinInProduction({ ...base })).toBe(true);
  });
  it("allows stand-ins only in development/test, and real adapters anywhere", () => {
    expect(standinInProduction({ ...base, ENVIRONMENT: "development", ADAPTERS: "standin" })).toBe(false);
    expect(standinInProduction({ ...base, ENVIRONMENT: "test" })).toBe(false);
    expect(standinInProduction({ ...base, ADAPTERS: "google", AUTH_PROVIDER: "google" })).toBe(false);
  });
});

describe("T15 split between sign-in and adapters", () => {
  it("access in production is fine for sign-in but stand-in adapters are still refused", () => {
    const e = { ...base, ENVIRONMENT: "production", AUTH_PROVIDER: "access", ADAPTERS: "standin" } as Env;
    expect(standinInProduction(e)).toBe(false);
    expect(standinAdaptersInProduction(e)).toBe(true);
    expect(standinAdaptersInProduction({ ...e, ADAPTERS: "google" })).toBe(false);
  });
  it("stand-in sign-in in production is refused", () => {
    expect(standinInProduction({ ...base, ENVIRONMENT: "production", AUTH_PROVIDER: "standin", ADAPTERS: "google" } as Env)).toBe(true);
  });
  it("unset config is treated as production", () => {
    expect(standinInProduction({ ...base })).toBe(true);
    expect(standinAdaptersInProduction({ ...base })).toBe(true);
  });
});

describe("worker checks stand-ins before serving assets (TD-003)", () => {
  it("does not serve static assets when misconfigured", async () => {
    let assetCalls = 0;
    const env = { ...base, ENVIRONMENT: "production", ADAPTERS: "standin", ASSETS: { fetch: async () => { assetCalls++; return new Response("asset"); } } } as Env;
    const res = await worker.fetch(new Request("https://x.test/index.html"), env);
    expect(res.status).toBe(503);
    expect(assetCalls).toBe(0);
  });
  it("serves assets when correctly configured", async () => {
    const env = { ...base, ENVIRONMENT: "production", ADAPTERS: "google", AUTH_PROVIDER: "google", ASSETS: { fetch: async () => new Response("asset") } } as Env;
    const res = await worker.fetch(new Request("https://x.test/index.html"), env);
    expect(await res.text()).toBe("asset");
  });
});
