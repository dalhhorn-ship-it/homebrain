// Review queue domain: turns open review_items into displayable entries and applies accept / discard.
// Accepting follows the normal rules: proposed Dates become confirmed via the core store (visibility stays as chosen, default cockpit).
import { z } from "zod";
import { summaryLine } from "../../../core/summary-text";
import { mailLinkOf, type MailLink } from "../../../core/mail-link";
import { DATE_KINDS, VISIBILITIES, ValidationError, isRealCivil, type CardRow, type DateRow, type ReviewItemRow, type SourceLink } from "../../../core/model";
import type { Store } from "../../../core/store";
import { createPracticeCards, createProposedDate, duplicatePayload, mergeFill, pairSuffix, practiceMissing, type DuplicatePayload, type FillField } from "../../../core/propose";
import { dedupKey } from "../../../core/dedup";
import { localParts } from "../../../platform/clock";
import { movePracticeCards } from "./practice-move";
import { channelAllows, loadChannelSettings } from "../../../core/channels";
import type { Db } from "../../../platform/db";
import { BUDGET_REASON } from "../../invites/domain/publisher";

export const MOVED = "Verplaatst?";
export const CANCELLED = "Geannuleerd?";
export const APPROVED = "Goedgekeurd?";

export type Needs = "newStart" | "kid" | "date" | null;
export interface ReviewEntry {
  id: string; reason: string; reasonLabel: string; confidence: number | null; createdAt: string;
  targetType: "date" | "card" | "summary"; targetId: string; title: string; targetMissing: boolean; needs: Needs;
  proposed: { start: string | null; end: string | null; allDay: boolean; kind: string | null; kidId: string | null; visibility: string | null; due: string | null } | null;
  sources: SourceLink[];
  mail: MailLink | null;
  /** First line of the mail summary behind the proposal (the mail subject is not stored), or null. */
  summary: string | null;
  /** HC-56: "bijlage: <filename>" when the item was read from a mail attachment (review_items.payload.source). */
  source?: string;
  /** HC-55: only for reason possible_duplicate. `existing` is null when that Date is gone. */
  duplicate?: DuplicateView;
}
export interface DuplicateView {
  existing: { id: string; title: string; start: string; hasTime: boolean; kidId: string | null; source: string | null; notes: string; hasPracticeCards: boolean } | null;
  proposed: { title: string; start: string; hasTime: boolean; kidId: string | null; source: string | null; notes: string };
  fill: FillField[];
}
export class MergeClash extends Error {}
export const MERGE_CLASH_MESSAGE = "Samenvoegen kan niet: er bestaat al een gelijk item. Kies Apart houden.";
export const POSSIBLE_DUPLICATE = "possible_duplicate";

const edit = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  start: z.string().max(40).optional(),
  end: z.string().max(40).nullable().optional(),
  kidId: z.string().max(100).nullable().optional(),
  group: z.string().max(100).optional(),
  visibility: z.enum(VISIBILITIES).optional(),
  due: z.string().max(10).nullable().optional(),
  // For items that point at a summary (no Date exists yet): the Date to create.
  allDay: z.boolean().optional(),
  kind: z.enum(DATE_KINDS).optional(),
}).strict();
export const acceptBody = z.object({ edit: edit.optional(), decision: z.enum(["merge", "apart"]).optional() }).strict();
export type Edit = z.infer<typeof edit>;

const asMs = (s: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s).getTime();
/** Keeps the duration when a Date moves: end shifts by the same delta as start, in the Date's own format (civil or UTC). */
export function shiftEnd(d: { start: string; end: string | null; all_day: boolean }, newStart: string): string | undefined {
  if (!d.end) return undefined;
  const ms = asMs(d.end) + (asMs(newStart) - asMs(d.start));
  if (Number.isNaN(ms)) return undefined; // invalid start: updateDate rejects it
  const iso = new Date(ms).toISOString();
  return d.all_day ? iso.slice(0, 10) : iso.replace(".000Z", "Z");
}

