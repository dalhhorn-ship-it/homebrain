// Sessions: random 256-bit id in a cookie, only its SHA-256 in D1, 30-day expiry (ADR 0003 T6).
import type { Db } from "../../platform/db";
import type { Parent } from "./allowlist";

export const SESSION_DAYS = 30;

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function randomToken(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function digest(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

export async function sha256Hex(s: string): Promise<string> {
  return [...(await digest(s))].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function pkceChallenge(verifier: string): Promise<string> {
  return b64url(await digest(verifier));
}

export async function createSession(db: Db, parent: Parent, now: Date): Promise<string> {
  const id = randomToken();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now.toISOString()).run();
  await db.prepare("INSERT INTO sessions (id_hash, email, owner, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256Hex(id), parent.email, parent.owner, now.toISOString(), expires.toISOString()).run();
  return id;
}

export async function lookupSession(db: Db, id: string, now: Date): Promise<{ email: string; owner: string } | null> {
  return db.prepare("SELECT email, owner FROM sessions WHERE id_hash = ? AND expires_at > ?")
    .bind(await sha256Hex(id), now.toISOString()).first<{ email: string; owner: string }>();
}

export async function deleteSession(db: Db, id: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(await sha256Hex(id)).run();
}
