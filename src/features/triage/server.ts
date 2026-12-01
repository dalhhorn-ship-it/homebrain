// Automation zone (/api/automation/v1, bearer token): the only door the scheduled Claude run may use.
// No endpoint returns family data: responses carry counts, ids and outcomes only (ADR 0003).
import { Hono, type Context } from "hono";
import { z } from "zod";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import type { AppEnv, Feature } from "../../platform/feature";
import { channelAllows, loadChannelSettings } from "../../core/channels";
import { topUpPractice } from "./domain/practice-topup";
import { finishRun, skippedText, MAX_BODY_BYTES, recordError, startRun, submitMail } from "./domain/triage";
import { createProcessedStore } from "./store";

const auto = new Hono<AppEnv>();

// Cap by real bytes of the body (Content-Length is only an early hint). Cloudflare also caps request bodies at the platform level.
async function body(c: Context<AppEnv>): Promise<unknown> {
  if (Number(c.req.header("Content-Length") ?? 0) > MAX_BODY_BYTES) return undefined;
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_BODY_BYTES) return undefined;
  try { return JSON.parse(new TextDecoder().decode(buf)); } catch { return undefined; }
}
const bad = (c: Context<AppEnv>, message = "invalid") => c.json({ error: "invalid", message }, 400);
const ctx = (c: Context<AppEnv>) => {
  const store = createStore(c.get("db"), c.get("clock"));
  return { db: c.get("db"), store, processed: createProcessedStore(c.get("db")), clock: c.get("clock"), allowlist: c.get("env").SENDER_ALLOWLIST, driveOwner: c.get("env").DRIVE_DROP_OWNER };
};

const startSchema = z.object({ automation: z.enum(["triage", "backfill"]) }).strict();
auto.post("/runs", async (c) => {
  const p = startSchema.safeParse(await body(c));
  if (!p.success) return bad(c);
  return c.json(await startRun(ctx(c).store, p.data.automation), 201);
});

const checkSchema = z.object({ messageIds: z.array(z.string().min(1).max(300)).max(200) }).strict();
auto.post("/processed-check", async (c) => {
  const p = checkSchema.safeParse(await body(c));
  if (!p.success) return bad(c);
  return c.json({ processed: await ctx(c).processed.processedIds(p.data.messageIds) });
});

auto.post("/runs/:runId/mails", async (c) => {
  const r = await submitMail(ctx(c), c.req.param("runId"), await body(c));
  if (r.kind === "invalid") return bad(c, r.message);
  if (r.kind === "no_run") return c.json({ error: "not_found" }, 404);
  if (r.kind === "limit") return c.json({ error: "limit_reached" }, 409);
  const { summary: _omit, ...out } = r.body; // never echo summary text back
  return c.json(out);
});

const errorSchema = z.object({ messageId: z.string().min(1).max(300), code: z.string().regex(/^[a-z0-9_]{1,40}$/) }).strict();
auto.post("/runs/:runId/errors", async (c) => {
  const p = errorSchema.safeParse(await body(c));
  if (!p.success) return bad(c);
  return (await recordError(ctx(c).store, c.req.param("runId"), p.data.messageId, p.data.code))
    ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});

const finishSchema = z.object({
  tokensIn: z.number().int().min(0).max(1e9), tokensOut: z.number().int().min(0).max(1e9), leftOver: z.number().int().min(0).max(100000),
}).strict();
auto.post("/runs/:runId/finish", async (c) => {
  const p = finishSchema.safeParse(await body(c));
  if (!p.success) return bad(c);
  const { store, clock } = ctx(c);
  const run = await finishRun(store, clock, c.req.param("runId"), p.data);
  return run ? c.json({ status: run.status, counts: run.counts, ...(run.counts.skippedBySetting ? { skippedNote: skippedText(run.counts.skippedBySetting) } : {}) }) : c.json({ error: "not_found" }, 404);
});

// HC-36 one-off: top up future tests to three practice moments. Dry run unless {"apply": true}; run only on the owner's explicit yes.
const topUpSchema = z.object({ apply: z.boolean().default(false) }).strict();
auto.post("/practice-topup", async (c) => {
  const p = topUpSchema.safeParse(await body(c));
  if (!p.success) return bad(c);
  const { store, clock } = ctx(c);
  return c.json(await topUpPractice(store, todayLocal(clock), p.data.apply, channelAllows(await loadChannelSettings(c.get("db")), "kanban", "oefenen")));
});

export const feature: Feature = { routes: { automation: auto } };