// Noise budget / "held back" for the Family calendar (PRD criterion 5) is owned by HC-11 (invite publisher), not this queue.
export function reasonLabel(reason: string): string {
  if (reason === "drive_source") return "Uit Drive-map, graag controleren";
  if (reason === "low_confidence") return "Onzeker, graag controleren";
  if (reason === "ambiguous_date") return "Datum of jaar onduidelijk";
  if (reason === "unknown_group") return "Onbekende groep: kies een kind";
  if (reason === POSSIBLE_DUPLICATE) return "Mogelijke dubbeling";
  if (reason.startsWith(MOVED)) return "Verplaatst?";
  if (reason.startsWith(CANCELLED)) return "Geannuleerd?";
  if (reason.startsWith(APPROVED)) return "Goedgekeurd?";
  if (reason.startsWith("unresolved_date")) return "Datum niet te bepalen";
  return reason.slice(0, 80);
}
const isChange = (r: string) => r.startsWith(MOVED) || r.startsWith(CANCELLED) || r.startsWith(APPROVED);
/** Monitor notes (invite noise budget) only inform: closing one must never reject the confirmed Date it points at. */
const isMonitorNote = (r: string) => r.startsWith(BUDGET_REASON);
const stripReason = (r: string) => r.slice(r.indexOf(": ") + 2);

