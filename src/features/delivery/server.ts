// Delivery zone (/api/delivery/v1, DELIVERY_TOKEN; ADR 0007): the only door the delivery run may use. The app decides every
// outbound action; the run claims what is listed, performs it through its connectors and acks with an echo of where it went.
import { Hono, type Context } from "hono";
import { z } from "zod";
import { activeParents } from "../../core/parents";
import { createStore } from "../../core/store";
import { paused } from "../../env";
import type { AppEnv, Feature } from "../../platform/feature";
import { readJsonStreamed } from "../../platform/body";
import { echoMatches, echoProvided } from "./domain/echo";
import { createOutbox, type Op } from "./domain/outbox";
import { isQuietKind } from "../invites/domain/targets";
import { isHalted, tripHalt } from "./halt";
import { notifySettled, sweepAndNotify } from "./hooks";

const MAX_BODY_BYTES = 64_000;
async function body(c: Context<AppEnv>): Promise<unknown> {
  return (await readJsonStreamed(c.req.raw, MAX_BODY_BYTES)) ?? undefined; // BodyTooLarge propagates: app.onError answers 413
}
const bad = (c: Context<AppEnv>) => c.json({ error: "invalid" }, 400);
const jobCtx = (c: Context<AppEnv>) => ({ env: c.get("env"), db: c.get("db"), clock: c.get("clock"), log: c.get("log") });

const codeRe = /^[a-z0-9_]{1,40}$/;
const claimSchema = z.object({ limit: z.number().int().min(1).max(20).default(20) }).strict();
const echoSchema = z.object({
  calendarKey: z.string().max(100).optional(), to: z.string().max(320).optional(),
  attendees: z.array(z.union([z.string().max(320), z.object({ email: z.string().max(320) }).passthrough()])).max(20).optional(),
});
const ackSchema = z.object({
  idemKey: z.string().min(1).max(100), result: z.enum(["done", "gone", "failed"]), externalId: z.string().min(1).max(300).optional(),
  code: z.string().regex(codeRe).optional(), echo: echoSchema.default({}),
}).strict();
const finishSchema = z.object({
  tokensIn: z.number().int().min(0).max(1e9), tokensOut: z.number().int().min(0).max(1e9),
  counts: z.record(z.string().regex(/^[A-Za-z0-9_]{1,40}$/), z.number().int().min(0).max(1e6)).refine((o) => Object.keys(o).length <= 30),
}).strict();

const delivery = new Hono<AppEnv>();

delivery.post("/outbox/claim", async (c) => {
  const p = claimSchema.safeParse((await body(c)) ?? {});
  if (!p.success) return bad(c);
  const ctx = jobCtx(c);
  await sweepAndNotify(ctx);
  const ops: Op[] = [];
  if (!paused(ctx.env, "delivery") && !(await isHalted(ctx.db))) {
    if (!paused(ctx.env, "invites")) ops.push("event.create", "event.update", "event.cancel");
    ops.push("mail.send"); // each mail kind has its own switch, applied as a target filter (ADR 0016)
  }
  // HC-46: serve only what active parents may still get. Unreadable parents settings: claim nothing (fail closed).
  let active: Set<string> | null = null;
  try { active = new Set((await activeParents(ctx.db, ctx.env)).map((p) => p.email.toLowerCase())); } catch { ctx.log.error("delivery_parents_unreadable", { code: "parents" }); }
  if (!active) return c.json({ leaseSeconds: 900, items: [] });
  const hideMail = [...(paused(ctx.env, "digest") ? ["digest:"] : []), ...(paused(ctx.env, "weekmail") ? ["weekmail:"] : [])];
  const rows = await createOutbox(ctx.db, ctx.clock).claim(p.data.limit, ops, hideMail);
  const outbox = createOutbox(ctx.db, ctx.clock);
  const items: { id: string; op: string; idemKey: string; payload: unknown }[] = [];
  for (const r of rows) {
    const payload = JSON.parse(r.payload) as Record<string, unknown>;
    if (r.op === "mail.send") {
      if (!active.has(String(payload.to ?? "").trim().toLowerCase())) { await outbox.cancel(r.id, "parent_inactive"); continue; }
    } else if (Array.isArray(payload.attendees)) {
      // Quiet kinds (holiday, study_day): never attendees, never a notification, also for items queued before this rule.
      const kind = payload.calendarKey === "family" ? (await ctx.db.prepare("SELECT kind FROM dates WHERE id = ?").bind(r.item_key).first<{ kind: string }>())?.kind : undefined;
      // The Date may be hard-deleted by now: an earlier item of the same event that was quiet also counts.
      const wasQuiet = payload.notify === false || isQuietKind(kind) || !!(await ctx.db.prepare("SELECT 1 AS x FROM deliveries WHERE target = ? AND item_key = ? AND payload LIKE '%\"notify\":false%' LIMIT 1").bind(r.target, r.item_key).first());
      if (wasQuiet) {
        if (payload.attendees.length > 0 || payload.notify !== false) { payload.attendees = []; payload.notify = false; await outbox.rewritePayload(r.id, payload); }
        items.push({ id: r.id, op: r.op, idemKey: r.idem_key, payload });
        continue;
      }
      const work = (ctx.env.WORK_EMAIL_DAN ?? "").trim().toLowerCase();
      const keep = payload.attendees.filter((a) => { const e = String(typeof a === "string" ? a : (a as { email?: unknown } | null)?.email ?? "").trim().toLowerCase(); return active.has(e) || (!!work && e === work); });
      if (keep.length !== payload.attendees.length) { payload.attendees = keep; await outbox.rewritePayload(r.id, payload); }
    }
    items.push({ id: r.id, op: r.op, idemKey: r.idem_key, payload });
  }
  return c.json({ leaseSeconds: 900, items });
});

