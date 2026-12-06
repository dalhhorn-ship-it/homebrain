// Invite publisher: turns confirmed Dates into outbox items for calendar events (idempotent via the marker and stored external ids),
// keeps moves/cancels in sync and monitors the monthly noise budget. Pure of Worker concerns: db, clock, env in.
import type { DateRow } from "../../../core/model";
import type { Store } from "../../../core/store";
import { localParts, type Clock } from "../../../platform/clock";
import type { Db } from "../../../platform/db";
import type { Env } from "../../../env";
import type { DeliveryItem } from "../../../platform/feature";
import { describeEvent, markerOf, sanitiseTitle } from "../../delivery/domain/sanitise";
import type { Outbox } from "../../delivery/domain/outbox";
import { requireParents } from "../../../core/parents";
import { ConfigError, RecipientRejected } from "./adapter";
import { eventTimes, isQuietKind, type CalendarTarget, type DesiredEvent, type DesiredItem, type Parent } from "./targets";

export const BUDGET_REASON = "ruisbudget overschreden";
export const BUDGETS: Record<"family" | "work", number> = { family: 8, work: 3 };

export interface PublishCounts { sent: number; updated: number; cancelled: number; failed: number; hidden: number; heldBack: number; overBudget: number; [k: string]: number }
export interface PublishResult { counts: PublishCounts; errors: string[]; newlyHeld: number }

interface Row {
  target: string; item_key: string; date_id: string | null; external_id: string | null; state: string; hash: string;
  budget_key: string; sent_month: string | null; attendees: string; last_error: string | null;
}

/** Active parents from the settings (HC-46). Unreadable or empty settings stop the publisher with a clear error (fail closed). */
export async function activeParentList(db: Db, env: Env): Promise<Parent[]> {
  try { return (await requireParents(db, env)).filter((p) => p.active) as Parent[]; } catch (e) {
    throw new ConfigError(`PARENTS/ouders-instelling ontbreekt of is onleesbaar: ${e instanceof Error ? e.message : "fout"}`);
  }
}

export function allowedRecipients(env: Env, parents: Parent[]): Set<string> {
  const s = new Set(parents.map((p) => p.email.toLowerCase()));
  if (env.WORK_EMAIL_DAN) s.add(env.WORK_EMAIL_DAN.toLowerCase());
  return s;
}

export const monthOf = (clock: Clock): string => localParts(clock.now()).date.slice(0, 7);

export async function monthToDate(db: Db, clock: Clock): Promise<Record<"family" | "work", { sent: number; budget: number }>> {
  const m = monthOf(clock);
  const out = { family: { sent: 0, budget: BUDGETS.family }, work: { sent: 0, budget: BUDGETS.work } };
  const r = await db.prepare("SELECT budget_key AS k, COUNT(*) AS n FROM calendar_events WHERE sent_month = ? AND state != 'failed' GROUP BY budget_key").bind(m).all<{ k: "family" | "work"; n: number }>();
  for (const x of r.results) if (x.k in out) out[x.k].sent = x.n;
  return out;
}

const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const CANCEL_HASH = "cancel";
const code = (e: unknown) => (e instanceof RecipientRejected ? "recipient_rejected" : "send_failed");

export interface PublishDeps { env: Env; db: Db; clock: Clock; store: Store; outbox: Outbox; targets: CalendarTarget[] }

const CALENDAR_KEYS = new Set(["family", "work"]);

/** HC-64: an event is over when its end has passed. Timed: end <= now. All-day: end is the exclusive day after, so over when end <= today (Amsterdam). */
export function isPastEvent(ev: { end: string; allDay: boolean }, now: Date): boolean {
  if (ev.allDay) return ev.end.slice(0, 10) <= localParts(now).date;
  const t = Date.parse(ev.end);
  return Number.isFinite(t) && t <= now.getTime();
}