export function createReviewService(store: Store, db: Db, now: () => string) {
  const target = async (it: ReviewItemRow): Promise<{ date?: DateRow; card?: CardRow; summaryText?: string } | null> => {
    if (it.target_type === "date") { const d = await store.getDate(it.target_id); return d ? { date: d } : null; }
    if (it.target_type === "card") { const c = await store.getCard(it.target_id); return c ? { card: c } : null; }
    const s = await store.getSummary(it.target_id);
    return s ? { summaryText: s.text } : null;
  };

  /** Text of the newest summary linked to a date or card (what the mail said), or null. */
  const linkedSummary = async (type: string, id: string): Promise<string | null> =>
    (await db.prepare("SELECT s.text AS text FROM summary_links l JOIN summaries s ON s.id = l.summary_id WHERE l.item_type = ? AND l.item_id = ? ORDER BY s.created_at DESC LIMIT 1").bind(type, id).first<{ text: string }>())?.text ?? null;

  const parsePayload = (it: ReviewItemRow): DuplicatePayload | null => {
    try { const p = duplicatePayload.safeParse(JSON.parse(it.payload ?? "null")); return p.success ? p.data : null; } catch { return null; }
  };
  const attachmentSource = (it: ReviewItemRow): string | null => {
    try {
      const v = (JSON.parse(it.payload ?? "null") as { source?: unknown } | null)?.source;
      return typeof v === "string" && v.startsWith("bijlage: ") ? v.slice(0, 100) : null;
    } catch { return null; }
  };
  const today = (): string => localParts(new Date(now())).date;
  const hasPracticeCards = async (dateId: string): Promise<boolean> =>
    (await store.listCards()).some((c) => c.test_date_id === dateId && c.type === "oefenen");

  /** The card data of a possible_duplicate item; `fill` comes from the same function the merge applies. */
  async function duplicateView(it: ReviewItemRow, existing: DateRow | undefined): Promise<DuplicateView | undefined> {
    const p = parsePayload(it);
    if (!p) return undefined;
    const pr = p.proposed;
    const proposed = { title: pr.title, start: pr.start, hasTime: !pr.allDay, kidId: pr.kidId, source: pr.source.ref, notes: pr.notes };
    if (!existing) return { existing: null, proposed, fill: [] };
    const cards = await hasPracticeCards(existing.id);
    const mail = await store.mailSource("date", existing.id);
    const fill = mergeFill(
      { kidId: existing.kid_id, allDay: existing.all_day, end: existing.end, notes: existing.notes ?? "", hasMailSource: !!mail, missingCards: practiceMissing(existing, cards, today()) },
      { kidId: pr.kidId, allDay: pr.allDay, notes: pr.notes },
    );
    return {
      existing: { id: existing.id, title: existing.title, start: existing.start, hasTime: !existing.all_day, kidId: existing.kid_id, source: mail?.ref ?? null, notes: existing.notes ?? "", hasPracticeCards: cards },
      proposed, fill,
    };
  }

  async function entry(it: ReviewItemRow): Promise<ReviewEntry> {
    const e = await baseEntry(it);
    const source = attachmentSource(it);
    if (source) e.source = source;
    if (it.reason !== POSSIBLE_DUPLICATE) return e;
    const duplicate = await duplicateView(it, (await target(it))?.date);
    return duplicate ? { ...e, duplicate, title: duplicate.proposed.title } : e;
  }

  async function baseEntry(it: ReviewItemRow): Promise<ReviewEntry> {
    const t = await target(it);
    const base = { id: it.id, reason: it.reason, reasonLabel: reasonLabel(it.reason), confidence: it.confidence, createdAt: it.created_at, targetType: it.target_type, targetId: it.target_id, targetMissing: !t, mail: null as MailLink | null, summary: null as string | null };
    const sources = t ? await store.sourceLinks(it.target_type, it.target_id) : [];
    base.mail = t ? mailLinkOf(await store.mailSource(it.target_type, it.target_id)) : null;
    base.summary = summaryLine(t?.summaryText ?? (t && it.target_type !== "summary" ? await linkedSummary(it.target_type, it.target_id) : null));
    if (t?.date) {
      const d = t.date;
      return { ...base, title: d.title, needs: it.reason === "unknown_group" ? "kid" : it.reason.startsWith(MOVED) ? "newStart" : null, sources,
        proposed: { start: d.start, end: d.end, allDay: d.all_day, kind: d.kind, kidId: d.kid_id, visibility: d.visibility, due: null } };
    }
    if (t?.card) {
      const c = t.card;
      return { ...base, title: c.title, needs: it.reason === "unknown_group" ? "kid" : null, sources,
        proposed: { start: null, end: null, allDay: false, kind: c.type, kidId: c.kid_id, visibility: null, due: c.due } };
    }
    return { ...base, title: it.reason.includes(": ") ? stripReason(it.reason) : "Schoolnieuws", needs: t ? "date" : null, sources, proposed: null };
  }

  const claim = async (id: string, state: "approved" | "edited" | "rejected") =>
    (await db.prepare("UPDATE review_items SET state = ? WHERE id = ? AND state = 'open'").bind(state, id).run()).meta.changes === 1;
  const reopen = (id: string) => db.prepare("UPDATE review_items SET state = 'open' WHERE id = ?").bind(id).run();

  async function deleteDate(id: string) {
    await db.prepare("UPDATE cards SET test_date_id = NULL WHERE test_date_id = ?").bind(id).run();
    await db.prepare("DELETE FROM source_links WHERE item_type = 'date' AND item_id = ?").bind(id).run();
    await db.prepare("UPDATE review_items SET state = 'rejected' WHERE target_type = 'date' AND target_id = ? AND state = 'open' AND reason != 'possible_duplicate'").bind(id).run();
    await db.prepare("DELETE FROM dates WHERE id = ?").bind(id).run();
  }

  const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

  async function kidFrom(e: Edit): Promise<string | null | undefined> {
    if (e.group !== undefined) {
      const kid = await store.resolveGroup(e.group);
      if (!kid) throw new ValidationError("unknown group");
      return kid.id;
    }
    return e.kidId;
  }

  /** Applies the item. Throws ValidationError when the edit is missing or invalid (item stays open). */
  async function applyAccept(it: ReviewItemRow, e: Edit): Promise<void> {
    const t = await target(it);
    const kidId = await kidFrom(e);
    if (it.target_type === "summary") {
      if (!e.title || !e.start) throw new ValidationError("date required: title and start");
      const sum = await store.getSummary(it.target_id);
      await store.createDate({
        title: e.title, start: e.start, end: e.end, allDay: e.allDay ?? !e.start.includes("T"), kind: e.kind ?? "event",
        kidId: kidId ?? sum?.kid_id ?? null, visibility: e.visibility ?? "cockpit", status: "confirmed",
        source: { kind: "mail", ref: `review:${it.id}` },
      });
      return;
    }
    if (!t) throw new ValidationError("target gone");
    if (t.date) {
      if (it.reason.startsWith(CANCELLED)) { await deleteDate(t.date.id); return; }
      if (it.reason.startsWith(MOVED) && !e.start) throw new ValidationError("new start required");
      // kidId null = "all kids" (HC-47): valid for holidays and study days, clears an existing kid.
      if (kidId === null && t.date.kind !== "holiday" && t.date.kind !== "study_day") throw new ValidationError("kid required: alle kinderen geldt alleen voor vakantie en studiedag");
      if (it.reason === "unknown_group" && kidId === undefined && !t.date.kid_id) throw new ValidationError("kid required");
      const end = e.end !== undefined || !e.start ? e.end : shiftEnd(t.date, e.start);
      await store.updateDate(t.date.id, clean({ title: e.title, start: e.start, end, kidId, visibility: e.visibility, status: "confirmed" }));
      if (it.reason === APPROVED) await store.setDateApproved(t.date.id, true); // HC-53: accepting "Goedgekeurd?" approves the Date
      if (it.reason.startsWith(MOVED) && t.date.kind === "test" && e.start) {
        // The accept already succeeded: a failure moving practice cards must not reopen the item or lose it.
        try { await movePracticeCards(store, db, t.date.id, t.date.start, e.start, now()); } catch { console.error("practice cards not moved after accepted test move"); }
      }
      return;
    }
    if (t.card) {
      if (kidId === null) throw new ValidationError("kid required: alle kinderen geldt niet voor een kaart");
      if (it.reason === "unknown_group" && !(kidId ?? t.card.kid_id)) throw new ValidationError("kid required");
      if (e.due && !isRealCivil(e.due)) throw new ValidationError("invalid due");
      if (e.title !== undefined && (!e.title.trim() || e.title.length > 500)) throw new ValidationError("invalid title");
      if (kidId && !(await store.kids()).some((k) => k.id === kidId)) throw new ValidationError("unknown kid");
      await store.updateCard(t.card.id, clean({ title: e.title, kidId, due: e.due }));
    }
  }

  /** HC-55 "Samenvoegen": the existing Date keeps its values, only empty fields are filled (see mergeFill); no second Date. */
  async function applyMerge(it: ReviewItemRow, p: DuplicatePayload): Promise<void> {
    const ex = (await target(it))?.date;
    if (!ex) throw new ValidationError("target gone");
    const pr = p.proposed;
    const cards = await hasPracticeCards(ex.id);
    const fill = mergeFill(
      { kidId: ex.kid_id, allDay: ex.all_day, end: ex.end, notes: ex.notes ?? "", hasMailSource: !!(await store.mailSource("date", ex.id)), missingCards: practiceMissing(ex, cards, today()) },
      { kidId: pr.kidId, allDay: pr.allDay, notes: pr.notes },
    );
    const patch: Parameters<Store["updateDate"]>[1] = {};
    if (fill.includes("kind")) patch.kidId = pr.kidId;
    if (fill.includes("tijd")) { patch.start = pr.start; patch.allDay = false; }
    if (fill.includes("notitie")) patch.notes = pr.notes;
    try { if (Object.keys(patch).length) await store.updateDate(ex.id, patch); } catch (err) {
      if (err instanceof ValidationError && err.message === "dedup clash") throw new MergeClash();
      throw err;
    }
    await store.addSourceLink("date", ex.id, pr.source);
    if (fill.includes("oefenkaarten") && channelAllows(await loadChannelSettings(db), "kanban", "oefenen")) {
      const merged = (await store.getDate(ex.id))!;
      await createPracticeCards(store, merged, merged.kid_id, today());
    }
  }

  /** HC-55 "Apart houden": the proposed Date and its practice cards are created, with the usual flags. */
  async function applyApart(p: DuplicatePayload): Promise<void> {
    const pr = p.proposed;
    // Same dedup key as the existing Date (all-day vs timed): keep it apart under its own key, or it would be swallowed.
    const clash = (await store.listDates()).some((d) => d.dedup_key === dedupKey(pr));
    const { date, created } = await createProposedDate(store, pr, today(), channelAllows(await loadChannelSettings(db), "kanban", "oefenen"), clash ? pairSuffix(p.pairKey) : undefined);
    if (!created) return;
    const flag = (reason: string) => store.createReviewItem({ targetType: "date", targetId: date.id, reason, confidence: pr.confidence });
    if ((pr.confidence ?? 1) < 0.7) await flag("low_confidence");
    if (pr.source.kind === "import") await flag("drive_source");
    if (pr.ambiguous) await flag("ambiguous_date");
    if (pr.group && !pr.kidId) await flag("unknown_group");
  }

  async function decide(it: ReviewItemRow, decision: "merge" | "apart"): Promise<void> {
    const p = parsePayload(it);
    if (!p) throw new ValidationError("proposal unreadable");
    if (decision === "merge") await applyMerge(it, p); else await applyApart(p);
    await db.prepare("UPDATE review_items SET payload = json_set(payload, '$.decision', ?) WHERE id = ?").bind(decision, it.id).run();
  }

  return {
    async list(): Promise<ReviewEntry[]> {
      return Promise.all((await store.listReviewItems("open")).map(entry));
    },
    async count(): Promise<number> { return (await store.listReviewItems("open")).length; },

    async accept(id: string, e: Edit, decision?: "merge" | "apart"): Promise<"ok" | "not_found" | "invalid" | "conflict"> {
      const it = await store.getReviewItem(id);
      if (!it || it.state !== "open") return "not_found";
      const edited = Object.keys(e).length > 0;
      // A possible duplicate is decided, never accepted or edited; every other reason takes no decision.
      if ((it.reason === POSSIBLE_DUPLICATE) !== (decision !== undefined) || (decision && edited)) return "invalid";
      if (!(await claim(id, edited ? "edited" : "approved"))) return "not_found";
      try { if (decision) await decide(it, decision); else await applyAccept(it, e); } catch (err) {
        await reopen(id);
        if (err instanceof MergeClash) return "conflict";
        if (err instanceof ValidationError) return "invalid";
        throw err;
      }
      return "ok";
    },

    /** Records title + reason only. Moved/cancelled: the Date stays. Other proposed Dates are marked rejected. */
    async discard(id: string): Promise<"ok" | "not_found" | "invalid"> {
      const it = await store.getReviewItem(id);
      if (!it || it.state !== "open") return "not_found";
      if (it.reason === POSSIBLE_DUPLICATE) return "invalid"; // ignoring never decides, and rejecting would hit the existing Date
      if (!(await claim(id, "rejected"))) return "not_found";
      const en = await entry(it);
      await db.prepare("INSERT OR IGNORE INTO review_discards (review_id, title, reason, discarded_at) VALUES (?, ?, ?, ?)")
        .bind(id, en.title.slice(0, 500), it.reason.slice(0, 200), now()).run();
      if (!isChange(it.reason) && !isMonitorNote(it.reason) && it.target_type === "date" && !en.targetMissing) {
        await db.prepare("UPDATE dates SET status = 'rejected' WHERE id = ?").bind(it.target_id).run();
      }
      return "ok";
    },
    async discarded(): Promise<{ reviewId: string; title: string; reason: string; discardedAt: string }[]> {
      const r = await db.prepare("SELECT review_id, title, reason, discarded_at FROM review_discards ORDER BY discarded_at DESC, review_id LIMIT 100")
        .all<{ review_id: string; title: string; reason: string; discarded_at: string }>();
      return r.results.map((x) => ({ reviewId: x.review_id, title: x.title, reason: x.reason, discardedAt: x.discarded_at }));
    },
  };
}
