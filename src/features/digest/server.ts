// Sunday digest job (HC-13): every 15 min tick, sends at Sunday 19:xx Amsterdam, once per parent per week.
import type { Env } from "../../env";
import type { SummaryRow } from "../../core/model";
import { createStore } from "../../core/store";
import { addDays, type Clock } from "../../platform/clock";
import type { Db } from "../../platform/db";
import type { Feature, Job } from "../../platform/feature";
import { parseParents } from "../auth/allowlist";
import { labelOf } from "../runs/domain/runs";
import { weeklyRunSummary } from "../runs/summary";
import { buildDigest, digestSlot, type RunLine } from "./domain/digest";
import { selectSender, standinOutbox, type MailSender } from "./sender";

const DAY = 86_400_000;

/** Returns the number of digests sent. Throws a clear error when the parent config is unusable. */
export async function runDigest(ctx: { env: Env; db: Db; clock: Clock }, sender?: MailSender): Promise<number> {
  const slot = digestSlot(ctx.clock.now());
  if (!slot) return 0;
  const parents = parseParents(ctx.env.PARENTS);
  if (parents.length === 0) throw new Error("digest: PARENTS config missing or invalid, refusing to send");
  const mail = sender ?? selectSender(ctx.env);
  const store = createStore(ctx.db, ctx.clock);
  const week = addDays(slot, 1);
  const sent = new Set((await ctx.db.prepare("SELECT recipient FROM digests_sent WHERE week_start = ?").bind(week).all<{ recipient: string }>()).results.map((r) => r.recipient));
  const todo = parents.filter((p) => !sent.has(p.email));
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

  for (const p of todo) {
    const d = buildDigest({ me: p.owner, slotDate: slot, cards, dates, summaries: summaries.results, reviewOpen: review.length, runs, appUrl: ctx.env.APP_URL ?? "" });
    try {
      await mail.send({ to: p.email, ...d });
      await ctx.db.prepare("INSERT OR IGNORE INTO digests_sent (week_start, recipient, sent_at) VALUES (?, ?, ?)").bind(week, p.email, now.toISOString()).run();
      n++;
    } catch {
      errors.push(`${p.owner}:send_failed`); // retried on the next tick within the hour
    }
  }
  } catch (e) {
    errors.push("digest:build_failed");
    throw e;
  } finally {
    await store.updateRunReport(report.id, { finishedAt: ctx.clock.now().toISOString(), status: errors.length ? "error" : "ok", counts: { sent: n }, errors });
  }
  return n;
}

const job: Job = { name: "sunday-digest", run: async ({ env, db, clock }) => { await runDigest({ env, db, clock }); } };

export const feature: Feature = { jobs: [job], standins: { outbox: standinOutbox } };
