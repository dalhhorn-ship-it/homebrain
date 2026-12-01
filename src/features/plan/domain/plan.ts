// + Plan domain: type templates, form validation, saving a Date with its prep cards, drafts and projects.
// Pure helpers plus small services over the core store; the clock and ids are passed in.
import { z } from "zod";
import { OWNERS, VISIBILITIES, ValidationError, isRealCivil, type CardType, type DateKind, type Owner, type Visibility } from "../../../core/model";
import type { Store } from "../../../core/store";
import type { Db } from "../../../platform/db";
import { localParts } from "../../../platform/clock";
import { cardSig, practiceMoments, practiceTitle } from "../../../core/practice";

export const PLAN_TYPES = ["verjaardag", "bezoek", "feest", "uitje", "afspraak", "toets", "studiedag", "anders"] as const;
export type PlanType = (typeof PLAN_TYPES)[number];
export const WHO = ["family", "child", "parent"] as const;
export type Who = (typeof WHO)[number];

export const TYPE_LABELS: Record<PlanType, string> = {
  verjaardag: "Verjaardag", bezoek: "Bezoek", feest: "Feest", uitje: "Uitje", afspraak: "Afspraak", toets: "Toets", studiedag: "Studiedag", anders: "Anders",
};
export const KIND_OF: Record<PlanType, DateKind> = {
  verjaardag: "birthday", bezoek: "event", feest: "event", uitje: "event", afspraak: "event", toets: "test", studiedag: "study_day", anders: "other",
};
/** Default calendar level per type; the parent can change it in the form. */
export const DEFAULT_LEVEL: Record<PlanType, Visibility> = {
  verjaardag: "family", bezoek: "family", feest: "family", uitje: "family", afspraak: "cockpit", toets: "cockpit", studiedag: "family", anders: "cockpit",
};

export interface TemplateCard { title: string; type: CardType; daysBefore: number }
/** Prep cards a type suggests; "{titel}" is replaced by the plan title. All are optional: the parent ticks them. */
export const TEMPLATES: Record<PlanType, TemplateCard[]> = {
  verjaardag: [
    { title: "Cadeau kopen voor {titel}", type: "taak", daysBefore: 3 },
    { title: "Kaart schrijven voor {titel}", type: "taak", daysBefore: 1 },
  ],
  bezoek: [
    { title: "Boodschappen doen voor {titel}", type: "taak", daysBefore: 1 },
    { title: "Huis opruimen voor {titel}", type: "taak", daysBefore: 0 },
  ],
  feest: [
    { title: "Cadeau of kaart voor {titel}", type: "taak", daysBefore: 3 },
    { title: "Aanmelden voor {titel}", type: "taak", daysBefore: 7 },
  ],
  uitje: [
    { title: "Lunchpakket en drinken meegeven: {titel}", type: "meenemen", daysBefore: 0 },
    { title: "Toestemming of geld regelen: {titel}", type: "taak", daysBefore: 3 },
  ],
  afspraak: [{ title: "Voorbereiden: {titel}", type: "taak", daysBefore: 1 }],
  toets: [
    // Counts only: templateFor() takes the real dates and titles from practiceMoments (HC-36).
    { title: "Oefenen: {titel}", type: "oefenen", daysBefore: 10 },
    { title: "Oefenen: {titel}", type: "oefenen", daysBefore: 5 },
    { title: "Herhalen: {titel}", type: "oefenen", daysBefore: 1 },
  ],
  studiedag: [{ title: "Opvang regelen: {titel}", type: "taak", daysBefore: 7 }],
  anders: [],
};

export const DRAFT_REASON = "Concept uit Plan: controleer en vul aan";
export const fillTitle = (t: string, title: string): string => t.replace("{titel}", title).slice(0, 500);

export { cardSig };

const civil = z.string().refine(isRealCivil, "not a real date");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM");
const cardIn = z.object({
  title: z.string().trim().min(1).max(500),
  owner: z.enum(OWNERS).default("Unassigned"),
  type: z.enum(["taak", "oefenen", "meenemen"]).default("taak"),
  due: civil.nullish(),
}).strict();

