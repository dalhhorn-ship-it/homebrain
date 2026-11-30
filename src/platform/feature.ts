// Contract each src/features/<name>/server.ts exports as `feature` (and ui/index.tsx as `ui`).
import type { Hono, MiddlewareHandler } from "hono";
import type { Env } from "../env";
import type { Clock } from "./clock";
import type { Db } from "./db";
import type { Logger } from "./logger";

export interface AppVars { db: Db; clock: Clock; env: Env; log: Logger }
export type AppEnv = { Variables: AppVars };
export type Routes = Hono<AppEnv>;

export interface JobContext { env: Env; db: Db; clock: Clock; log: Logger }
export interface Job {
  name: string;
  /** Minimum hours between runs; the scheduler (cron every 15 min) skips the job while a run report for it is younger. */
  minIntervalHours?: number;
  /** When set, only a successful ("ok") run counts for minIntervalHours; a failed run is retried after this many hours. */
  retryAfterHours?: number;
  run(ctx: JobContext): Promise<void>;
}

/** True when the job may run now: no interval, or no run report for it within the interval. With retryAfterHours, only an
 *  "ok" run counts for the interval, and any run (ok or failed) blocks for retryAfterHours, so a failure is retried soon. */
export async function jobDue(job: Job, db: Db, now: Date): Promise<boolean> {
  if (!job.minIntervalHours) return true;
  const ago = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const recent = (sql: string, h: number) => db.prepare(sql).bind(job.name, ago(h)).first();
  if (job.retryAfterHours === undefined) {
    return !(await recent("SELECT 1 FROM run_reports WHERE automation = ? AND started_at > ? LIMIT 1", job.minIntervalHours));
  }
  if (await recent("SELECT 1 FROM run_reports WHERE automation = ? AND started_at > ? AND status = 'ok' LIMIT 1", job.minIntervalHours)) return false;
  return !(await recent("SELECT 1 FROM run_reports WHERE automation = ? AND started_at > ? LIMIT 1", job.retryAfterHours));
}

/** Offline stand-in adapters shared between createTestApp and the feature's own adapters. */
export interface Standins {
  auth: { signedInAs: string | null };
  calendar: { events: unknown[] };
  outbox: { sent: { to: string; subject: string }[] };
}

/** An outbox item as seen by features that react to its outcome (ADR 0007). */
export interface DeliveryItem {
  id: string; op: "event.create" | "event.update" | "event.cancel" | "mail.send"; target: string; itemKey: string; idemKey: string;
  state: "done" | "gone" | "failed" | "uncertain" | "expired"; externalId: string | null; code: string | null; payload: unknown;
}

export interface Feature {
  routes?: {
    public?: Routes; // mounted at /auth
    app?: Routes; // mounted at /api/app (parent session)
    automation?: Routes; // mounted at /api/automation/v1 (bearer token)
    wall?: Routes; // mounted at /api/wall (wall token)
    delivery?: Routes; // mounted at /api/delivery/v1 (DELIVERY_TOKEN, ADR 0007)
  };
  /** Called when an outbox item settles (ack, lease expiry, expiry), so the owner of the plan can record the outcome. */
  onDeliverySettled?: (ctx: JobContext, item: DeliveryItem) => Promise<void>;
  jobs?: Job[];
  /** Zone guards: HC-4 supplies `app`, HC-15 supplies `wall`. Until then those zones deny by default. */
  guards?: { app?: MiddlewareHandler<AppEnv>; wall?: MiddlewareHandler<AppEnv> };
  calendarTargets?: unknown;
  /** Stand-in objects createTestApp uses as defaults, so tests drive the same object the feature's adapter reads. */
  standins?: Partial<Standins>;
}

export interface FeatureUi { tabsSections?: unknown; meerSections?: unknown; pages?: unknown }