delivery.post("/outbox/:id/ack", async (c) => {
  const p = ackSchema.safeParse(await body(c));
  if (!p.success) return bad(c);
  const ctx = jobCtx(c);
  const outbox = createOutbox(ctx.db, ctx.clock);
  const row = await outbox.get(c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  if (row.idem_key !== p.data.idemKey) return c.json({ error: "idem_mismatch" }, 409);
  if (row.state === "superseded") return c.json({ error: "superseded" }, 409);
  if (row.state === "done" || row.state === "gone" || row.state === "failed") return c.json({ ok: true, state: row.state }); // acking twice is a no-op
  if (row.state === "pending") return c.json({ error: "not_claimed" }, 409); // only a claimed item can be acked (a late ack after lease expiry may still settle uncertain/expired mail)
  const a = p.data;
  const payload = JSON.parse(row.payload);
  // A done/gone ack must say where it went; a failed ack may omit that, but if it says, it must be right.
  if ((a.result !== "failed" || echoProvided(a.echo)) && !echoMatches(row.op, payload, a.echo)) {
    await outbox.recordCode(row.id, "echo_mismatch");
    await tripHalt(ctx.db, ctx.clock, createStore(ctx.db, ctx.clock));
    ctx.log.error("delivery_echo_mismatch", { code: "T19", id: row.id });
    return c.json({ error: "echo_mismatch" }, 422);
  }
  if (a.result === "done" && !a.externalId && row.op === "event.create") return bad(c);
  const done = await outbox.settle(row, { result: a.result, externalId: a.externalId ?? (typeof payload.externalId === "string" ? payload.externalId : undefined), code: a.code });
  if (done) await notifySettled(ctx, [done]);
  return c.json({ ok: true });
});

delivery.post("/finish", async (c) => {
  const p = finishSchema.safeParse(await body(c));
  if (!p.success) return bad(c);
  const { db, clock } = jobCtx(c);
  const store = createStore(db, clock);
  const last = (await store.listRunReports()).filter((r) => r.automation === "delivery" && r.finished_at).map((r) => r.finished_at!).sort().at(-1);
  const errors = await createOutbox(db, clock).errorsSince(last ?? "1970-01-01T00:00:00.000Z");
  const k = p.data.counts;
  const bad_ = errors.length > 0 || (k.errors ?? 0) > 0 || (k.refused ?? 0) > 0;
  const now = clock.now().toISOString();
  const r = await store.createRunReport({ automation: "delivery", startedAt: now });
  await store.updateRunReport(r.id, { finishedAt: now, status: bad_ ? "partial" : "ok", counts: k, errors, tokensIn: p.data.tokensIn, tokensOut: p.data.tokensOut });
  return c.json({ ok: true, status: bad_ ? "partial" : "ok" });
});

// Parent view (app zone): what is waiting, and what needs a look (uncertain, expired, failed). No payload content.
const app = new Hono<AppEnv>();
app.get("/delivery", async (c) => {
  const { db, clock } = jobCtx(c);
  const outbox = createOutbox(db, clock);
  return c.json({ counts: await outbox.counts(), attention: await outbox.attention(), halted: await isHalted(db) });
});

export const feature: Feature = { routes: { delivery, app } };
