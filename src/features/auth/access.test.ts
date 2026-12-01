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
function tok(kid = "k1", over: Record<string, unknown> = {}, alg = "RS256") {
  const h = b64(JSON.stringify({ alg, kid }));
  const b = b64(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, email: "a@x.test", exp: sec + 3600, ...over }));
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
  it("does not refetch within a minute after a failed fetch, even with nothing cached", async () => {
    const f = stub(async () => { throw new Error("down"); });
    expect(await verifyAccessEmail(env(), tok(), NOW)).toBeNull();
    expect(await verifyAccessEmail(env(), tok(), NOW + 30_000)).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
    f.mockImplementation(keys("k1"));
    expect(await verifyAccessEmail(env(), tok(), NOW + 61_000)).toBe("a@x.test");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("drops cached keys after 24h", async () => {
    const f = stub(keys("k1"));
    await verifyAccessEmail(env(), tok(), NOW);
    await verifyAccessEmail(env(), tok("k1", { exp: sec + 200_000 }), NOW + 23 * 3_600_000);
    expect(f).toHaveBeenCalledTimes(1);
    await verifyAccessEmail(env(), tok("k1", { exp: sec + 200_000 }), NOW + 25 * 3_600_000);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("rejects bad claims and algorithms", async () => {
    stub(keys("k1"));
    const bad: Record<string, string> = {
      wrongAud: tok("k1", { aud: ["x"] }),
      wrongIss: tok("k1", { iss: "https://evil.test" }),
      expired: tok("k1", { exp: sec - 120 }),
      futureNbf: tok("k1", { nbf: sec + 3600 }),
      algNone: tok("k1", {}, "none"),
      hs256: tok("k1", {}, "HS256"),
      badSig: tok().split(".").slice(0, 2).join(".") + "." + b64("x".repeat(256)),
    };
    for (const [n, t] of Object.entries(bad)) expect(await verifyAccessEmail(env(), t, NOW), n).toBeNull();
  });
  it("reports why a token was refused, without the token or email", async () => {
    stub(keys("k1"));
    const why = async (e: Env, t: string | undefined) => { let r = ""; await verifyAccessEmail(e, t, NOW, (x) => { r = x; }); return r; };
    expect(await why(env(), undefined)).toBe("no_token");
    expect(await why(env({ ACCESS_AUD: "" }), tok())).toBe("no_config");
    expect(await why(env(), tok("k1", { aud: ["x"] }))).toBe("bad_aud");
    expect(await why(env(), tok("k1", { iss: "https://evil.test" }))).toBe("bad_iss");
    expect(await why(env(), tok("k1", { exp: sec - 120 }))).toBe("expired");
    expect(await why(env(), tok("k1", {}, "HS256"))).toBe("bad_alg");
    expect(await why(env(), tok("nope"))).toBe("no_key");
  });
  it("reports bad_format, bad_sig, nbf and no_email, and calls a throwing onFail once (TD-031)", async () => {
    stub(keys("k1"));
    const why = async (t: string) => { let r = ""; await verifyAccessEmail(env(), t, NOW, (x) => { r = x; }); return r; };
    expect(await why("a.b")).toBe("bad_format");
    expect(await why(tok().split(".").slice(0, 2).join(".") + "." + b64("x".repeat(256)))).toBe("bad_sig");
    expect(await why(tok("k1", { nbf: sec + 3600 }))).toBe("nbf");
    expect(await why(tok("k1", { email: "" }))).toBe("no_email");
    let calls = 0;
    expect(await verifyAccessEmail(env(), "a.b", NOW, () => { calls++; throw new Error("boom"); })).toBeNull();
    expect(calls).toBe(1);
  });
  it("allows 60s of clock skew on nbf (exp stays strict), not more", async () => {
    stub(keys("k1"));
    expect(await verifyAccessEmail(env(), tok("k1", { exp: sec - 10 }), NOW)).toBeNull();
    expect(await verifyAccessEmail(env(), tok("k1", { nbf: sec + 30 }), NOW)).toBe("a@x.test");
    expect(await verifyAccessEmail(env(), tok("k1", { exp: sec - 90 }), NOW)).toBeNull();
    expect(await verifyAccessEmail(env(), tok("k1", { nbf: sec + 90 }), NOW)).toBeNull();
  });
});
