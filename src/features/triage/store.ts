// processed_mail: idempotency marker per message id (migration 0006).
import type { Db } from "../../platform/db";

/** Atomic increments of run_reports.counts in a single UPDATE (no read-modify-write race). */
export async function bumpCounts(db: Db, runId: string, delta: Record<string, number>): Promise<void> {
  const keys = Object.keys(delta).filter((k) => /^[a-zA-Z]+$/.test(k));
  if (!keys.length) return;
  const sets = keys.map(() => "'$.' || ?, COALESCE(json_extract(counts, '$.' || ?), 0) + ?").join(", ");
  const binds = keys.flatMap((k) => [k, k, delta[k]!]);
  await db.prepare(`UPDATE run_reports SET counts = json_set(counts, ${sets}) WHERE id = ?`).bind(...binds, runId).run();
}

/** Takes one of the run's mail slots in a single conditional UPDATE: concurrent submits cannot pass the cap together. */
export async function claimMailSlot(db: Db, runId: string, cap: number): Promise<boolean> {
  const r = await db.prepare(
    `UPDATE run_reports SET counts = json_set(counts, '$.mails', COALESCE(json_extract(counts, '$.mails'), 0) + 1)
     WHERE id = ? AND status = 'running' AND COALESCE(json_extract(counts, '$.mails'), 0) < ?`,
  ).bind(runId, cap).run();
  return r.meta.changes === 1;
}
export async function releaseMailSlot(db: Db, runId: string): Promise<void> {
  await db.prepare(
    "UPDATE run_reports SET counts = json_set(counts, '$.mails', MAX(COALESCE(json_extract(counts, '$.mails'), 0) - 1, 0)) WHERE id = ?",
  ).bind(runId).run();
}
/** The summary an earlier, partly failed attempt at this mail already wrote (a retry must not add a second). */
export async function summaryIdForSource(db: Db, ref: string): Promise<string | null> {
  const r = await db.prepare("SELECT item_id FROM source_links WHERE item_type = 'summary' AND ref = ? LIMIT 1").bind(ref).first<{ item_id: string }>();
  return r?.item_id ?? null;
}

export function createProcessedStore(db: Db) {
  return {
    async processedIds(ids: string[]): Promise<string[]> {
      const found: string[] = [];
      for (const id of ids) {
        if (await this.isProcessed(id)) found.push(id);
      }
      return found;
    },
    async isProcessed(id: string): Promise<boolean> {
      return !!(await db.prepare("SELECT 1 AS x FROM processed_mail WHERE message_id = ?").bind(id).first());
    },
    async unmark(id: string): Promise<void> {
      await db.prepare("DELETE FROM processed_mail WHERE message_id = ?").bind(id).run();
    },
    /** Returns false when another run marked it first. */
    async mark(id: string, runId: string, outcome: string, at: string, sender: string | null = null): Promise<boolean> {
      const r = await db.prepare("INSERT OR IGNORE INTO processed_mail (message_id, run_id, outcome, processed_at, sender) VALUES (?, ?, ?, ?, ?)")
        .bind(id, runId, outcome, at, sender).run();
      return r.meta.changes === 1;
    },
  };
}
export type ProcessedStore = ReturnType<typeof createProcessedStore>;