export const planBody = z.object({
  title: z.string().trim().min(1).max(500),
  date: civil,
  endDate: civil.nullish(),
  time: clock.nullish(),
  endTime: clock.nullish(),
  who: z.enum(WHO),
  kidId: z.string().max(100).nullish(),
  type: z.enum(PLAN_TYPES),
  level: z.enum(VISIBILITIES).optional(),
  cards: z.array(cardIn).max(20).default([]),
  projectId: z.string().max(100).nullish(),
  /** Optional plain-text notes (HC-35), e.g. the source link of a Things to do idea. */
  notes: z.string().trim().max(1000).default(""),
}).strict();
export type PlanBody = z.infer<typeof planBody>;

/** Amsterdam wall-clock to a UTC instant (offset found by checking the candidate against localParts). */
export function localToUtc(date: string, time: string): string {
  const want = Date.parse(`${date}T${time}:00Z`);
  let ms = want;
  for (let i = 0; i < 3; i++) {
    const p = localParts(new Date(ms));
    const diff = want - Date.parse(`${p.date}T${p.time}:00Z`);
    if (diff === 0) break;
    ms += diff;
  }
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

export function datePieces(b: { date: string; endDate?: string | null; time?: string | null; endTime?: string | null }): { start: string; end: string | null; allDay: boolean } {
  if (b.endDate && b.endDate < b.date) throw new ValidationError("endDate: before start");
  const multi = !!b.endDate && b.endDate !== b.date;
  if (!b.time) return { start: b.date, end: multi ? b.endDate! : null, allDay: true };
  const endDay = b.endDate ?? b.date;
  const end = b.endTime ? localToUtc(endDay, b.endTime) : multi ? localToUtc(endDay, b.time) : null;
  return { start: localToUtc(b.date, b.time), end, allDay: false };
}

const dayBefore = (date: string, n: number): string => new Date(Date.parse(`${date}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
export function templateFor(type: PlanType, title: string, date: string, owner: Owner = "Unassigned", today?: string) {
  if (type === "toets") return practiceMoments(date, today ?? dayBefore(date, 10)).map((m) => ({ title: fillTitle(practiceTitle(m, "{titel}"), title), type: "oefenen" as const, owner, due: m.due }));
  return TEMPLATES[type].map((t) => ({ title: fillTitle(t.title, title), type: t.type, owner, due: dayBefore(date, t.daysBefore) }));
}

export type SaveResult = { kind: "ok"; dateId: string; cardIds: string[] } | { kind: "duplicate"; dateId: string } | { kind: "invalid"; message: string };
export type ProposalResult = { kind: "ok"; reviewId: string } | { kind: "duplicate" } | { kind: "not_found" } | { kind: "invalid"; message: string };

export const draftBody = z.object({ text: z.string() }).strict();
export const undoBody = z.object({ dateId: z.string().min(1).max(100) }).strict();
/** A plan save can be undone for this long (the "Ongedaan maken" message in the app lasts seconds; this is the server-side guard). */
export const UNDO_WINDOW_MS = 15 * 60 * 1000;
export const projectBody = z.object({ name: z.string() }).strict();
export const projectCardsBody = z.object({ cardIds: z.array(z.string().max(100)).min(1).max(50) }).strict();
export const proposalBody = z.object({
  title: z.string().trim().min(1).max(500),
  date: civil,
  endDate: civil.nullish(),
  time: clock.nullish(),
  kind: z.enum(["study_day", "holiday", "birthday", "event", "deadline", "test", "other"]).default("event"),
  kidId: z.string().max(100).nullish(),
  confidence: z.number().min(0).max(1).nullish(),
}).strict();

const issues = (e: z.ZodError) => e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");

export function createPlanService(store: Store, db: Db, now: () => string, newId: () => string = () => crypto.randomUUID()) {
  async function projectExists(id: string): Promise<boolean> {
    return !!(await db.prepare("SELECT 1 AS x FROM projects WHERE id = ?").bind(id).first());
  }
  async function attach(projectId: string, cardIds: string[]): Promise<void> {
    for (const cardId of cardIds) await db.prepare("INSERT OR IGNORE INTO project_cards (project_id, card_id) VALUES (?, ?)").bind(projectId, cardId).run();
  }
  return {
    /** Saves straight to the store: a confirmed Date (source: plan) plus the ticked prep cards. */
    async save(raw: unknown, me: Owner): Promise<SaveResult> {
      const p = planBody.safeParse(raw);
      if (!p.success) return { kind: "invalid", message: issues(p.error) };
      const b = p.data;
      try {
        if (b.who === "child" && !b.kidId) return { kind: "invalid", message: "kidId: required for a child" };
        if (b.who !== "child" && b.kidId) return { kind: "invalid", message: "kidId: only for a child" };
        if (b.projectId && !(await projectExists(b.projectId))) return { kind: "invalid", message: "projectId: unknown" };
        const piece = datePieces(b);
        const ref = newId();
        const { date, created } = await store.createDate({
          title: b.title, ...piece, kind: KIND_OF[b.type], kidId: b.kidId ?? null, visibility: b.level ?? DEFAULT_LEVEL[b.type],
          status: "confirmed", notes: b.notes, source: { kind: "plan", ref },
        });
        if (!created) return { kind: "duplicate", dateId: date.id };
        const cardIds: string[] = [];
        for (const c of b.cards) {
          const owner = c.owner === "Unassigned" && b.who === "parent" ? me : c.owner;
          const { card } = await store.createCard({
            title: c.title, owner, type: c.type, due: c.due ?? b.date, kidId: b.kidId ?? null, column: "todo",
            testDateId: b.type === "toets" ? date.id : null, source: { kind: "plan", ref },
          });
          cardIds.push(card.id);
          await store.addSourceLink("card", card.id, { kind: "plan", ref: cardSig({ title: card.title, owner: card.owner, due: card.due, kidId: card.kid_id }) });
        }
        if (b.projectId) await attach(b.projectId, cardIds);
        return { kind: "ok", dateId: date.id, cardIds };
      } catch (e) {
        if (e instanceof ValidationError) return { kind: "invalid", message: e.message };
        throw e;
      }
    },

    /** Removes what one + Plan save created (HC-32 undo): the Date and its prep cards, found through the shared plan source ref.
     *  Only a Date created by a + Plan save (not a draft proposal, not a mail Date) and only within UNDO_WINDOW_MS; anything else is `not_found`.
     *  Refuses with `changed` (deleting nothing) when a card was touched since the save or a calendar delivery exists for the Date. */
    async undo(dateId: string): Promise<{ kind: "ok"; cards: number } | { kind: "not_found" } | { kind: "changed" }> {
      const d = await db.prepare(
        "SELECT d.created_at AS createdAt, s.ref AS ref FROM dates d JOIN source_links s ON s.item_type = 'date' AND s.item_id = d.id AND s.kind = 'plan' WHERE d.id = ?",
      ).bind(dateId).first<{ createdAt: string; ref: string }>();
      if (!d || d.ref.startsWith("draft:") || Date.parse(now()) - Date.parse(d.createdAt) > UNDO_WINDOW_MS) return { kind: "not_found" };
      if (await db.prepare("SELECT 1 AS x FROM source_links WHERE item_type = 'date' AND item_id = ? AND kind != 'plan'").bind(dateId).first()) return { kind: "not_found" };
      const cards = await db.prepare(
        `SELECT c.id AS id, c.title AS title, c.owner AS owner, c.due AS due, c.kid_id AS kidId, c.notes AS notes, c.status AS status, c."column" AS col,
                (SELECT x.ref FROM source_links x WHERE x.item_type = 'card' AND x.item_id = c.id AND x.ref LIKE 'sig:%') AS sig
         FROM cards c JOIN source_links s ON s.item_type = 'card' AND s.item_id = c.id AND s.kind = 'plan' WHERE s.ref = ?`,
      ).bind(d.ref).all<{ id: string; title: string; owner: string; due: string | null; kidId: string | null; notes: string; status: string; col: string; sig: string | null }>();
      for (const c of cards.results) {
        if (c.col !== "todo" || c.status !== "open" || c.notes !== "") return { kind: "changed" };
        if (c.sig && c.sig !== cardSig(c)) return { kind: "changed" };
      }
      if (await db.prepare("SELECT 1 AS x FROM calendar_events WHERE date_id = ? OR item_key = ?").bind(dateId, dateId).first()) return { kind: "changed" };
      if (await db.prepare("SELECT 1 AS x FROM deliveries WHERE item_key = ?").bind(dateId).first()) return { kind: "changed" };
      const del = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v);
      const stmts = [];
      for (const { id } of cards.results) {
        stmts.push(del("DELETE FROM project_cards WHERE card_id = ?", id));
        stmts.push(del("DELETE FROM review_items WHERE target_type = 'card' AND target_id = ?", id));
        stmts.push(del("DELETE FROM source_links WHERE item_type = 'card' AND item_id = ?", id));
        stmts.push(del("DELETE FROM cards WHERE id = ?", id));
      }
      stmts.push(del("UPDATE cards SET test_date_id = NULL WHERE test_date_id = ?", dateId));
      stmts.push(del("DELETE FROM review_items WHERE target_type = 'date' AND target_id = ? AND reason != 'possible_duplicate'", dateId));
      stmts.push(del("DELETE FROM source_links WHERE item_type = 'date' AND item_id = ?", dateId));
      stmts.push(del("DELETE FROM dates WHERE id = ?", dateId));
      await db.batch(stmts); // one atomic batch: a failure leaves everything in place, so a retry is safe
      return { kind: "ok", cards: cards.results.length };
    },

    async addDraft(text: string): Promise<{ id: string } | null> {
      const t = z.string().trim().min(1).max(1000).safeParse(text);
      if (!t.success) return null;
      const id = newId();
      await db.prepare("INSERT INTO plan_drafts (id, text, state, created_at) VALUES (?, ?, 'open', ?)").bind(id, t.data, now()).run();
      return { id };
    },
    async openDrafts(): Promise<{ id: string; text: string; createdAt: string }[]> {
      const r = await db.prepare("SELECT id, text, created_at AS createdAt FROM plan_drafts WHERE state = 'open' ORDER BY created_at, id").all<{ id: string; text: string; createdAt: string }>();
      return r.results;
    },
    async discardDraft(id: string): Promise<boolean> {
      const r = await db.prepare("UPDATE plan_drafts SET state = 'discarded', processed_at = ? WHERE id = ? AND state = 'open'").bind(now(), id).run();
      return r.meta.changes === 1;
    },
    /** The triage run turns a draft into a proposed Date plus a review item (the pre-filled form in Controleren). */
    async submitProposal(draftId: string, raw: unknown): Promise<ProposalResult> {
      const p = proposalBody.safeParse(raw);
      if (!p.success) return { kind: "invalid", message: issues(p.error) };
      const open = await db.prepare("SELECT 1 AS x FROM plan_drafts WHERE id = ? AND state = 'open'").bind(draftId).first();
      if (!open) return { kind: "not_found" };
      const b = p.data;
      try {
        const piece = datePieces(b);
        const { date, created } = await store.createDate({
          title: b.title, ...piece, kind: b.kind, kidId: b.kidId ?? null, visibility: "cockpit", status: "proposed",
          confidence: b.confidence ?? null, source: { kind: "plan", ref: `draft:${draftId}` },
        });
        await db.prepare("UPDATE plan_drafts SET state = 'processed', processed_at = ? WHERE id = ?").bind(now(), draftId).run();
        if (!created) return { kind: "duplicate" };
        const item = await store.createReviewItem({ targetType: "date", targetId: date.id, reason: DRAFT_REASON, confidence: b.confidence ?? null });
        return { kind: "ok", reviewId: item.id };
      } catch (e) {
        if (e instanceof ValidationError) return { kind: "invalid", message: e.message };
        throw e;
      }
    },

    async createProject(name: string): Promise<{ id: string } | null> {
      const n = z.string().trim().min(1).max(80).safeParse(name);
      if (!n.success) return null;
      const id = newId();
      const r = await db.prepare("INSERT OR IGNORE INTO projects (id, name, created_at) VALUES (?, ?, ?)").bind(id, n.data, now()).run();
      return r.meta.changes === 1 ? { id } : null;
    },
    async listProjects(): Promise<{ id: string; name: string; cardIds: string[] }[]> {
      const ps = (await db.prepare("SELECT id, name FROM projects ORDER BY name").all<{ id: string; name: string }>()).results;
      const links = (await db.prepare("SELECT project_id, card_id FROM project_cards ORDER BY card_id").all<{ project_id: string; card_id: string }>()).results;
      return ps.map((p) => ({ ...p, cardIds: links.filter((l) => l.project_id === p.id).map((l) => l.card_id) }));
    },
    async addCardsToProject(projectId: string, cardIds: string[]): Promise<"ok" | "not_found"> {
      if (!(await projectExists(projectId))) return "not_found";
      for (const id of cardIds) if (!(await store.getCard(id))) return "not_found";
      await attach(projectId, cardIds);
      return "ok";
    },
  };
}
export type PlanService = ReturnType<typeof createPlanService>;
