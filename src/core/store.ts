// Storage layer over the D1-shaped Db (node:sqlite stand-in in tests). All writes validate first.
import type { Clock } from "../platform/clock";
import type { Db, DbStatement } from "../platform/db";
import { dedupKey } from "./dedup";
import { normaliseGroup, prefixGroup } from "./groups";
import {
  cardInput, cardPatch, DWS_TITLE, dateInput, isDwsTitle, parse, ValidationError,
  type CardInput, type CardPatch, type CardRow, type DateInput, type DateRow, type DateStatus, type ItemType, type Kid,
  type ReviewItemRow, type ReviewState, type SourceKind, type RunReportRow, type SourceLink, type SummaryRow,
} from "./model";

type Raw = Record<string, unknown>;
const toDate = (r: Raw): DateRow => ({ ...(r as unknown as DateRow), all_day: !!r.all_day, attend: !!r.attend });
const toRun = (r: Raw): RunReportRow => ({
  ...(r as unknown as RunReportRow),
  counts: JSON.parse(String(r.counts)),
  errors: JSON.parse(String(r.errors)),
});

/** A position strictly between `lo` and `hi` (either may be missing = open end), or null when the gap is too small to split. */
export function slotBetween(lo: number | undefined, hi: number | undefined): number | null {
  if (lo === undefined && hi === undefined) return 1024;
  if (lo === undefined) return hi! - 1024;
  if (hi === undefined) return lo + 1024;
  return hi - lo < 1e-6 ? null : (lo + hi) / 2;
}

