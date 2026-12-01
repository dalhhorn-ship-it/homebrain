// Outbox repository (ADR 0007): enqueue, coalesce, claim and lease, settle, sweep. Pure SQL over `deliveries`; no HTTP, no features.
import type { Clock } from "../../../platform/clock";
import type { Db } from "../../../platform/db";
import type { DeliveryItem } from "../../../platform/feature";

export const LEASE_SECONDS = 900;
export const MAX_ATTEMPTS = 3;
export const MAIL_EXPIRY_MS = 24 * 3_600_000;
export const MAX_MAIL_BYTES = 96 * 1024; // payload holds text + html; Gmail clips a message at ~102 KB
export const MAX_CLAIM = 20;

export type Op = DeliveryItem["op"];
export type State = "pending" | "claimed" | "done" | "gone" | "failed" | "uncertain" | "expired" | "superseded";
export interface Row {
  id: string; op: Op; target: string; item_key: string; idem_key: string; payload: string; state: State; attempts: number;
  lease_until: string | null; external_id: string | null; code: string | null; created_at: string; updated_at: string;
}
/** Codes a run may give when it refused BEFORE calling the send tool; any other failed mail ack may have sent (at-most-once). */
export const PRE_SEND_CODES = new Set(["not_allowlisted", "config_missing"]);
export class PayloadError extends Error {}

const toItem = (r: Row, state: DeliveryItem["state"]): DeliveryItem => ({
  id: r.id, op: r.op, target: r.target, itemKey: r.item_key, idemKey: r.idem_key, state, externalId: r.external_id, code: r.code, payload: JSON.parse(r.payload),
});
const isSettled = (s: State): s is DeliveryItem["state"] => s === "done" || s === "gone" || s === "failed" || s === "uncertain" || s === "expired";

