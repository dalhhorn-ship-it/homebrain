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
