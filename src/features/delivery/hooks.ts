// Tells the owner of a plan item (invites, digest) what happened to its outbox item. Features register `onDeliverySettled`.
import type { DeliveryItem, JobContext } from "../../platform/feature";
import { createOutbox } from "./domain/outbox";

export async function notifySettled(ctx: JobContext, items: DeliveryItem[]): Promise<void> {
  if (!items.length) return;
  const { features } = await import("../../generated/features.server");
  for (const item of items) {
    for (const f of Object.values(features)) {
      try { await f.onDeliverySettled?.(ctx, item); } catch (e) { ctx.log.error("delivery_hook_failed", { code: e instanceof Error ? e.name : "error", id: item.id }); }
    }
  }
}

/** Lease expiry and mail expiry, then the hooks. Call before planning and before serving a claim. */
export async function sweepAndNotify(ctx: JobContext): Promise<void> {
  await notifySettled(ctx, await createOutbox(ctx.db, ctx.clock).sweep());
}
