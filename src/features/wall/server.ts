// Wall "Mijn week" (HC-15, HC-37, ADR 0016). App zone: POST/DELETE /api/app/wall/link (parents create and revoke the link).
// Wall zone, bearer token only (hashed at rest, constant-time compare, rate limited): GET /api/wall/week and
// POST /api/wall/cards/:id/done (tick or untick of a kid's task card, nothing else; audit-logged in wall_ticks).
// The token travels in the page URL fragment and an Authorization header: never in a path, query or log line.
import { readJsonCapped } from "../../platform/body";
import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { createStore } from "../../core/store";
import { addDays, todayLocal } from "../../platform/clock";
import { safeEqual } from "../../platform/app";
import type { AppEnv, Feature } from "../../platform/feature";
import { randomToken, sha256Hex } from "../auth/sessions";
import { mondayOfWeek } from "../schedule/domain/week";
import { TASK_TYPES } from "../my-week/domain/my-week";
import { isCivilDay, loadMyWeekData, WEEKS_AHEAD, weekBounds, weekFor } from "../my-week/load";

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

// Successful writes per minute, per link and isolate (like the failure limiter; TD-010). One link is active at a time.
const WRITE_LIMIT = 30;
const writes = new Map<string, { n: number; reset: number }>();
const TICK_PATH = /^\/api\/wall\/cards\/[^/]{1,100}\/done$/;
const AUDIT_DAYS = 180;
const MAX_BODY = 64;

const linkOf = new WeakMap<Request, string>();

const wallGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  // GET anywhere in the zone; POST only on the one tick route. Everything else stays forbidden, before any lookup.
  const tick = c.req.method === "POST" && TICK_PATH.test(c.req.path);
  if (c.req.method !== "GET" && !tick) return c.json({ error: "forbidden" }, 403);
  const now = c.get("clock").now().getTime();
  const key = c.req.header("CF-Connecting-IP") || NO_IP;
  if (limited(key, now)) return c.json({ error: "rate_limited" }, 429);
  const m = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(c.req.header("Authorization") ?? "");
  const row = await c.get("db").prepare("SELECT id, token_hash FROM wall_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 1").first<TokenRow>();
  // Always hash and compare, even with no row or a malformed header, so timing does not reveal which case it was.
  const given = await sha256Hex(m?.[1] ?? "");
  const ok = await safeEqual(given, row?.token_hash ?? "0".repeat(64));
  if (!m || !row || !ok) { noteFail(key, now); return c.json({ error: "unauthorized" }, 401); }
  // Browsers never attach the bearer by themselves and no CORS headers are sent; a present Origin must still be ours.
  if (tick) {
    const o = c.req.header("Origin");
    if (o !== undefined && o !== new URL(c.req.url).origin) return c.json({ error: "forbidden" }, 403);
  }
  linkOf.set(c.req.raw, row.id);
  await next();
};

const app = new Hono<AppEnv>();
// An old client may still send a mode; it is accepted and ignored (ADR 0016): the wall has a kid switch instead.
const body = z.object({ mode: z.enum(["family", "loui"]).optional() }).strict();

/** Create a link (revokes any earlier one). The token is returned once and never stored. */
app.post("/wall/link", async (c) => {
  let raw: unknown = {};
  raw = await readJsonCapped(c); // empty body means defaults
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

const tickBody = z.object({ done: z.boolean() }).strict();

/** Tick or untick: the only thing the wall may write. Eligibility is decided here from the database, nothing from the client. */
wall.post("/cards/:id/done", async (c) => {
  if (!/^application\/json(\s*;.*)?$/i.test(c.req.header("Content-Type") ?? "")) return c.json({ error: "unsupported" }, 415);
  const declared = Number(c.req.header("Content-Length"));
  if (Number.isFinite(declared) && declared > MAX_BODY) return c.json({ error: "invalid" }, 413); // before reading the body
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_BODY) return c.json({ error: "invalid" }, 413);
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(buf)); } catch { raw = undefined; }
  const v = tickBody.safeParse(raw);
  if (!v.success) return c.json({ error: "invalid" }, 400);
  const clock = c.get("clock");
  const now = clock.now().getTime();
  const linkId = linkOf.get(c.req.raw) ?? "";
  if (writes.size > 50) for (const [k, w] of writes) if (w.reset <= now) writes.delete(k);
  let w = writes.get(linkId);
  if (!w || w.reset <= now) { w = { n: 0, reset: now + WINDOW_MS }; writes.set(linkId, w); }
  if (w.n >= WRITE_LIMIT) return c.json({ error: "rate_limited" }, 429);

  const db = c.get("db");
  const store = createStore(db, clock);
  const id = c.req.param("id");
  const card = await store.getCard(id);
  const kids = await store.kids();
  const limit = addDays(mondayOfWeek(todayLocal(clock)), 7 * WEEKS_AHEAD + 6);
  const eligible = !!card && !!card.kid_id && kids.some((k) => k.id === card.kid_id) && (TASK_TYPES as readonly string[]).includes(card.type) && !!card.due && card.due <= limit;
  if (!card || !eligible) { noteFail(c.req.header("CF-Connecting-IP") || NO_IP, now); return c.json({ error: "not_found" }, 404); } // no oracle: unknown and ineligible look the same
  if ((card.status === "done") === v.data.done) return c.json({ id, done: v.data.done, changed: false });

  const at = new Date(now).toISOString();
  const cutoff = new Date(now - AUDIT_DAYS * 86_400_000).toISOString();
  await store.setCardDone(id, v.data.done, [
    db.prepare("INSERT INTO wall_ticks (id, link_id, card_id, done, at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), linkId, id, v.data.done ? 1 : 0, at),
    db.prepare("DELETE FROM wall_ticks WHERE at < ?").bind(cutoff),
  ]);
  w.n++;
  return c.json({ id, done: v.data.done, changed: true });
});

/** The last 20 ticks for parents in Meer > Wandscherm (card title and kid name joined at read time). */
app.get("/wall/ticks", async (c) => {
  const rows = await c.get("db").prepare(
    "SELECT t.id AS id, t.done AS done, t.at AS at, c.title AS title, k.name AS kid FROM wall_ticks t LEFT JOIN cards c ON c.id = t.card_id LEFT JOIN kids k ON k.id = c.kid_id ORDER BY t.at DESC, t.rowid DESC LIMIT 20",
  ).all<{ id: string; done: number; at: string; title: string | null; kid: string | null }>();
  return c.json({ ticks: rows.results.map((r) => ({ id: r.id, done: r.done === 1, at: r.at, title: r.title, kid: r.kid })) });
});

export const feature: Feature = { routes: { app, wall }, guards: { wall: wallGuard } };
