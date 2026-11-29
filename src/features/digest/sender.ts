// Mail sender port (HC-13). The stand-in records to the shared outbox; the real Gmail adapter is parked until
// credentials exist (ADR 0004). Recipients are restricted to the configured parents (ADR 0003).
import type { Env } from "../../env";
import { standinAdaptersInProduction } from "../../env";
import { parseParents } from "../auth/allowlist";

export interface OutMail { to: string; subject: string; text: string; html: string }
export interface MailSender { send(mail: OutMail): Promise<void> }
export type Outbox = { sent: { to: string; subject: string }[] };

function guard(allowed: string[], to: string) {
  if (!allowed.includes(to.trim().toLowerCase())) throw new Error("digest: recipient not in PARENTS config");
}

export function standinSender(outbox: Outbox, allowed: string[]): MailSender {
  return {
    async send(mail) {
      guard(allowed, mail.to);
      outbox.sent.push(mail);
    },
  };
}

/** Skeleton: real sending needs the assistant account's refresh token; never selected without secrets. */
export function googleSender(env: Env, allowed: string[]): MailSender {
  return {
    async send(mail) {
      guard(allowed, mail.to);
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_ASSISTANT_REFRESH_TOKEN) throw new Error("digest: google sender not configured");
      throw new Error("digest: google sender parked (no credentials)");
    },
  };
}

export const standinOutbox: Outbox = { sent: [] };

export function selectSender(env: Env, outbox: Outbox = standinOutbox): MailSender {
  const allowed = parseParents(env.PARENTS).map((p) => p.email);
  if (env.ADAPTERS === "google" && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_ASSISTANT_REFRESH_TOKEN) return googleSender(env, allowed);
  if (standinAdaptersInProduction(env)) throw new Error("digest: stand-in sender refuses to run in production");
  return standinSender(outbox, allowed);
}