/** The outbox payload for an event (ADR 0007): only fields the app rendered; the description ends with the idempotency marker. */
export function eventPayload(ev: DesiredEvent, appUrl: string, idemKey: string, externalId?: string) {
  return {
    calendarKey: ev.calendar, marker: markerOf(idemKey), title: sanitiseTitle(ev.title), description: describeEvent(appUrl, idemKey, ev.source),
    start: ev.start, end: ev.end, allDay: ev.allDay, attendees: ev.attendees, busy: ev.busy, notify: ev.notify !== false, ...(externalId ? { externalId } : {}),
  };
}

/**
 * Plans the calendars and writes what must change to the outbox (ADR 0007); the delivery run carries it out and the ack comes back
 * through `applyDelivery`. Rows are `queued` while an outbox item is open. Pure of Worker concerns: db, clock, env in.
 */
export async function publish(deps: PublishDeps): Promise<PublishResult> {
  const { env, db, clock, store, targets, outbox } = deps;
  const parents = await activeParentList(db, env);
  const allowed = allowedRecipients(env, parents);
  const month = monthOf(clock);
  const now = clock.now().toISOString();
  const counts: PublishCounts = { sent: 0, updated: 0, cancelled: 0, failed: 0, hidden: 0, heldBack: 0, overBudget: 0 };
  const errors: string[] = [];
  let newlyFlagged = 0;

  const kids = new Map((await store.kids()).map((k) => [k.id, firstName(k.name)]));
  const dates: DateRow[] = await store.listDates();
  const appUrl = env.APP_URL ?? "";
  const ctx = { env, db, parents, kidName: (id: string | null) => (id ? kids.get(id) ?? null : null), appUrl };

  /** T10: the app enforces the same allowlist as the run, at enqueue. Anything else never reaches the outbox. */
  const check = (ev: DesiredEvent) => {
    for (const a of ev.attendees) if (!allowed.has(a.toLowerCase())) throw new RecipientRejected("recipient not configured");
    if (!CALENDAR_KEYS.has(ev.calendar)) throw new RecipientRejected("calendar not configured");
  };

  const save = (t: CalendarTarget, key: string, f: { dateId?: string | null; externalId?: string | null; state: string; hash?: string; sentMonth?: string | null; attendees?: string[]; error?: string | null }) =>
    db.prepare(
      `INSERT INTO calendar_events (target, item_key, date_id, external_id, state, hash, budget_key, sent_month, attendees, last_error, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (target, item_key) DO UPDATE SET date_id = excluded.date_id, external_id = excluded.external_id, state = excluded.state,
         hash = excluded.hash, sent_month = excluded.sent_month, attendees = excluded.attendees, last_error = excluded.last_error, updated_at = excluded.updated_at`,
    ).bind(t.id, key, f.dateId ?? null, f.externalId ?? null, f.state, f.hash ?? "", t.budgetKey, f.sentMonth ?? null, JSON.stringify(f.attendees ?? []), f.error ?? null, now).run();
  const drop = (t: CalendarTarget, key: string) => db.prepare("DELETE FROM calendar_events WHERE target = ? AND item_key = ?").bind(t.id, key).run();
  const sentCount = async (t: CalendarTarget) =>
    (await db.prepare("SELECT COUNT(*) AS n FROM calendar_events WHERE budget_key = ? AND sent_month = ? AND state != 'failed'").bind(t.budgetKey, month).first<{ n: number }>())?.n ?? 0;

  for (const t of targets) {
    const rows = new Map((await db.prepare("SELECT * FROM calendar_events WHERE target = ?").bind(t.id).all<Row>()).results.map((r) => [r.item_key, r]));
    const items: DesiredItem[] = await t.desired(dates, ctx);
    const wanted = new Set(items.map((i) => i.key));

    for (const it of items) {
      const row = rows.get(it.key);
      const hash = JSON.stringify({ ...it.event, notify: undefined }); // notify follows from attendees/kind: not a published field
      const f = { dateId: it.dateId ?? null, attendees: it.event.attendees };
      if (row?.state === "hidden") continue;
      if (isPastEvent(it.event, clock.now())) continue; // HC-64: never create/update an ended event; it stays wanted (no cancel)
      try {
        if (row?.external_id && row.state !== "cancelled") {
          if (row.state === "sent" && row.hash === hash) continue; // up to date: nothing to do (idempotent)
          if (row.state === "queued" && row.hash === hash && (await outbox.open(t.id, it.key))) continue; // already waiting in the outbox
          check(it.event);
          const q = await outbox.enqueue({ op: "event.update", target: t.id, itemKey: it.key, payload: (k) => eventPayload(it.event, appUrl, k, row.external_id!) });
          if (q.kind === "deferred") continue; // in flight: plan again next run
          await save(t, it.key, { ...f, externalId: row.external_id, state: "queued", hash, sentMonth: row.sent_month });
          counts.updated++;
          continue;
        }
        // create path (new, previously failed, cancelled then restored, or held back)
        if (row?.state === "queued" && !row.external_id && row.hash === hash && (await outbox.open(t.id, it.key))) continue;
        const counted = row?.sent_month != null; // a restored item was already counted this month
        const over = !counted && (await sentCount(t)) >= BUDGETS[t.budgetKey]; // monitor only: still delivered
        check(it.event);
        const q = await outbox.enqueue({ op: "event.create", target: t.id, itemKey: it.key, payload: (k) => eventPayload(it.event, appUrl, k) });
        if (q.kind === "deferred") continue;
        await save(t, it.key, { ...f, state: "queued", hash, sentMonth: row?.sent_month ?? month });
        counts.sent++;
        if (over) { // monitor step: its failure must never undo or repeat the delivery
          counts.overBudget++;
          try {
            const reason = `${BUDGET_REASON} (${t.budgetKey} ${month})`; // one review item per budget and month
            if (!(await db.prepare("SELECT id FROM review_items WHERE reason = ?").bind(reason).first())) {
              // review_items only know date/card/summary targets: period keys (no dateId) are stored as the key under "date".
              await store.createReviewItem({ targetType: "date", targetId: it.dateId ?? it.key, reason, confidence: null });
              newlyFlagged++;
            }
          } catch { errors.push(`${it.key}:review_failed`); }
        }
      } catch (e) {
        if (!row?.external_id) await save(t, it.key, { ...f, state: "failed", hash: "", sentMonth: row?.sent_month ?? null, error: code(e) });
        counts.failed++; errors.push(`${it.key}:${code(e)}`);
      }
    }

    // Moved out of scope (cancelled, rejected, deleted, no longer family/work): cancel what was sent.
    for (const [key, row] of rows) {
      if (wanted.has(key)) continue;
      try {
        if (row.state === "queued" && !row.external_id) { // the create never left the outbox: withdraw it (in flight: next run)
          if (await outbox.withdraw(t.id, key)) await drop(t, key);
          continue;
        }
        if (row.state === "hidden" || row.state === "held_back" || (row.state === "failed" && !row.external_id)) { await drop(t, key); continue; }
        if (row.state === "cancelled" || !row.external_id) continue;
        if (row.state === "queued" && row.hash === CANCEL_HASH && (await outbox.open(t.id, key))) continue; // cancel already waiting
        // HC-64: the event is over: send no cancellation, record it as cancelled locally only.
        const pastDate = row.date_id ? dates.find((d) => d.id === row.date_id) : undefined;
        if (pastDate && isPastEvent(eventTimes(pastDate), clock.now())) {
          await save(t, key, { dateId: row.date_id, externalId: row.external_id, state: "cancelled", hash: row.hash, sentMonth: row.sent_month, attendees: JSON.parse(row.attendees) as string[], error: row.last_error });
          continue;
        }
        // Re-check the allowlist: stored attendees may include an address removed from PARENTS / WORK_EMAIL_DAN since (TD-027).
        const allowed = new Set([...ctx.parents.map((p) => p.email), ...(ctx.env.WORK_EMAIL_DAN ? [ctx.env.WORK_EMAIL_DAN] : [])].map((a) => a.toLowerCase()));
        const last = await outbox.latest(t.id, key);
        const was = last ? JSON.parse(last.payload) as Record<string, unknown> : {};
        // The Date may be hard-deleted: any earlier quiet item of this event (kept in the outbox history) also marks it quiet.
        const quiet = was.notify === false || isQuietKind(dates.find((d) => d.id === row.date_id)?.kind)
          || !!(await db.prepare("SELECT 1 AS x FROM deliveries WHERE target = ? AND item_key = ? AND payload LIKE '%\"notify\":false%' LIMIT 1").bind(t.id, key).first());
        const attendees = quiet ? [] : (JSON.parse(row.attendees) as string[]).filter((a) => allowed.has(String(a).toLowerCase()));
        // The cancel names the event it removes (title and time from the last item sent), so the run can check what it is deleting.
        const q = await outbox.enqueue({ op: "event.cancel", target: t.id, itemKey: key, payload: () => ({
          calendarKey: t.budgetKey, externalId: row.external_id, title: was.title ?? "", start: was.start ?? "", end: was.end ?? "", allDay: was.allDay ?? true, attendees, notify: !quiet,
        }) });
        if (q.kind === "deferred") continue;
        await save(t, key, { dateId: row.date_id, externalId: row.external_id, state: "queued", hash: CANCEL_HASH, sentMonth: row.sent_month, attendees });
        counts.cancelled++;
      } catch (e) {
        counts.failed++; errors.push(`${key}:${code(e)}`);
      }
    }
  }

  return { counts, errors, newlyHeld: newlyFlagged };
}

