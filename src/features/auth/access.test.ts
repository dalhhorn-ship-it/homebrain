// HC-20b fail-closed unit tests (replaces retired acceptance c4): fetch throws, empty keys, unknown kid, missing config.
import { generateKeyPairSync, createSign } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../../env";
import { resetAccessCache, verifyAccessEmail } from "./access";

const TEAM = "t.cloudflareaccess.test";
const AUD = "aud1";
const NOW = Date.parse("2026-11-29T10:00:00Z");
const sec = Math.floor(NOW / 1000);
const kp = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = (kid: string) => ({ ...(kp.publicKey.export({ format: "jwk" }) as object), kid });
const b64 = (x: string | Buffer) => Buffer.from(x).toString("base64url");
function tok(kid = "k1") {
  const h = b64(JSON.stringify({ alg: "RS256", kid }));
  const b = b64(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, email: "a@x.test", exp: sec + 3600 }));
  return `${h}.${b}.${b64(createSign("RSA-SHA256").update(`${h}.${b}`).sign(kp.privateKey))}`;
}
const env = (o: Partial<Env> = {}) => ({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ...o }) as Env;
const stub = (impl: () => Promise<Response>) => { const f = vi.fn(impl); vi.stubGlobal("fetch", f); return f; };
const keys = (...k: string[]) => async () => Response.json({ keys: k.map(jwk) });

beforeEach(resetAccessCache);
afterEach(() => vi.unstubAllGlobals());

describe("verifyAccessEmail fails closed", () => {
  it("accepts a good token", async () => {
    stub(keys("k1"));
    expect(await verifyAccessEmail(env(), tok(), NOW)).toBe("a@x.test");
  });
  it("denies when the JWKS fetch throws or is not ok", async () => {
    stub(async () => { throw new Error("down"); });
    expect(await verifyAccessEmail(env(), tok(), NOW)).toBeNull();
    resetAccessCache();
    stub(async () => new Response("no", { status: 500 }));
    expect(await verifyAccessEmail(env(), tok(), NOW)).toBeNull();
  });
  it("denies on an empty key set", async () => {
    stub(async () => Response.json({ keys: [] }));
    expect(await verifyAccessEmail(env(), tok(), NOW)).toBeNull();
  });
  it("denies an unknown kid and refetches at most once a minute", async () => {
    const f = stub(keys("k1"));
    expect(await verifyAccessEmail(env(), tok(), NOW)).toBe("a@x.test");
    expect(await verifyAccessEmail(env(), tok("other"), NOW + 1000)).toBeNull();
    expect(await verifyAccessEmail(env(), tok("other"), NOW + 2000)).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
    f.mockImplementation(async () => Response.json({ keys: [jwk("k1"), jwk("other")] }));
    expect(await verifyAccessEmail(env(), tok("other"), NOW + 61_000)).toBe("a@x.test");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("denies when ACCESS_AUD or ACCESS_TEAM_DOMAIN is missing, without fetching", async () => {
    const f = stub(keys("k1"));
    expect(await verifyAccessEmail(env({ ACCESS_AUD: undefined }), tok(), NOW)).toBeNull();
    expect(await verifyAccessEmail(env({ ACCESS_TEAM_DOMAIN: "" }), tok(), NOW)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});
