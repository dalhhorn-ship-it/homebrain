// HC-20b appGuard in access mode: 401 vs 403, production, and other zones refuse a parent Access token.
import { generateKeyPairSync, createSign } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp } from "../../platform/testing";
import { resetAccessCache } from "./access";

const TEAM = "t.cloudflareaccess.test";
const AUD = "aud1";
const NOW = "2026-11-29T10:00:00Z";
const sec = Math.floor(Date.parse(NOW) / 1000);
const kp = generateKeyPairSync("rsa", { modulusLength: 2048 });
const b64 = (x: string | Buffer) => Buffer.from(x).toString("base64url");
function tok(email: string) {
  const h = b64(JSON.stringify({ alg: "RS256", kid: "k1" }));
  const b = b64(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, email, exp: sec + 3600 }));
  return `${h}.${b}.${b64(createSign("RSA-SHA256").update(`${h}.${b}`).sign(kp.privateKey))}`;
}
const app = (env: Record<string, string> = {}) =>
  createTestApp({ now: NOW, env: { AUTH_PROVIDER: "access", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ...env } as any });
const hdr = (email: string) => ({ "Cf-Access-Jwt-Assertion": tok(email) });

beforeEach(() => {
  resetAccessCache();
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ keys: [{ ...(kp.publicKey.export({ format: "jwk" }) as object), kid: "k1" }] })));
});
afterEach(() => vi.unstubAllGlobals());

describe("appGuard in access mode", () => {
  it("401 without a valid token, 403 for a valid token whose email is not a parent", async () => {
    const t = app();
    expect((await t.request("/api/app/me")).status).toBe(401);
    expect((await t.request("/api/app/me", { headers: hdr("stranger@example.test") })).status).toBe(403);
    expect((await t.request("/api/app/me", { headers: hdr("parent-a@example.test") })).status).toBe(200);
  });
  it("reaches /api/app/me in production with AUTH_PROVIDER=access", async () => {
    const t = app({ ENVIRONMENT: "production" });
    expect((await t.request("/api/app/me", { headers: hdr("parent-b@example.test") })).status).toBe(200);
  });
  it("a parent Access token alone is refused on the delivery and automation zones", async () => {
    const t = app({ DELIVERY_TOKEN: "d".repeat(40) });
    const h = { ...hdr("parent-a@example.test"), "content-type": "application/json" };
    expect((await t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: h, body: "{}" })).status).toBe(401);
    expect((await t.request("/api/automation/v1/runs", { method: "POST", headers: h, body: "{}" })).status).toBe(401);
  });
  it("the stand-in session cookie is not accepted in access mode", async () => {
    const t = app();
    expect((await t.request("/api/app/me", { headers: { cookie: "__Host-hc_session=abc" } })).status).toBe(401);
  });
});
