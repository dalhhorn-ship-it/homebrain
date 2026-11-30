// Parent sign-in: /auth/login, /auth/callback, /auth/logout, /auth/denied (public) and the /api/app session guard.
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv, Feature } from "../../platform/feature";
import { findParent, type Parent } from "./allowlist";
import { verifyAccessEmail } from "./access";
import { selectProvider, standinAuth } from "./provider";
import { createSession, deleteSession, lookupSession, pkceChallenge, randomToken, SESSION_DAYS } from "./sessions";

const SESSION_COOKIE = "__Host-hc_session";
const OAUTH_COOKIE = "__Host-hc_oauth";

const parents = new WeakMap<Request, Parent>();
/** The signed-in parent for a request that passed the app guard. */
export const currentParent = (c: Context<AppEnv>): Parent | undefined => parents.get(c.req.raw);

const DENIED_HTML = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Geen toegang</title></head><body><main><h1>Geen toegang</h1><p>Je hebt geen toegang tot deze app.</p><p><a href="/">Opnieuw inloggen</a></p></main></body></html>`;
const denied = (c: Context<AppEnv>) => c.html(DENIED_HTML, 403);

const origin = (c: Context<AppEnv>) => new URL(c.req.url).origin;
const redirectUri = (c: Context<AppEnv>) => `${c.get("env").APP_URL?.replace(/\/+$/, "") ?? origin(c)}/auth/callback`;

function sameOrigin(c: Context<AppEnv>): boolean {
  const o = c.req.header("Origin");
  if (!o) return false;
  const allowed = new Set([origin(c)]);
  const appUrl = c.get("env").APP_URL;
  if (appUrl) { try { allowed.add(new URL(appUrl).origin); } catch { /* ignore bad config */ } }
  return allowed.has(o);
}

export const appGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  const env = c.get("env");
  let email: string | null = null;
  let accessMode = false;
  if (env.AUTH_PROVIDER === "access") {
    email = await verifyAccessEmail(env, c.req.header("Cf-Access-Jwt-Assertion"), c.get("clock").now().getTime(),
      (reason) => { if (reason !== "no_token") c.get("log").info("auth_access_denied", { code: reason }); }); // "code": the safe logger drops unknown field names // reason code only, no token or address
    if (!email) return c.json({ error: "unauthorized" }, 401);
    accessMode = true;
  } else if (env.AUTH_PROVIDER === "standin" && (env.ENVIRONMENT === "development" || env.ENVIRONMENT === "test")) {
    const id = getCookie(c, SESSION_COOKIE);
    email = (id ? await lookupSession(c.get("db"), id, c.get("clock").now()) : null)?.email ?? null;
  }
  // Re-check the allowlist on every request so removing an address revokes access.
  const parent = email ? findParent(env.PARENTS, email) : null;
  if (!parent && accessMode) return c.json({ error: "forbidden" }, 403);
  if (!parent) return c.json({ error: "unauthorized" }, 401);
  const m = c.req.method;
  if (m !== "GET" && m !== "HEAD" && m !== "OPTIONS") {
    if (!sameOrigin(c)) return c.json({ error: "forbidden" }, 403);
    if (!(c.req.header("Content-Type") ?? "").toLowerCase().startsWith("application/json")) return c.json({ error: "unsupported_media_type" }, 415);
  }
  parents.set(c.req.raw, parent);
  await next();
};

const pub = new Hono<AppEnv>();

pub.get("/login", async (c) => {
  const provider = selectProvider(c.get("env"));
  if (!provider) return c.json({ error: "unavailable" }, 503);
  const state = randomToken();
  const verifier = randomToken();
  setCookie(c, OAUTH_COOKIE, `${state}.${verifier}`, { httpOnly: true, secure: true, sameSite: "Lax", path: "/", maxAge: 600 });
  return c.redirect(provider.authorizeUrl({ state, codeChallenge: await pkceChallenge(verifier), redirectUri: redirectUri(c) }), 302);
});

pub.get("/callback", async (c) => {
  const env = c.get("env");
  const provider = selectProvider(env);
  const cookie = getCookie(c, OAUTH_COOKIE);
  deleteCookie(c, OAUTH_COOKIE, { path: "/", secure: true });
  const [state, verifier] = (cookie ?? "").split(".");
  const code = c.req.query("code");
  if (!provider || !state || !verifier || !code || c.req.query("state") !== state) return denied(c);
  let identity = null;
  try {
    identity = await provider.complete({ code, codeVerifier: verifier, redirectUri: redirectUri(c) });
  } catch {
    c.get("log").error("auth_provider_failed", { code: "provider" });
  }
  const parent = identity?.emailVerified ? findParent(env.PARENTS, identity.email) : null;
  if (!parent) {
    c.get("log").info("auth_denied", { code: "not_allowed" }); // no address in logs
    return denied(c);
  }
  const id = await createSession(c.get("db"), parent, c.get("clock").now());
  setCookie(c, SESSION_COOKIE, id, { httpOnly: true, secure: true, sameSite: "Lax", path: "/", maxAge: SESSION_DAYS * 86_400 });
  return c.redirect("/", 302);
});

pub.post("/logout", async (c) => {
  if (!sameOrigin(c)) return c.json({ error: "forbidden" }, 403);
  const id = getCookie(c, SESSION_COOKIE);
  if (id) await deleteSession(c.get("db"), id);
  deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
  return c.json({ ok: true });
});

pub.get("/denied", (c) => denied(c));

const app = new Hono<AppEnv>();
app.get("/me", (c) => c.json({ owner: currentParent(c)?.owner }));

export const feature: Feature = { routes: { public: pub, app }, guards: { app: appGuard }, standins: { auth: standinAuth } };
