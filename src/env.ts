// All Worker bindings and secrets in one place (ADR 0004). Secrets come only from the environment, never from code.
import type { Db } from "./platform/db";

export interface Env {
  DB: Db;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  ENVIRONMENT?: string; // "production" | "development" | "test"
  ADAPTERS?: string; // "standin" | "google"
  AUTH_PROVIDER?: string; // "standin" | "google"
  PARENTS?: string; // JSON [{email, owner}]
  SENDER_ALLOWLIST?: string;
  AUTOMATION_TOKEN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_ASSISTANT_REFRESH_TOKEN?: string;
  WORK_EMAIL_DAN?: string;
  APP_URL?: string;
  OFFICE_HOURS?: string; // default 08:30-17:30
}

export const DEFAULT_OFFICE_HOURS = "08:30-17:30";

/** ADR 0003 T15: stand-ins must never serve production traffic. */
export function standinInProduction(env: Env): boolean {
  return env.ENVIRONMENT === "production" && (env.ADAPTERS === "standin" || env.AUTH_PROVIDER === "standin");
}
