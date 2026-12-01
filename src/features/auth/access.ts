// Cloudflare Access sign-in (ADR 0007): verify Cf-Access-Jwt-Assertion (RS256) against the team JWKS. Fails closed.
import type { Env } from "../../env";

interface Jwk extends JsonWebKey { kid?: string }
interface Cache { team: string; keys: Map<string, CryptoKey>; fetchedAt: number }

const REFETCH_MS = 60_000;
let cache: Cache | null = null;
const MAX_AGE_MS = 24 * 3_600_000; // cached keys are dropped after a day
const LEEWAY_S = 60; // clock skew allowed on nbf only: the locked acceptance test c2 expects a token expired by 10s to be refused
let lastFetch = 0; // last attempt, also when it failed, so a bad kid or outage cannot trigger a fetch per request

/** Test hook: forget the per-isolate key cache. */
export function resetAccessCache(): void { cache = null; lastFetch = 0; }

const dec = (s: string): Uint8Array<ArrayBuffer> => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  return Uint8Array.from(b, (ch) => ch.charCodeAt(0));
};
const json = (s: string): any => JSON.parse(new TextDecoder().decode(dec(s)));

async function loadKeys(team: string, now: number): Promise<Map<string, CryptoKey>> {
  lastFetch = now;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("jwks_status");
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = new Map<string, CryptoKey>();
  for (const k of body.keys ?? []) {
    if (!k.kid || k.kty !== "RSA") continue;
    try {
      keys.set(k.kid, await crypto.subtle.importKey("jwk", { kty: k.kty, n: k.n, e: k.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
    } catch { /* skip unusable key */ }
  }
  if (keys.size === 0) throw new Error("jwks_empty");
  cache = { team, keys, fetchedAt: now };
  return keys;
}

async function keyFor(team: string, kid: string, now: number): Promise<CryptoKey | null> {
  if (cache && (cache.team !== team || now - cache.fetchedAt >= MAX_AGE_MS)) cache = null;
  const hit = cache?.keys.get(kid);
  if (hit) return hit;
  if (now - lastFetch < REFETCH_MS) return null; // also when nothing is cached: no fetch per request
  return (await loadKeys(team, now)).get(kid) ?? null;
}

/** Why a token was refused: a fixed code, never the token or email (safe to log). */
export type AccessFail = "no_config" | "no_token" | "bad_format" | "bad_alg" | "no_key" | "bad_sig" | "bad_aud" | "bad_iss" | "expired" | "nbf" | "no_email" | "error";

/** The verified email claim, or null for any failure (missing config, fetch error, empty keys, bad token). */
export async function verifyAccessEmail(env: Env, token: string | undefined, nowMs: number, onFail: (why: AccessFail) => void = () => {}): Promise<string | null> {
  let reported = false; // a throwing onFail must not be called twice (the catch below)
  const no = (why: AccessFail) => { if (!reported) { reported = true; onFail(why); } return null; };
  const team = env.ACCESS_TEAM_DOMAIN?.trim();
  const aud = env.ACCESS_AUD?.trim();
  if (!team || !aud) return no("no_config");
  if (!token) return no("no_token");
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return no("bad_format");
    const head = json(parts[0]!);
    if (head.alg !== "RS256" || typeof head.kid !== "string") return no("bad_alg");
    const key = await keyFor(team, head.kid, nowMs);
    if (!key) return no("no_key");
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, dec(parts[2]!), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return no("bad_sig");
    const c = json(parts[1]!);
    const auds: unknown[] = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (!auds.includes(aud)) return no("bad_aud");
    if (c.iss !== `https://${team}`) return no("bad_iss");
    const now = Math.floor(nowMs / 1000);
    if (typeof c.exp !== "number" || c.exp <= now) return no("expired");
    if (c.nbf !== undefined && (typeof c.nbf !== "number" || c.nbf > now + LEEWAY_S)) return no("nbf");
    return typeof c.email === "string" && c.email ? c.email : no("no_email");
  } catch {
    return no("error"); // includes a failed JWKS fetch
  }
}
