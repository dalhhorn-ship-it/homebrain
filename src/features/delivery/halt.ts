// Echo tripwire state (ADR 0007): a D1 flag plus a review item. The outbox serves nothing while the flag stands and a parent
// has not cleared (resolved) the review item.
import type { Store } from "../../core/store";
import type { Clock } from "../../platform/clock";
import type { Db } from "../../platform/db";

export const HALT_REASON = "bezorging gestopt: echo komt niet overeen";

export async function isHalted(db: Db): Promise<boolean> {
  if (!(await db.prepare("SELECT id FROM delivery_halt WHERE id = 1").first())) return false;
  if (await db.prepare("SELECT id FROM review_items WHERE reason = ? AND state = 'open'").bind(HALT_REASON).first()) return true;
  await db.prepare("DELETE FROM delivery_halt WHERE id = 1").run(); // the parent cleared the review item
  return false;
}

export async function tripHalt(db: Db, clock: Clock, store: Store): Promise<void> {
  await db.prepare("INSERT OR IGNORE INTO delivery_halt (id, tripped_at, reason) VALUES (1, ?, ?)").bind(clock.now().toISOString(), "echo_mismatch").run();
  if (!(await db.prepare("SELECT id FROM review_items WHERE reason = ? AND state = 'open'").bind(HALT_REASON).first())) {
    await store.createReviewItem({ targetType: "date", targetId: "delivery", reason: HALT_REASON, confidence: null });
  }
}