export function createOutbox(db: Db, clock: Clock) {
  const now = () => clock.now().toISOString();
  const get = (id: string) => db.prepare("SELECT * FROM deliveries WHERE id = ?").bind(id).first<Row>();
  const set = (id: string, f: { state: State; leaseUntil?: string | null; externalId?: string | null; code?: string | null; attempts?: number }) =>
    db.prepare(
      "UPDATE deliveries SET state = ?, lease_until = ?, external_id = COALESCE(?, external_id), code = CASE WHEN ? = 1 THEN ? ELSE code END, attempts = COALESCE(?, attempts), updated_at = ? WHERE id = ?",
    ).bind(f.state, f.leaseUntil ?? null, f.externalId ?? null, f.code === undefined ? 0 : 1, f.code ?? null, f.attempts ?? null, now(), id).run();

  return {
    get,

    /** The open (pending or claimed) item for a plan item, if any. */
    open: (target: string, itemKey: string) =>
      db.prepare("SELECT * FROM deliveries WHERE target = ? AND item_key = ? AND state IN ('pending', 'claimed')").bind(target, itemKey).first<Row>(),

    /** Latest item for a plan item in any state except superseded (the digest job uses it for at-most-once). */
    latest: (target: string, itemKey: string) =>
      db.prepare("SELECT * FROM deliveries WHERE target = ? AND item_key = ? AND state != 'superseded' ORDER BY created_at DESC, rowid DESC").bind(target, itemKey).first<Row>(),

    /**
     * Adds an item. A pending item for the same (target, item_key) is replaced (marked superseded). A claimed item is in flight,
     * so nothing is added ("deferred") and the planner tries again on its next run.
     */
    async enqueue(i: { op: Op; target: string; itemKey: string; payload: (idemKey: string) => unknown }): Promise<{ kind: "queued"; id: string; idemKey: string } | { kind: "deferred" }> {
      const cur = await db.prepare("SELECT * FROM deliveries WHERE target = ? AND item_key = ? AND state IN ('pending', 'claimed')").bind(i.target, i.itemKey).first<Row>();
      if (cur?.state === "claimed") return { kind: "deferred" };
      const idemKey = crypto.randomUUID();
      const payload = JSON.stringify(i.payload(idemKey));
      if (i.op === "mail.send" && new TextEncoder().encode(payload).length > MAX_MAIL_BYTES) throw new PayloadError("mail too large");
      if (cur) await set(cur.id, { state: "superseded" });
      const id = crypto.randomUUID();
      const t = now();
      await db.prepare(
        "INSERT INTO deliveries (id, op, target, item_key, idem_key, payload, state, attempts, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)",
      ).bind(id, i.op, i.target, i.itemKey, idemKey, payload, t, t).run();
      return { kind: "queued", id, idemKey };
    },

    /** Withdraws a pending item (the plan no longer wants it). Returns false when it is claimed, i.e. in flight. */
    async withdraw(target: string, itemKey: string): Promise<boolean> {
      const cur = await db.prepare("SELECT * FROM deliveries WHERE target = ? AND item_key = ? AND state IN ('pending', 'claimed')").bind(target, itemKey).first<Row>();
      if (!cur) return true;
      if (cur.state === "claimed") return false;
      await set(cur.id, { state: "superseded" });
      return true;
    },

    /**
     * Lease expiry and mail expiry. Events go back to pending (safe: the run finds its marker) and fail after MAX_ATTEMPTS; mail is
     * at-most-once, so a claimed digest without an ack becomes uncertain (never resent), and a digest pending for 24 h expires.
     * Returns the items that reached a state the owner of the plan must record.
     */
    async sweep(): Promise<DeliveryItem[]> {
      const t = now();
      const out: DeliveryItem[] = [];
      const stale = (await db.prepare("SELECT * FROM deliveries WHERE state = 'claimed' AND lease_until < ?").bind(t).all<Row>()).results;
      for (const r of stale) {
        if (r.op === "mail.send") { await set(r.id, { state: "uncertain", code: "no_ack" }); out.push(toItem({ ...r, code: "no_ack" }, "uncertain")); }
        else if (r.attempts >= MAX_ATTEMPTS) { await set(r.id, { state: "failed", code: "lease_expired" }); out.push(toItem({ ...r, code: "lease_expired" }, "failed")); }
        else await set(r.id, { state: "pending" });
      }
      const cutoff = new Date(clock.now().getTime() - MAIL_EXPIRY_MS).toISOString();
      const old = (await db.prepare("SELECT * FROM deliveries WHERE state = 'pending' AND op = 'mail.send' AND created_at < ?").bind(cutoff).all<Row>()).results;
      for (const r of old) { await set(r.id, { state: "expired", code: "expired" }); out.push(toItem({ ...r, code: "expired" }, "expired")); }
      return out;
    },

    /**
     * Pending items, oldest first, leased for LEASE_SECONDS. `ops` limits what may be served (kill switches). `hideMail` lists target
     * prefixes (e.g. "digest:") whose mail stays hidden: PAUSED=digest hides digest mail only, PAUSED=weekmail weekmail mail only.
     */
    async claim(limit: number, ops: Op[], hideMail: string[] = []): Promise<Row[]> {
      if (!ops.length) return [];
      const marks = ops.map(() => "?").join(",");
      const hide = hideMail.map(() => " AND NOT (op = 'mail.send' AND substr(target, 1, ?) = ?)").join("");
      const rows = (await db.prepare(`SELECT * FROM deliveries WHERE state = 'pending' AND op IN (${marks})${hide} ORDER BY created_at, rowid LIMIT ?`)
        .bind(...ops, ...hideMail.flatMap((p) => [p.length, p]), Math.min(Math.max(limit, 1), MAX_CLAIM)).all<Row>()).results;
      const lease = new Date(clock.now().getTime() + LEASE_SECONDS * 1000).toISOString();
      for (const r of rows) await set(r.id, { state: "claimed", leaseUntil: lease, attempts: r.attempts + 1 });
      return rows.map((r) => ({ ...r, state: "claimed" as const, attempts: r.attempts + 1, lease_until: lease }));
    },

    /**
     * Applies an ack the route has already validated (key, echo). Returns the item when it settled for good; null when it went back
     * to pending (event retry) or when the item had settled already (acking twice is a no-op).
     */
    async settle(r: Row, a: { result: "done" | "gone" | "failed"; externalId?: string; code?: string }): Promise<DeliveryItem | null> {
      if (r.state === "done" || r.state === "gone" || r.state === "failed") return null;
      if (a.result !== "failed") {
        await set(r.id, { state: a.result, externalId: a.externalId ?? null, code: null }); // a good ack clears an earlier error code
        return toItem({ ...r, external_id: a.externalId ?? r.external_id, code: null }, a.result);
      }
      const code = a.code ?? "failed";
      if (r.op === "mail.send" && !PRE_SEND_CODES.has(code)) { // the send may have gone out before the error: never resend
        await set(r.id, { state: "uncertain", code });
        return toItem({ ...r, code }, "uncertain");
      }
      const final = r.op === "mail.send" || code === "not_allowlisted" || r.attempts >= MAX_ATTEMPTS;
      await set(r.id, { state: final ? "failed" : "pending", code });
      return final ? toItem({ ...r, code }, "failed") : null;
    },

    /** HC-46: claim-time re-check. Drops the item for good (state superseded, code kept) because its recipient was switched off. */
    async cancel(id: string, code: string): Promise<void> { await set(id, { state: "superseded", code }); },
    /** HC-46: claim-time re-check. Stores the payload that is actually served, so the ack echo is compared with it. */
    async rewritePayload(id: string, payload: unknown): Promise<void> {
      await db.prepare("UPDATE deliveries SET payload = ?, updated_at = ? WHERE id = ?").bind(JSON.stringify(payload), now(), id).run();
    },

    async recordCode(id: string, code: string): Promise<void> {
      await db.prepare("UPDATE deliveries SET code = ?, updated_at = ? WHERE id = ?").bind(code, now(), id).run();
    },

    /** Codes of items that went wrong since `since`, for the run report. */
    async errorsSince(since: string): Promise<string[]> {
      const rows = (await db.prepare("SELECT id, code FROM deliveries WHERE code IS NOT NULL AND updated_at >= ? ORDER BY updated_at, rowid LIMIT 20").bind(since).all<{ id: string; code: string }>()).results;
      return rows.map((r) => `${r.id}:${r.code}`);
    },

    async counts(): Promise<Record<string, number>> {
      const rows = (await db.prepare("SELECT state, COUNT(*) AS n FROM deliveries GROUP BY state").all<{ state: string; n: number }>()).results;
      return Object.fromEntries(rows.map((r) => [r.state, r.n]));
    },

    /** Items a parent should look at: uncertain, expired, failed. No payload content. */
    async attention(): Promise<{ id: string; op: Op; target: string; state: State; code: string | null; createdAt: string }[]> {
      const rows = (await db.prepare("SELECT * FROM deliveries WHERE state IN ('uncertain', 'expired', 'failed') ORDER BY created_at DESC, rowid DESC LIMIT 20").all<Row>()).results;
      return rows.map((r) => ({ id: r.id, op: r.op, target: r.target, state: r.state, code: r.code, createdAt: r.created_at }));
    },

    isSettled,
  };
}
export type Outbox = ReturnType<typeof createOutbox>;