/**
 * Applies the outcome of an outbox item to the plan (called through the registry when an item settles).
 * Create done stores the connector's event id; update gone (deleted by hand) hides the item for good; any failure clears the
 * hash so the next planning run queues the item again.
 */
export async function applyDelivery(db: Db, clock: Clock, item: DeliveryItem): Promise<void> {
  if (!item.op.startsWith("event.")) return;
  const row = await db.prepare("SELECT * FROM calendar_events WHERE target = ? AND item_key = ?").bind(item.target, item.itemKey).first<Row>();
  if (!row || row.state !== "queued") return;
  const now = clock.now().toISOString();
  const upd = (state: string, f: { externalId?: string | null; hash?: string; sentMonth?: string | null; error?: string | null }) =>
    db.prepare("UPDATE calendar_events SET state = ?, external_id = ?, hash = ?, sent_month = ?, last_error = ?, updated_at = ? WHERE target = ? AND item_key = ?")
      .bind(state, f.externalId === undefined ? row.external_id : f.externalId, f.hash ?? row.hash, f.sentMonth === undefined ? row.sent_month : f.sentMonth, f.error ?? null, now, item.target, item.itemKey).run();
  if (item.state === "done" && item.op === "event.cancel") return void (await upd("cancelled", {}));
  if (item.state === "gone" && item.op === "event.cancel") return void (await upd("cancelled", {}));
  if (item.state === "done") return void (await upd("sent", { externalId: item.externalId ?? row.external_id }));
  if (item.state === "gone" && item.op === "event.update") return void (await upd("hidden", { hash: row.hash }));
  // failed, expired, uncertain, or a create that came back gone: queue again next run (a never-delivered create does not count)
  await upd("failed", { hash: "", sentMonth: row.external_id ? row.sent_month : null, error: item.code ?? "send_failed" });
}

/** State of each Date's invite for display: pending, sent, failed, held back. */
export async function inviteStates(db: Db, dateIds: string[]): Promise<Record<string, "pending" | "sent" | "failed" | "held_back">> {
  const rows = (await db.prepare("SELECT date_id, state FROM calendar_events WHERE target = 'family' AND date_id IS NOT NULL").all<{ date_id: string; state: string }>()).results;
  const by = new Map(rows.map((r) => [r.date_id, r.state]));
  return Object.fromEntries(dateIds.map((id) => {
    const s = by.get(id);
    return [id, s === "sent" || s === "hidden" ? "sent" : s === "failed" ? "failed" : s === "held_back" ? "held_back" : "pending"];
  }));
}