export function createStore(db: Db, clock: Clock, newId: () => string = () => crypto.randomUUID()) {
  const nowIso = () => clock.now().toISOString();
  const one = <T>(sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).first<T>();
  const many = async <T>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<T>()).results;

  async function addSourceLink(itemType: ItemType, itemId: string, link: SourceLink): Promise<void> {
    if (!link.ref || link.ref.length > 300) throw new ValidationError("source ref required (max 300)");
    await db.prepare("INSERT OR IGNORE INTO source_links (item_type, item_id, kind, ref, rfc_id) VALUES (?, ?, ?, ?, ?)")
      .bind(itemType, itemId, link.kind, link.ref, link.rfcId ?? null).run();
  }
  async function assertKid(kidId: string | null | undefined): Promise<void> {
    if (kidId && !(await one("SELECT id FROM kids WHERE id = ?", kidId))) throw new ValidationError("unknown kid");
  }
  async function createReviewItem(input: { targetType: ItemType; targetId: string; reason: string; confidence?: number | null; payload?: unknown }): Promise<ReviewItemRow> {
    if (!input.reason.trim() || input.reason.length > 200) throw new ValidationError("reason required (max 200)");
    if (input.targetId.length > 100) throw new ValidationError("target id too long");
    const id = newId();
    // `payload` is named only when given, so a database without migration 0030 still accepts every other review item.
    const cols = ["id", "target_type", "target_id", "reason", "confidence", "state", "created_at"];
    const vals: unknown[] = [id, input.targetType, input.targetId, input.reason, input.confidence ?? null, "open", nowIso()];
    if (input.payload !== undefined) { cols.push("payload"); vals.push(JSON.stringify(input.payload)); }
    await db.prepare(`INSERT INTO review_items (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...vals).run();
    return (await one<ReviewItemRow>("SELECT * FROM review_items WHERE id = ?", id))!;
  }
  async function getRunReport(id: string): Promise<RunReportRow | null> {
    const r = await one<Raw>("SELECT * FROM run_reports WHERE id = ?", id);
    return r ? toRun(r) : null;
  }

  return {
    addSourceLink,
    createReviewItem,
    getRunReport,
    sourceLinks: (itemType: ItemType, itemId: string) =>
      many<SourceLink>("SELECT kind, ref FROM source_links WHERE item_type = ? AND item_id = ? AND ref NOT LIKE 'sig:%' ORDER BY id", itemType, itemId),

    // Kids and groups
    kids: () => many<Kid>("SELECT id, name FROM kids ORDER BY name"),
    groups: () => many<{ name: string; kid_id: string }>("SELECT name, kid_id FROM groups ORDER BY name"),
    /** Maps a group tag to a kid; an unknown group resolves to null and, when `target` is given, raises a review item. */
    async resolveGroup(tag: string, target?: { type: ItemType; id: string }): Promise<Kid | null> {
      const key = normaliseGroup(tag);
      const known = await many<{ name: string; kid_id: string }>("SELECT name, kid_id FROM groups");
      for (const g of known) {
        if (normaliseGroup(g.name) === key) return one<Kid>("SELECT id, name FROM kids WHERE id = ?", g.kid_id);
      }
      const near = prefixGroup(tag, known.map((g) => g.name)); // HC-54: "groep 6" -> the single "Groep 6B"
      const hit = near && known.find((g) => g.name === near);
      if (hit) return one<Kid>("SELECT id, name FROM kids WHERE id = ?", hit.kid_id);
      if (target) await createReviewItem({ targetType: target.type, targetId: target.id, reason: "unknown_group" });
      return null;
    },

    // Dates
    /** Creates a Date, or merges the source link into the existing row with the same de-dup key. */
    async createDate(input: DateInput, opts: { keySuffix?: string } = {}): Promise<{ date: DateRow; created: boolean }> {
      const parsed = parse(dateInput, input);
      // HC-59: a Day a Week School Date is always kind "dws", so a mail or import for a seeded DWS day merges instead of doubling it.
      // DWS is Loui's and has one canonical title: only the exact title is the seeded Date (bare 'DWS' only for Loui or no kid; the full title also when the group resolved another kid, locked test c13); anything else is left untouched.
      const isDws = isDwsTitle(parsed.title) && (parsed.kind === "event" || parsed.kind === "other" || parsed.kind === "dws") && (!parsed.kidId || parsed.kidId === "loui" || /^day a week school$/i.test(parsed.title.trim()));
      const loui = isDws && (await one("SELECT id FROM kids WHERE id = 'loui'")) ? "loui" : null;
      const v = isDws ? { ...parsed, kind: "dws" as const, title: DWS_TITLE, kidId: loui ?? parsed.kidId ?? null } : parsed;
      await assertKid(v.kidId);
      // A suffix (HC-55 "Apart houden") makes the key distinct so the Date is not swallowed by the one it was kept apart from.
      const plain = dedupKey({ kind: v.kind, title: v.title, start: v.start, kidId: v.kidId });
      const key = opts.keySuffix ? plain.replace("|", `~${opts.keySuffix}|`) : plain;
      // `notes` is named only when there is text, so a database without migration 0024 still accepts every other date.
      const cols = ["id", "title", "start", '"end"', "all_day", "kind", "kid_id", "visibility", "dedup_key", "confidence", "status", "attend", "created_at"];
      const vals: unknown[] = [newId(), v.title, v.start, v.end ?? null, v.allDay, v.kind, v.kidId ?? null, v.visibility, key, v.confidence ?? null, v.status, v.attend, nowIso()];
      if (v.notes) { cols.push("notes"); vals.push(v.notes); }
      const r = await db.prepare(
        `INSERT OR IGNORE INTO dates (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
      ).bind(...vals).run();
      const row = (await one<Raw>("SELECT * FROM dates WHERE dedup_key = ?", key))!;
      // A plan save must not claim a Date that already existed (e.g. from mail): undo could then delete it.
      if (v.source && (r.meta.changes === 1 || v.source.kind !== "plan")) await addSourceLink("date", String(row.id), v.source);
      return { date: toDate(row), created: r.meta.changes === 1 };
    },
    /** Patches a Date: validates the merged result, recomputes the de-dup key, refuses a clash with another row. */
    async updateDate(
      id: string,
      patch: { title?: string; start?: string; end?: string | null; allDay?: boolean; kidId?: string | null; notes?: string; visibility?: DateInput["visibility"]; status?: DateInput["status"] },
    ): Promise<DateRow> {
      const cur = await one<Raw>("SELECT * FROM dates WHERE id = ?", id);
      if (!cur) throw new ValidationError("unknown date");
      const clean = Object.fromEntries(Object.entries(patch).filter(([, x]) => x !== undefined));
      const v = parse(dateInput, {
        title: cur.title, start: cur.start, end: cur.end, allDay: !!cur.all_day, kind: cur.kind, kidId: cur.kid_id,
        visibility: cur.visibility, confidence: cur.confidence, status: cur.status, attend: !!cur.attend, notes: cur.notes ?? "", ...clean,
      });
      await assertKid(v.kidId);
      const key = dedupKey({ kind: v.kind, title: v.title, start: v.start, kidId: v.kidId });
      if (await one("SELECT id FROM dates WHERE dedup_key = ? AND id != ?", key, id)) throw new ValidationError("dedup clash");
      await db.prepare(
        `UPDATE dates SET title = ?, start = ?, "end" = ?, all_day = ?, kid_id = ?, visibility = ?, status = ?, dedup_key = ? WHERE id = ?`,
      ).bind(v.title, v.start, v.end ?? null, v.allDay, v.kidId ?? null, v.visibility, v.status, key, id).run();
      if (patch.notes !== undefined) await db.prepare("UPDATE dates SET notes = ? WHERE id = ?").bind(v.notes, id).run();
      // HC-53: an approval belongs to the start it was given for.
      if (v.start !== cur.start) await db.prepare("UPDATE dates SET approved_at = NULL WHERE id = ?").bind(id).run();
      return toDate((await one<Raw>("SELECT * FROM dates WHERE id = ?", id))!);
    },
    /** HC-53: marks a Date approved (confirmed + approved_at = now) or clears the approval (status untouched). Returns "not_found" for an unknown id and "rejected" when asked to approve a rejected Date (no change). Idempotent: an approved Date keeps its first moment. */
    async setDateApproved(id: string, approved: boolean): Promise<"ok" | "not_found" | "rejected"> {
      const cur = await one<Raw>("SELECT approved_at, status FROM dates WHERE id = ?", id);
      if (!cur) return "not_found";
      if (approved && cur.status === "rejected") return "rejected";
      if (approved) await db.prepare("UPDATE dates SET status = 'confirmed', approved_at = COALESCE(approved_at, ?) WHERE id = ?").bind(nowIso(), id).run();
      else await db.prepare("UPDATE dates SET approved_at = NULL WHERE id = ?").bind(id).run();
      return "ok";
    },
    /**
     * HC-61 soft delete (ADR 0022): a Date leaves every view by status "rejected" (the row stays, so its dedup key still matches a later mail and
     * the Date is not created again). Returns the status it had, or null for an unknown id. Idempotent. `restoreDate` is the undo.
     */
    async removeDate(id: string): Promise<{ previous: DateStatus } | null> {
      const cur = await one<Raw>("SELECT status FROM dates WHERE id = ?", id);
      if (!cur) return null;
      await db.prepare("UPDATE dates SET status = 'rejected' WHERE id = ?").bind(id).run();
      return { previous: cur.status as DateStatus };
    },
    /** Undo of `removeDate`: only a rejected Date comes back (as `status`); one already at `status` is left alone ("ok", idempotent). */
    async restoreDate(id: string, status: "proposed" | "confirmed"): Promise<"ok" | "not_found" | "not_removed"> {
      const cur = await one<Raw>("SELECT status FROM dates WHERE id = ?", id);
      if (!cur) return "not_found";
      if (cur.status === status) return "ok";
      if (cur.status !== "rejected") return "not_removed";
      await db.prepare("UPDATE dates SET status = ? WHERE id = ?").bind(status, id).run();
      return "ok";
    },
    async getDate(id: string): Promise<DateRow | null> {
      const r = await one<Raw>("SELECT * FROM dates WHERE id = ?", id);
      return r ? toDate(r) : null;
    },
    async listDates(): Promise<DateRow[]> {
      return (await many<Raw>("SELECT * FROM dates ORDER BY start, title")).map(toDate);
    },

    // Cards
    async createCard(input: CardInput): Promise<{ card: CardRow; created: boolean }> {
      const v = parse(cardInput, input);
      await assertKid(v.kidId);
      if (v.testDateId && !(await one("SELECT id FROM dates WHERE id = ?", v.testDateId))) throw new ValidationError("unknown test date");
      const id = newId();
      const top = (await one<{ p: number | null }>('SELECT MIN(position) AS p FROM cards WHERE "column" = ?', v.column))?.p;
      const r = await db.prepare(
        `INSERT OR IGNORE INTO cards (id, system_key, title, notes, due, owner, status, "column", type, test_date_id, kid_id, created_at, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, v.systemKey ?? null, v.title, v.notes ?? null, v.due ?? null, v.owner, v.status, v.column, v.type, v.testDateId ?? null, v.kidId ?? null, nowIso(), (top ?? 1024) - 1024).run();
      const created = r.meta.changes === 1;
      const card = (await (created ? one<CardRow>("SELECT * FROM cards WHERE id = ?", id) : one<CardRow>("SELECT * FROM cards WHERE system_key = ?", v.systemKey)))!;
      if (v.source) await addSourceLink("card", card.id, v.source);
      return { card, created };
    },
    /** Validates a card patch and returns its UPDATE (null when the patch is empty); nothing is written. */
    async updateCardStatement(id: string, patch: CardPatch): Promise<DbStatement | null> {
      const v = parse(cardPatch, patch);
      if (!(await one(`SELECT id FROM cards WHERE id = ? AND "column" != 'deleted'`, id))) throw new ValidationError("unknown card");
      if (v.kidId !== undefined) await assertKid(v.kidId);
      const cols: [string, unknown][] = [];
      if (v.title !== undefined) cols.push(["title", v.title]);
      if (v.notes !== undefined) cols.push(["notes", v.notes]);
      if (v.due !== undefined) cols.push(["due", v.due]);
      if (v.kidId !== undefined) cols.push(["kid_id", v.kidId ?? null]);
      if (v.owner !== undefined) cols.push(["owner", v.owner]);
      if (v.column !== undefined) cols.push(['"column"', v.column]);
      if (!cols.length) return null;
      return db.prepare(`UPDATE cards SET ${cols.map(([c]) => `${c} = ?`).join(", ")} WHERE id = ?`).bind(...cols.map(([, x]) => x ?? null), id);
    },
    async updateCard(id: string, patch: CardPatch): Promise<CardRow> {
      await (await this.updateCardStatement(id, patch))?.run();
      return (await one<CardRow>("SELECT * FROM cards WHERE id = ?", id))!;
    },
    /** Builds the statements that put a card in a column after another card (null = top); validates first, writes nothing. */
    async placeCardStatements(id: string, column: string, placeAfter: string | null): Promise<DbStatement[]> {
      if (!(await one(`SELECT id FROM cards WHERE id = ? AND "column" != 'deleted'`, id))) throw new ValidationError("unknown card");
      // Same column notion as the board (columnOf in views): done cards are in done, an unknown column counts as todo.
      const sibs = await many<{ id: string; position: number }>(
        `SELECT id, position FROM cards WHERE id != ? AND "column" != 'deleted' AND (CASE WHEN status = 'done' THEN 'done' WHEN "column" IN ('inbox', 'todo', 'doing') THEN "column" ELSE 'todo' END) = ? ORDER BY position, id`,
        id, column);
      let idx = -1;
      if (placeAfter !== null) {
        idx = sibs.findIndex((s) => s.id === placeAfter);
        if (idx < 0) throw new ValidationError("placeAfter is not a card in the target column");
      }
      const out: DbStatement[] = [];
      let pos = slotBetween(sibs[idx]?.position, sibs[idx + 1]?.position);
      if (pos === null) { // gap too small: renumber the column, then place
        for (const [i, s] of sibs.entries()) {
          s.position = (i + 1) * 1024;
          out.push(db.prepare("UPDATE cards SET position = ? WHERE id = ?").bind(s.position, s.id));
        }
        pos = slotBetween(sibs[idx]?.position, sibs[idx + 1]?.position)!;
      }
      // Entering done remembers the column left (migration 0027); leaving done clears it.
      out.push(db.prepare(
        `UPDATE cards SET prev_column = CASE WHEN ?1 != 'done' THEN NULL WHEN status != 'done' THEN (CASE WHEN "column" IN ('inbox', 'todo', 'doing') THEN "column" ELSE 'todo' END) ELSE prev_column END,
           "column" = ?1, status = ?2, position = ?3 WHERE id = ?4`,
      ).bind(column, column === "done" ? "done" : "open", pos, id));
      return out;
    },
    /** Put a card in a column (status follows: done column = done, else open) after another card, or on top when `placeAfter` is null. */
    async placeCard(id: string, column: string, placeAfter: string | null): Promise<CardRow> {
      await db.batch(await this.placeCardStatements(id, column, placeAfter));
      return (await one<CardRow>("SELECT * FROM cards WHERE id = ?", id))!;
    },
    /** Edit fields and (optionally) place the card in one batch: a bad placement or a failed write changes nothing. */
    async editCard(id: string, patch: CardPatch, place?: { column: string; placeAfter: string | null }): Promise<CardRow> {
      const stmts: DbStatement[] = [];
      const upd = await this.updateCardStatement(id, patch);
      if (upd) stmts.push(upd);
      if (place) stmts.push(...(await this.placeCardStatements(id, place.column, place.placeAfter)));
      if (stmts.length) await db.batch(stmts);
      return (await one<CardRow>("SELECT * FROM cards WHERE id = ?", id))!;
    },
    /**
     * Tick or untick a card: the one narrow write the wall may do (ADR 0016) and what the parent tick uses too. Sets the column
     * (done / todo) and the status that follows it; no other column. `also` statements (e.g. an audit row) run in the same batch.
     */
    async setCardDone(id: string, done: boolean, also: DbStatement[] = []): Promise<void> {
      // A card that changes column lands on top of the target column (ADR 0013); one that stays keeps its place.
      // Ticking remembers the column it left (prev_column, migration 0027); unticking returns there, "todo" when none is remembered.
      const cur = await one<{ column: string; status: string; prev_column: string | null }>('SELECT "column", status, prev_column FROM cards WHERE id = ?', id);
      if (cur?.column === "deleted") throw new ValidationError("unknown card");
      const open = (c: string | null | undefined) => (c === "inbox" || c === "todo" || c === "doing" ? c : null);
      const col = done ? "done" : open(cur?.prev_column) ?? "todo";
      const prev = done ? (cur && cur.status !== "done" ? open(cur.column) ?? "todo" : cur?.prev_column ?? null) : null;
      const set = db.prepare(
        `UPDATE cards SET status = ?, prev_column = ?, position = CASE WHEN "column" = ? THEN position
           ELSE (SELECT COALESCE(MIN(position), 1024) - 1024 FROM cards WHERE "column" = ? AND id != ?) END,
           "column" = ? WHERE id = ?`,
      ).bind(done ? "done" : "open", prev, col, col, id, col, id);
      if (also.length) await db.batch([set, ...also]);
      else await set.run();
    },
    getCard: (id: string) => one<CardRow>("SELECT * FROM cards WHERE id = ?", id),
    /** Soft-deleted cards (column 'deleted', HC-61) are left out: they are hidden everywhere. Their row and system key stay, so mail cannot recreate them. */
    listCards: () => many<CardRow>("SELECT * FROM cards WHERE \"column\" != 'deleted' ORDER BY created_at, id"),
    /** HC-61 soft delete of a card: parks it in column 'deleted' (no schema change; the column is free text). Returns false for an unknown id. Idempotent. */
    async removeCard(id: string): Promise<boolean> {
      if (!(await one("SELECT id FROM cards WHERE id = ?", id))) return false;
      await db.prepare("UPDATE cards SET \"column\" = 'deleted' WHERE id = ?").bind(id).run();
      return true;
    },
    /** Undo of `removeCard`: only a removed card moves back, to `column` (the one the parent saw). One that is not removed is left alone ("ok"). */
    async restoreCard(id: string, column: string): Promise<"ok" | "not_found"> {
      if (!(await one("SELECT id FROM cards WHERE id = ?", id))) return "not_found";
      await db.prepare("UPDATE cards SET \"column\" = ? WHERE id = ? AND \"column\" = 'deleted'").bind(column, id).run();
      return "ok";
    },
    /** Source of each card (first link wins) for the kanban inspector: no mail body, only a short label. */
    async cardSources(): Promise<Map<string, { kind: SourceKind; ref: string }>> {
      const rows = await many<{ item_id: string; kind: SourceKind; ref: string }>("SELECT item_id, kind, ref FROM source_links WHERE item_type = 'card' ORDER BY id DESC");
      return new Map(rows.map((r) => [r.item_id, { kind: r.kind, ref: r.ref }]));
    },
    /** Mail source of each item (first mail link wins; an RFC id on any mail link is kept), keyed `type:id`. */
    async mailSources(): Promise<Map<string, { ref: string; rfcId: string | null }>> {
      const rows = await many<{ item_type: string; item_id: string; ref: string; rfc_id: string | null }>("SELECT item_type, item_id, ref, rfc_id FROM source_links WHERE kind = 'mail' AND item_type IN ('date', 'card') ORDER BY rfc_id IS NULL, id DESC");
      // Same preference as mailSource(): a link with an RFC Message-ID first, then the newest; first row per item wins.
      const out = new Map<string, { ref: string; rfcId: string | null }>();
      for (const r of rows) { const k = `${r.item_type}:${r.item_id}`; if (!out.has(k)) out.set(k, { ref: r.ref, rfcId: r.rfc_id }); }
      return out;
    },
    async mailSource(itemType: ItemType, itemId: string): Promise<{ ref: string; rfcId: string | null } | null> {
      const r = await one<{ ref: string; rfc_id: string | null }>("SELECT ref, rfc_id FROM source_links WHERE item_type = ? AND item_id = ? AND kind = 'mail' ORDER BY rfc_id IS NULL, id DESC LIMIT 1", itemType, itemId);
      return r ? { ref: r.ref, rfcId: r.rfc_id } : null;
    },
    getCardByKey: (key: string) => one<CardRow>("SELECT * FROM cards WHERE system_key = ?", key),

    // Summaries
    async createSummary(input: { text: string; kidId?: string | null; groupName?: string | null; source?: SourceLink; links?: { type: "date" | "card"; id: string }[] }): Promise<SummaryRow> {
      const text = input.text.trim();
      if (!text || text.length > 4000) throw new ValidationError("summary text required (max 4000)");
      if ((input.groupName?.length ?? 0) > 100) throw new ValidationError("group name too long");
      await assertKid(input.kidId);
      const id = newId();
      await db.prepare("INSERT INTO summaries (id, text, kid_id, group_name, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(id, text, input.kidId ?? null, input.groupName ?? null, nowIso()).run();
      if (input.source) await addSourceLink("summary", id, input.source);
      for (const l of input.links ?? []) {
        await db.prepare("INSERT OR IGNORE INTO summary_links (summary_id, item_type, item_id) VALUES (?, ?, ?)").bind(id, l.type, l.id).run();
      }
      return (await one<SummaryRow>("SELECT * FROM summaries WHERE id = ?", id))!;
    },
    getSummary: (id: string) => one<SummaryRow>("SELECT * FROM summaries WHERE id = ?", id),
    summaryLinks: (id: string) =>
      many<{ item_type: "date" | "card"; item_id: string }>("SELECT item_type, item_id FROM summary_links WHERE summary_id = ? ORDER BY item_type, item_id", id),

    // Review items
    /** The review item (any state) holding the proposal for this pair of existing Date and proposed item, or null (HC-55). */
    findPossibleDuplicate: (pairKey: string) =>
      one<ReviewItemRow>("SELECT * FROM review_items WHERE reason = 'possible_duplicate' AND json_extract(payload, '$.pairKey') = ? LIMIT 1", pairKey),
    getReviewItem: (id: string) => one<ReviewItemRow>("SELECT * FROM review_items WHERE id = ?", id),
    listReviewItems: (state?: ReviewState) =>
      state
        ? many<ReviewItemRow>("SELECT * FROM review_items WHERE state = ? ORDER BY created_at, id", state)
        : many<ReviewItemRow>("SELECT * FROM review_items ORDER BY created_at, id"),
    async setReviewState(id: string, state: ReviewState): Promise<boolean> {
      const r = await db.prepare("UPDATE review_items SET state = ? WHERE id = ?").bind(state, id).run();
      return r.meta.changes === 1;
    },

    // Run reports (storage only; display is HC-8b)
    async createRunReport(input: { automation: string; startedAt?: string }): Promise<RunReportRow> {
      const id = newId();
      await db.prepare("INSERT INTO run_reports (id, automation, started_at) VALUES (?, ?, ?)").bind(id, input.automation, input.startedAt ?? nowIso()).run();
      return (await getRunReport(id))!;
    },
    async updateRunReport(id: string, patch: { finishedAt?: string; status?: string; counts?: Record<string, number>; errors?: string[]; tokensIn?: number; tokensOut?: number }): Promise<RunReportRow | null> {
      const cur = await getRunReport(id);
      if (!cur) return null;
      await db.prepare("UPDATE run_reports SET finished_at = ?, status = ?, counts = ?, errors = ?, tokens_in = ?, tokens_out = ? WHERE id = ?").bind(
        patch.finishedAt ?? cur.finished_at, patch.status ?? cur.status, JSON.stringify(patch.counts ?? cur.counts),
        JSON.stringify(patch.errors ?? cur.errors), patch.tokensIn ?? cur.tokens_in, patch.tokensOut ?? cur.tokens_out, id,
      ).run();
      return getRunReport(id);
    },
    async listRunReports(): Promise<RunReportRow[]> {
      return (await many<Raw>("SELECT * FROM run_reports ORDER BY started_at, rowid")).map(toRun);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
