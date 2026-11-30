// HTTP app factory: security headers, production stand-in refusal, zone guards by prefix.
// Features can only mount routes inside a zone (see Feature.routes); there is no other way in.
import { Hono } from "hono";
import pkg from "../../package.json";
import { paused, standinInProduction, type Env } from "../env";
import { BodyTooLarge } from "./body";
import type { Clock } from "./clock";
import type { Db } from "./db";
import type { AppEnv, Feature } from "./feature";
import { createLogger, type Logger } from "./logger";

export interface AppDeps { env: Env; db: Db; clock: Clock; features: Record<string, Feature>; log?: Logger }

export const VERSION: string = pkg.version;

const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

/** Internal marker a route sets to keep its own CSP (the A4 print pages need a hash-based script policy). Never sent to the client. */
export const PRINT_PAGE_HEADER = "X-Print-Page";

/** Every response gets the default CSP, overwriting whatever was there. Only `allowPrintPolicy` (the app middleware, never static assets) honours the marker. */
export function applySecurityHeaders(h: Headers, allowPrintPolicy = false): void {
  const keep = allowPrintPolicy && h.has(PRINT_PAGE_HEADER) && h.has("Content-Security-Policy");
  h.delete(PRINT_PAGE_HEADER);
  if (!keep) h.set("Content-Security-Policy", CSP);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "no-referrer");
  h.set("X-Frame-Options", "DENY");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

/** Constant-time comparison (digests of equal length, no early exit). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const { env, db, clock, features } = deps;
  const log = deps.log ?? createLogger();
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    if (standinInProduction(env)) {
      log.error("standin_in_production", { code: "T15" });
      return c.json({ error: "misconfigured" }, 503);
    }
    c.set("db", db); c.set("clock", clock); c.set("env", env); c.set("log", log);
    await next();
    applySecurityHeaders(c.res.headers, true);
    if (c.req.path.startsWith("/api/") || c.req.path.startsWith("/auth/")) c.header("Cache-Control", "no-store");
  });

  // Public zone: /health and /auth/*
  app.get("/health", (c) => c.json({ status: "ok", version: VERSION }));

  const all = Object.values(features);
  const guard = (zone: "app" | "wall") => all.find((f) => f.guards?.[zone])?.guards?.[zone];

  // Zone guards; app and wall deny by default until a feature supplies the guard.
  app.use("/api/app/*", async (c, next) => {
    const g = guard("app");
    return g ? g(c, next) : c.json({ error: "unauthorized" }, 401);
  });
  app.use("/api/wall/*", async (c, next) => {
    if (paused(env, "wall")) return c.json({ error: "paused" }, 503); // kill switch (PAUSED)
    const g = guard("wall");
    return g ? g(c, next) : c.json({ error: "unauthorized" }, 401);
  });
  let warnedWeak = false;
  app.use("/api/automation/v1/*", async (c, next) => {
    const token = env.AUTOMATION_TOKEN;
    const m = /^Bearer (.+)$/.exec(c.req.header("Authorization") ?? "");
    if (!token || !m || !(await safeEqual(m[1]!, token))) return c.json({ error: "unauthorized" }, 401);
    if (token.length < 32 && !warnedWeak) { warnedWeak = true; log.info("automation_token_weak", { code: "T4" }); } // TD-013: visible, never refused
    if (paused(env, "ingest")) return c.json({ error: "paused" }, 503); // kill switch (PAUSED), after auth
    await next();
  });

  app.use("/api/delivery/v1/*", async (c, next) => {
    const token = env.DELIVERY_TOKEN;
    const m = /^Bearer (.+)$/.exec(c.req.header("Authorization") ?? "");
    // Fail closed: unset, too short, or equal to the automation token (the two zones must stay separate, ADR 0007 T17).
    if (!token || token.length < 32 || token === env.AUTOMATION_TOKEN || !m || !(await safeEqual(m[1]!, token))) return c.json({ error: "unauthorized" }, 401);
    await next();
  });

  for (const f of all) {
    if (f.routes?.public) app.route("/auth", f.routes.public);
    if (f.routes?.app) app.route("/api/app", f.routes.app);
    if (f.routes?.automation) app.route("/api/automation/v1", f.routes.automation);
    if (f.routes?.wall) app.route("/api/wall", f.routes.wall);
    if (f.routes?.delivery) app.route("/api/delivery/v1", f.routes.delivery);
  }

  app.notFound((c) => c.json({ error: "not_found" }, 404));
  app.onError((err, c) => {
    if (err instanceof BodyTooLarge) return c.json({ error: "payload_too_large" }, 413);
    log.error("unhandled", { code: err instanceof Error ? err.name : "error" });
    return c.json({ error: "internal" }, 500);
  });
  return app;
}
