// Wall mode (HC-15). App zone: POST/DELETE /api/app/wall/link (parents create and revoke the link).
// Wall zone: GET /api/wall/dates, bearer token only (read-only, hashed at rest, constant-time compare, rate limited).
// The token travels in the page URL fragment and an Authorization header: never in a path, query or log line.
import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import { safeEqual } from "../../platform/app";
import type { AppEnv, Feature } from "../../platform/feature";
import { randomToken, sha256Hex } from "../auth/sessions";
import { selectLouiExtras, selectWallDates, type WallMode } from "./domain/wall";

interface TokenRow { id: string; token_hash: string; mode: WallMode }

const FAIL_LIMIT = 20;
const NO_IP_LIMIT = 200; // shared bucket when CF-Connecting-IP is absent: high cap so it cannot lock out the tablet
const WINDOW_MS = 60_000;
const fails = new Map<string, { n: number; reset: number }>();

const NO_IP = "\0no-ip";
function limited(key: string, now: number): boolean {
  const f = fails.get(key);
  return !!f && f.reset > now && f.n >= (key === NO_IP ? NO_IP_LIMIT : FAIL_LIMIT);
}
function noteFail(key: string, now: number): void {
  if (fails.size > 1000) for (const [k, v] of fails) if (v.reset <= now) fails.delete(k);
  const f = fails.get(key);
  if (f && f.reset > now) f.n++;
  else fails.set(key, { n: 1, reset: now + WINDOW_MS });
}

const modeOf = new WeakMap<Request, WallMode>();

const wallGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method !== "GET") return c.json({ error: "forbidden" }, 403);
  const now = c.get("clock").now().getTime();
  const key = c.req.header("CF-Connecting-IP") || NO_IP;
  if (limited(key, now)) return c.json({ error: "rate_limited" }, 429);
  const m = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(c.req.header("Authorization") ?? "");
  const row = await c.get("db").prepare("SELECT id, token_hash, mode FROM wall_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 1").first<TokenRow>();
  // Always hash and compare, even with no row or a malformed header, so timing does not reveal which case it was.
  const given = await sha256Hex(m?.[1] ?? "");
  const ok = await safeEqual(given, row?.token_hash ?? "0".repeat(64));
  if (!m || !row || !ok) { noteFail(key, now); return c.json({ error: "unauthorized" }, 401); }
  modeOf.set(c.req.raw, row.mode);
  await next();
};

const app = new Hono<AppEnv>();
const body = z.object({ mode: z.enum(["family", "loui"]).default("family") }).strict();

/** Create a link (revokes any earlier one). The token is returned once and never stored. */
app.post("/wall/link", async (c) => {
  let raw: unknown = {};
  try { raw = await c.req.json(); } catch { /* empty body means defaults */ }
  const parsed = body.safeParse(raw ?? {});
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const db = c.get("db");
  const now = c.get("clock").now().toISOString();
  const id = crypto.randomUUID();
  const token = randomToken(24);
  await db.batch([
    db.prepare("UPDATE wall_tokens SET revoked_at = ? WHERE revoked_at IS NULL").bind(now),
    db.prepare("INSERT INTO wall_tokens (id, token_hash, mode, created_at) VALUES (?, ?, ?, ?)").bind(id, await sha256Hex(token), parsed.data.mode, now),
  ]);
  return c.json({ id, mode: parsed.data.mode, token, url: `/wall#t=${token}` }, 201);
});

app.delete("/wall/link", async (c) => {
  await c.get("db").prepare("UPDATE wall_tokens SET revoked_at = ? WHERE revoked_at IS NULL").bind(c.get("clock").now().toISOString()).run();
  return c.json({ ok: true });
});

app.get("/wall/link", async (c) => {
  const row = await c.get("db").prepare("SELECT id, mode, created_at FROM wall_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 1").first<{ id: string; mode: WallMode; created_at: string }>();
  return c.json({ active: !!row, mode: row?.mode ?? null, createdAt: row?.created_at ?? null });
});

const wall = new Hono<AppEnv>();
wall.get("/dates", async (c) => {
  const mode = modeOf.get(c.req.raw) ?? "family";
  const s = createStore(c.get("db"), c.get("clock"));
  const [dates, kids] = await Promise.all([s.listDates(), s.kids()]);
  const today = todayLocal(c.get("clock"));
  const next = selectWallDates(dates, kids, mode, today);
  if (mode !== "loui") return c.json({ mode, dates: next });
  // "Alleen Loui" adds his tests and this week's practise moments; the family link stays as it was.
  return c.json({ mode, dates: next, ...selectLouiExtras(dates, await s.listCards(), kids, today, next) });
});

export const feature: Feature = { routes: { app, wall }, guards: { wall: wallGuard } };
