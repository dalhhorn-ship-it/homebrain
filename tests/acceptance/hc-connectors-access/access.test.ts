// HC-20b acceptance (PRD hc-connectors-access, criteria 1-6). Public surface only: createTestApp({env}), HTTP with the
// Cf-Access-Jwt-Assertion header, GET /api/app/me. A fake Access issuer: an RSA key generated in-test, a stubbed JWKS fetch
// (global fetch), tokens signed RS256. Not locked (see manifest questions): how the JWKS fetch is stubbed is an assumption (global fetch).
import { generateKeyPairSync, createSign, type KeyObject } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

const TEAM = "family-team.cloudflareaccess.test";
const AUD = "aud-tag-0123456789abcdef";
const A = "parent-a@example.test";
const B = "parent-b@example.test";
const NOW = "2026-11-29T10:00:00+01:00";
const nowSec = () => Math.floor(Date.parse(NOW) / 1000);
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

const good = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = (k: KeyObject, kid: string) => ({ ...(k.export({ format: "jwk" }) as object), kid, alg: "RS256", use: "sig", kty: "RSA" });

function sign(claims: Record<string, unknown>, key: KeyObject = good.privateKey, kid = "kid-1") {
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const body = b64u(JSON.stringify(claims));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(key);
  return `${head}.${body}.${b64u(sig)}`;
}
const claims = (email: string, extra: Record<string, unknown> = {}) => ({ aud: [AUD], iss: `https://${TEAM}`, email, sub: "sub-1", iat: nowSec() - 60, nbf: nowSec() - 60, exp: nowSec() + 3600, ...extra });

function stubJwks(keys: unknown[] | "fail" = [jwk(good.publicKey, "kid-1")]) {
  vi.stubGlobal("fetch", vi.fn(async (url: any) => {
    if (!String(url).includes(`${TEAM}/cdn-cgi/access/certs`)) throw new Error(`unexpected fetch ${url}`);
    if (keys === "fail") throw new Error("network down");
    return new Response(JSON.stringify({ keys, public_cert: {}, public_certs: [] }), { status: 200, headers: { "content-type": "application/json" } });
  }));
}
afterEach(() => { vi.unstubAllGlobals(); });

const app = (env: Record<string, string> = {}) => createTestApp({ now: NOW, env: { AUTH_PROVIDER: "access", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ...env } as any });
const me = (t: ReturnType<typeof createTestApp>, token?: string) => t.request("/api/app/me", { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} });
const read = async (r: Response) => { try { return await r.clone().json(); } catch { return await r.clone().text(); } };

