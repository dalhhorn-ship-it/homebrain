// All Worker bindings and secrets in one place (ADR 0004). Secrets come only from the environment, never from code.
import type { Db } from "./platform/db";

export interface Env {
  DB: Db;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  ENVIRONMENT?: string; // "production" | "development" | "test"
  ADAPTERS?: string; // "standin" | "google"
  AUTH_PROVIDER?: string; // "access" | "standin" ("google" is retired, kept unused)
  ACCESS_TEAM_DOMAIN?: string; // Cloudflare Access team domain, e.g. team.cloudflareaccess.com
  ACCESS_AUD?: string; // Access application AUD tag
  PARENTS?: string; // JSON [{email, owner}]
  SENDER_ALLOWLIST?: string;
  DRIVE_DROP_OWNER?: string; // HC-32: owner of the Social Schools Drive-drop card, "Dan" (default) or "Partner"
  AUTOMATION_TOKEN?: string;
  DELIVERY_TOKEN?: string; // ADR 0007: bearer for /api/delivery/v1 only, separate from AUTOMATION_TOKEN
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_ASSISTANT_REFRESH_TOKEN?: string;
  WORK_EMAIL_DAN?: string;
  APP_URL?: string;
  OFFICE_HOURS?: string; // default 08:30-17:30
  PAUSED?: string; // kill switches, comma-separated: invites, digest, ingest, wall, delivery (HC-16 rollback plan, ADR 0007)
}

export const DEFAULT_OFFICE_HOURS = "08:30-17:30";

/** ADR 0003 T15: stand-ins must never serve production traffic. Fails closed (TD-003): only an explicit
 * "development"/"test" ENVIRONMENT may use stand-ins; unset or unknown ENVIRONMENT is treated as production. */
export function standinInProduction(env: Env): boolean {
  if (env.ENVIRONMENT === "development" || env.ENVIRONMENT === "test") return false;
  if (env.AUTH_PROVIDER === "access") return false; // real sign-in; delivery goes through the outbox (ADR 0007)
  return env.ADAPTERS !== "google" || env.AUTH_PROVIDER !== "google";
}

/** T15 for adapters (calendar, mail sender), separate from sign-in: in production only ADAPTERS=google is allowed, so a stand-in
 * adapter or sender is refused even when sign-in is real (AUTH_PROVIDER=access). Kept as TD-023 reads: production sets ADAPTERS=google. */
export function standinAdaptersInProduction(env: Env): boolean {
  if (env.ENVIRONMENT === "development" || env.ENVIRONMENT === "test") return false;
  return env.ADAPTERS !== "google";
}

/** Kill switches (HC-16 rollback plan). PAUSED="invites,digest,weekmail,ingest,wall" stops those parts without deleting secrets:
 * invites = calendar publisher job, digest = Sunday digest job, weekmail = Saturday week mail job (ADR 0016; digest and weekmail
 * stop only their own mail, also in the outbox claim), ingest = the whole automation API (503), wall = wall API (503),
 * delivery = the outbox serves nothing (claim returns an empty list; acks are still accepted so in-flight items settle). */
export const SWITCHES = ["invites", "digest", "weekmail", "ingest", "wall", "delivery"] as const;
export type Switch = (typeof SWITCHES)[number];
const JOB_SWITCH: Record<string, Switch> = { invites: "invites", "sunday-digest": "digest", weekmail: "weekmail" };

export function paused(env: Env, what: Switch): boolean {
  return (env.PAUSED ?? "").split(",").map((s) => s.trim().toLowerCase()).includes(what);
}
export function jobPaused(env: Env, jobName: string): boolean {
  const sw = JOB_SWITCH[jobName];
  return !!sw && paused(env, sw);
}
