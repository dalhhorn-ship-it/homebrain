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
export interface Job { name: string; run(ctx: JobContext): Promise<void> }

/** Offline stand-in adapters shared between createTestApp and the feature's own adapters. */
export interface Standins {
  auth: { signedInAs: string | null };
  calendar: { events: unknown[] };
  outbox: { sent: { to: string; subject: string }[] };
}

export interface Feature {
  routes?: {
    public?: Routes; // mounted at /auth
    app?: Routes; // mounted at /api/app (parent session)
    automation?: Routes; // mounted at /api/automation/v1 (bearer token)
    wall?: Routes; // mounted at /api/wall (wall token)
  };
  jobs?: Job[];
  /** Zone guards: HC-4 supplies `app`, HC-15 supplies `wall`. Until then those zones deny by default. */
  guards?: { app?: MiddlewareHandler<AppEnv>; wall?: MiddlewareHandler<AppEnv> };
  calendarTargets?: unknown;
  /** Stand-in objects createTestApp uses as defaults, so tests drive the same object the feature's adapter reads. */
  standins?: Partial<Standins>;
}

export interface FeatureUi { tabsSections?: unknown; meerSections?: unknown; pages?: unknown }
