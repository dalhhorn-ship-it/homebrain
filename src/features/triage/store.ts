// processed_mail: idempotency marker per message id (migration 0006).
import type { Db } from "../../platform/db";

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
    /** Returns false when another run marked it first. */
    async mark(id: string, runId: string, outcome: string, at: string): Promise<boolean> {
      const r = await db.prepare("INSERT OR IGNORE INTO processed_mail (message_id, run_id, outcome, processed_at) VALUES (?, ?, ?, ?)")
        .bind(id, runId, outcome, at).run();
      return r.meta.changes === 1;
    },
  };
}
export type ProcessedStore = ReturnType<typeof createProcessedStore>;
