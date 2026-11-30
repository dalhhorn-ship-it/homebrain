// Wall "Mijn week" (HC-15, HC-37, ADR 0016). App zone: POST/DELETE /api/app/wall/link (parents create and revoke the link).
// Wall zone: GET /api/wall/week, bearer token only (hashed at rest, constant-time compare, rate limited).
// The token travels in the page URL fragment and an Authorization header: never in a path, query or log line.
import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { safeEqual } from "../../platform/app";
import type { AppEnv, Feature } from "../../platform/feature";
import { randomToken, sha256Hex } from "../auth/sessions";
import { mondayOfWeek } from "../schedule/domain/week";
import { isCivilDay, loadMyWeekData, weekBounds, weekFor } from "../my-week/load";

interface TokenRow { id: string; token_hash: string }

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

const wallGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method !== "GET") return c.json({ error: "forbidden" }, 403);
  const now = c.get("clock").now().getTime();
  const key = c.req.header("CF-Connecting-IP") || NO_IP;
  if (limited(key, now)) return c.json({ error: "rate_limited" }, 429);
  const m = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(c.req.header("Authorization") ?? "");
  const row = await c.get("db").prepare("SELECT id, token_hash FROM wall_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 1").first<TokenRow>();
  // Always hash and compare, even with no row or a malformed header, so timing does not reveal which case it was.
  const given = await sha256Hex(m?.[1] ?? "");
  const ok = await safeEqual(given, row?.token_hash ?? "0".repeat(64));
  if (!m || !row || !ok) { noteFail(key, now); return c.json({ error: "unauthorized" }, 401); }
  await next();
};

const app = new Hono<AppEnv>();
// An old client may still send a mode; it is accepted and ignored (ADR 0016): the wall has a kid switch instead.
const body = z.object({ mode: z.enum(["family", "loui"]).optional() }).strict();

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
    db.prepare("INSERT INTO wall_tokens (id, token_hash, mode, created_at) VALUES (?, ?, 'family', ?)").bind(id, await sha256Hex(token), now), // the column stays (no table rebuild)
  ]);
  return c.json({ id, token, url: `/wall#t=${token}` }, 201);
});

app.delete("/wall/link", async (c) => {
  await c.get("db").prepare("UPDATE wall_tokens SET revoked_at = ? WHERE revoked_at IS NULL").bind(c.get("clock").now().toISOString()).run();
  return c.json({ ok: true });
});

app.get("/wall/link", async (c) => {
  const row = await c.get("db").prepare("SELECT id, created_at FROM wall_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 1").first<{ id: string; created_at: string }>();
  return c.json({ active: !!row, createdAt: row?.created_at ?? null });
});

const wall = new Hono<AppEnv>();
/** The kid's week: ?kid=<kid id> (unknown or missing = first kid by name), ?week=<any civil day> (Monday-normalised, today -4..+8 weeks). */
wall.get("/week", async (c) => {
  const q = c.req.query("week");
  if (q !== undefined && !isCivilDay(q)) return c.json({ error: "invalid_week" }, 400);
  const data = await loadMyWeekData(c.get("db"), c.get("clock"));
  const monday = mondayOfWeek(q ?? data.today);
  const { min, max } = weekBounds(data.today);
  if (monday < min || monday > max) return c.json({ error: "week_out_of_range" }, 400);
  const week = weekFor(data, c.req.query("kid"), monday);
  if (!week) return c.json({ error: "no_kids" }, 404);
  return c.json(week);
});

export const feature: Feature = { routes: { app, wall }, guards: { wall: wallGuard } };
