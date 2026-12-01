// Sunday digest job (HC-13): every 15 min tick, queues the digest at Sunday 07:xx Amsterdam, once per parent per week.
// Since ADR 0007 the job writes one mail item per parent to the outbox; the delivery run sends it, and the ack records digests_sent.
import { paused, type Env } from "../../env";
import { channelAllows, loadChannelSettings } from "../../core/channels";
import type { SummaryRow } from "../../core/model";
import { createStore } from "../../core/store";
import { addDays, type Clock } from "../../platform/clock";
import type { Db } from "../../platform/db";
import type { DeliveryItem, Feature, Job } from "../../platform/feature";
import { createOutbox, PayloadError } from "../delivery/domain/outbox";
import { sweepAndNotify } from "../delivery/hooks";
import { activeParents } from "../../core/parents";
import type { Me } from "../views/domain/views";
import { labelOf } from "../runs/domain/runs";
import { weeklyRunSummary } from "../runs/summary";
import { buildDigest, digestSlot, type RunLine } from "./domain/digest";
import { standinOutbox } from "./sender";

const DAY = 86_400_000;

/** Only an https URL is linked from the mail; anything else (http, javascript:, junk) gives "" = no links, no button. */
export function safeAppUrl(raw: string | undefined): string {
  if (!raw) return "";
  try { const u = new URL(raw.trim()); return u.protocol === "https:" ? u.origin + u.pathname.replace(/\/+$/, "") : ""; } catch { return ""; }
}

/** Returns the number of digests queued. Throws a clear error when the parent config is unusable. */
export async function runDigest(ctx: { env: Env; db: Db; clock: Clock }): Promise<number> {
  if (paused(ctx.env, "digest")) return 0; // kill switch (PAUSED): stop enqueueing
  const slot = digestSlot(ctx.clock.now());
  if (!slot) return 0;
  let parents;
  try { parents = await activeParents(ctx.db, ctx.env); } catch (e) { throw new Error(`digest: ${e instanceof Error ? e.message : "parents unreadable"}`); }
  if (parents.length === 0) return 0; // no active parent: nothing is sent (HC-46)
  await sweepAndNotify({ ...ctx, log: { info() {}, error() {} } });
  const outbox = createOutbox(ctx.db, ctx.clock);
  const store = createStore(ctx.db, ctx.clock);
  const week = addDays(slot, 1);
  const sent = new Set((await ctx.db.prepare("SELECT recipient FROM digests_sent WHERE week_start = ?").bind(week).all<{ recipient: string }>()).results.map((r) => r.recipient));
  const target = `digest:${week}`;
  // At-most-once: anything but a failed item (pending, claimed, done, uncertain, expired) blocks another one for this parent and week.
  const todo: typeof parents = [];
  for (const p of parents) {
    if (sent.has(p.email)) continue;
    const last = await outbox.latest(target, p.email);
    if (!last || last.state === "failed") todo.push(p);
  }
  if (todo.length === 0) return 0;

  const report = await store.createRunReport({ automation: "digest" });
  const errors: string[] = [];
  let n = 0;
  try {
  const now = ctx.clock.now();
  // Window starts at the previous week's digest, so a retrying parent sees the same newsletters as the first.
  const last = await ctx.db.prepare("SELECT MAX(sent_at) AS t FROM digests_sent WHERE week_start < ?").bind(week).first<{ t: string | null }>();
  const since = last?.t ?? new Date(now.getTime() - 7 * DAY).toISOString();
  const [cards, dates, summaries, review, reports, lines] = await Promise.all([
    store.listCards(), store.listDates(),
    ctx.db.prepare("SELECT * FROM summaries WHERE created_at > ? ORDER BY created_at, id").bind(since).all<SummaryRow>(),
    store.listReviewItems("open"), store.listRunReports(), weeklyRunSummary(store, ctx.clock, 7),
  ]);
  const from = now.getTime() - 7 * DAY;
  const recent = reports.filter((r) => Date.parse(r.started_at) >= from);
  const runs: RunLine[] = lines.map((line) => {
    const rs = recent.filter((r) => line.startsWith(`${labelOf(r.automation)}:`));
    const bad = rs.filter((r) => r.status === "error" || r.errors.length);
    return {
      line, failed: bad.length > 0, tokens: rs.reduce((t, r) => t + r.tokens_in + r.tokens_out, 0),
      errorSummary: bad.length ? `${bad.reduce((t, r) => t + Math.max(1, r.errors.length), 0)} fout(en), zie Automatisering` : undefined,
    };
  });

  const settings = await loadChannelSettings(ctx.db); // HC-38: the digest follows Weekmail alone
  const allow = (row: Parameters<typeof channelAllows>[2]) => channelAllows(settings, "weekmail", row);
  const appUrl = safeAppUrl(ctx.env.APP_URL);
  if (ctx.env.APP_URL && !appUrl) errors.push("digest:app_url_not_https"); // mail goes out without links
  for (const p of todo) {
    const d = buildDigest({ me: p.owner as Me, slotDate: slot, cards, dates, summaries: summaries.results, reviewOpen: review.length, runs, appUrl, allow });
    try {
      const q = await outbox.enqueue({ op: "mail.send", target, itemKey: p.email, payload: () => ({ to: p.email, subject: d.subject, text: d.text, html: d.html }) });
      if (q.kind === "queued") n++;
    } catch (e) {
      errors.push(`${p.owner}:${e instanceof PayloadError ? "too_large" : "send_failed"}`); // retried on the next tick within the hour
    }
  }
  } catch (e) {
    errors.push("digest:build_failed");
    throw e;
  } finally {
    await store.updateRunReport(report.id, { finishedAt: ctx.clock.now().toISOString(), status: errors.length ? "error" : "ok", counts: { queued: n }, errors });
  }
  return n;
}

/** The ack of a digest mail is what makes it "sent" (digests_sent); uncertain and expired items are never resent. */
async function onSettled(ctx: { db: Db; clock: Clock }, item: DeliveryItem): Promise<void> {
  if (item.op !== "mail.send" || !item.target.startsWith("digest:") || item.state !== "done") return;
  await ctx.db.prepare("INSERT OR IGNORE INTO digests_sent (week_start, recipient, sent_at) VALUES (?, ?, ?)").bind(item.target.slice("digest:".length), item.itemKey, ctx.clock.now().toISOString()).run();
}

const job: Job = { name: "sunday-digest", run: async ({ env, db, clock }) => { await runDigest({ env, db, clock }); } };

export const feature: Feature = { jobs: [job], standins: { outbox: standinOutbox }, onDeliverySettled: onSettled };