describe("HC-20b Cloudflare Access sign-in (fake issuer, test keys)", () => {
  it("c1: a valid Access token for each allowlisted parent signs that parent in", async () => {
    stubJwks();
    const t = app();
    const ra = await me(t, sign(claims(A)));
    expect(ra.status).toBe(200);
    expect(((await ra.json()) as any).owner).toBe("Dan");
    const rb = await me(t, sign(claims(B)));
    expect(rb.status).toBe(200);
    expect(((await rb.json()) as any).owner).toBe("Partner");
  });

  it("c2: a missing, expired, wrong-audience, wrong-issuer or badly signed token gets 401 and no data", async () => {
    stubJwks();
    const t = app();
    const cases: Record<string, string | undefined> = {
      missing: undefined,
      garbage: "not.a.jwt",
      expired: sign(claims(A, { exp: nowSec() - 10 })),
      notYetValid: sign(claims(A, { nbf: nowSec() + 3600 })),
      wrongAud: sign(claims(A, { aud: ["someone-else"] })),
      wrongIss: sign(claims(A, { iss: "https://evil.cloudflareaccess.test" })),
      badSignature: sign(claims(A), other.privateKey),
      unknownKid: sign(claims(A), good.privateKey, "kid-unknown"),
    };
    for (const [name, tok] of Object.entries(cases)) {
      const r = await me(t, tok);
      expect(r.status, name).toBe(401);
      const body = JSON.stringify(await read(r));
      expect(body, name).not.toMatch(/Dan|Partner|owner/);
    }
    const data = await t.request("/api/app/review", { headers: { "Cf-Access-Jwt-Assertion": cases.expired! } });
    expect(data.status).toBe(401);
    // control: the same request with a valid token works, so 401 above is about the token
    expect((await me(t, sign(claims(A)))).status).toBe(200);
  });

  it("c3: a validly signed token for an email that is not on the two-parent allowlist gets 403", async () => {
    stubJwks();
    const t = app();
    const r = await me(t, sign(claims("stranger@example.test")));
    expect(r.status).toBe(403);
    expect(JSON.stringify(await read(r))).not.toMatch(/Dan|Partner/);
    const data = await t.request("/api/app/review", { headers: { "Cf-Access-Jwt-Assertion": sign(claims("stranger@example.test")) } });
    expect(data.status).toBe(403);
  });

  it("c4: when the key set cannot be fetched or is empty the request is refused (fail closed)", async () => {
    const token = sign(claims(A));
    for (const keys of ["fail", []] as const) {
      stubJwks(keys as any);
      const r = await me(app(), token);
      expect([401, 403, 503], `keys=${JSON.stringify(keys)}`).toContain(r.status);
      expect(JSON.stringify(await read(r))).not.toMatch(/Dan|Partner/);
    }
    // missing configuration also fails closed
    stubJwks();
    for (const env of [{ ACCESS_AUD: "" }, { ACCESS_TEAM_DOMAIN: "" }]) {
      const r = await me(app(env), token);
      expect([401, 403, 503]).toContain(r.status);
    }
  });

  it("c5: with ENVIRONMENT=production the stand-in sign-in is refused, while Access still works", async () => {
    stubJwks();
    const prod = createTestApp({ now: NOW, env: { ENVIRONMENT: "production", AUTH_PROVIDER: "standin", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD } as any });
    const cookie = await signIn(prod, A);
    const r = await prod.request("/api/app/me", { headers: { cookie } });
    expect(r.status).not.toBe(200);
    const r2 = await prod.request("/api/app/review", { headers: { cookie } });
    expect(r2.status).not.toBe(200);
    // control: in test the stand-in does work, so the refusal above is the production rule
    const dev = createTestApp({ now: NOW });
    expect((await dev.request("/api/app/me", { headers: { cookie: await signIn(dev, A) } })).status).toBe(200);
    // control: production with Access is fine
    const ok = createTestApp({ now: NOW, env: { ENVIRONMENT: "production", AUTH_PROVIDER: "access", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD } as any });
    expect((await me(ok, sign(claims(A)))).status).toBe(200);
  });

  it("c6: a parent Access token alone does not open the outbox, the automation zone or the wall; they keep their own credentials", async () => {
    stubJwks();
    const t = app({ DELIVERY_TOKEN: "test-delivery-token-0123456789abcdef0123456789abcdef" });
    const h = { "Cf-Access-Jwt-Assertion": sign(claims(A)), "content-type": "application/json" };
    const claim = await t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: h, body: JSON.stringify({ limit: 5 }) });
    expect(claim.status).toBe(401);
    const finish = await t.request("/api/delivery/v1/finish", { method: "POST", headers: h, body: JSON.stringify({ tokensIn: 1, tokensOut: 1, counts: {} }) });
    expect(finish.status).toBe(401);
    const auto = await t.request("/api/automation/v1/runs", { method: "POST", headers: h, body: JSON.stringify({ automation: "triage" }) });
    expect(auto.status).toBe(401);
    const wall = await t.request("/api/wall/dates", { headers: h });
    expect(wall.status).toBe(401);
    // their own credentials still work without any Access header
    const { TEST_AUTOMATION_TOKEN } = await import("../../../src/platform/testing");
    const okAuto = await t.request("/api/automation/v1/runs", { method: "POST", headers: { authorization: `Bearer ${TEST_AUTOMATION_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ automation: "triage" }) });
    expect(okAuto.status).toBe(201);
    const okClaim = await t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: { authorization: "Bearer test-delivery-token-0123456789abcdef0123456789abcdef", "content-type": "application/json" }, body: JSON.stringify({ limit: 5 }) });
    expect(okClaim.status).toBe(200);
  });
});
