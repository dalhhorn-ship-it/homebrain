// HC-51 (ADR 0020): a Date held back as a possible duplicate. The proposal is stored on its review item; this module holds
// the payload contract, the fill rule shared by list and merge, and the one path that turns a proposal into a Date plus
// practice cards (triage creates through it, and so does "Apart houden").
import { z } from "zod";
import { DATE_KINDS, VISIBILITIES, type DateRow } from "./model";
import { dedupKey, startDateOf } from "./dedup";
import { practiceKey, practiceMoments, practiceTitle } from "./practice";
import type { Store } from "./store";

export const FILL_FIELDS = ["kind", "tijd", "notitie", "bron", "oefenkaarten"] as const;
export type FillField = (typeof FILL_FIELDS)[number];

const proposedSchema = z.object({
  title: z.string().min(1).max(500),
  kind: z.enum(DATE_KINDS),
  start: z.string().max(40),
  end: z.string().max(40).nullable(),
  allDay: z.boolean(),
  kidId: z.string().max(100).nullable(),
  notes: z.string().max(1000).default(""),
  attend: z.boolean().default(false),
  visibility: z.enum(VISIBILITIES).default("cockpit"),
  confidence: z.number().min(0).max(1).nullable(),
  source: z.object({ kind: z.enum(["mail", "import"]), ref: z.string().min(1).max(300), rfcId: z.string().max(300).nullish() }),
  /** The group tag the mail named; with no kid it raises unknown_group when the item is created. */
  group: z.string().max(100).nullable().default(null),
  ambiguous: z.boolean().default(false),
});
export const duplicatePayload = z.object({
  pairKey: z.string().max(600), score: z.number(), proposed: proposedSchema, decision: z.enum(["merge", "apart"]).optional(),
});
export type ProposedDate = z.infer<typeof proposedSchema>;
export type DuplicatePayload = z.infer<typeof duplicatePayload>;

export const pairKeyOf = (existingId: string, p: Pick<ProposedDate, "kind" | "title" | "start" | "kidId">): string =>
  `${existingId}|${dedupKey({ kind: p.kind, title: p.title, start: p.start, kidId: p.kidId })}`;

/** Fields "Samenvoegen" will fill on the existing Date (it never overwrites). One function for the card preview and the merge. */
export function mergeFill(
  existing: { kidId: string | null; allDay: boolean; end: string | null; notes: string; hasMailSource: boolean; missingCards: boolean },
  proposed: { kidId: string | null; allDay: boolean; notes: string },
): FillField[] {
  const out: FillField[] = [];
  if (!existing.kidId && proposed.kidId) out.push("kind");
  if (existing.allDay && !proposed.allDay && !existing.end) out.push("tijd");
  if (!existing.notes && proposed.notes) out.push("notitie");
  if (!existing.hasMailSource) out.push("bron");
  if (existing.missingCards) out.push("oefenkaarten");
  return out;
}

/** True when a future test has no practice cards yet (none for a past test or another kind). */
export const practiceMissing = (d: Pick<DateRow, "kind" | "start">, hasCards: boolean, today: string): boolean =>
  d.kind === "test" && !hasCards && practiceMoments(startDateOf(d.start), today).length > 0;

/** Creates the practice cards of a test from its dedup key. Safe to repeat: system keys make a second call a no-op. */
export async function createPracticeCards(
  store: Store, date: Pick<DateRow, "id" | "title" | "dedup_key" | "start">, kidId: string | null, today: string, source?: ProposedDate["source"],
): Promise<{ id: string; created: boolean }[]> {
  const out: { id: string; created: boolean }[] = [];
  for (const m of practiceMoments(startDateOf(date.start), today)) {
    const c = await store.createCard({
      title: practiceTitle(m, date.title), type: "oefenen", due: m.due, kidId, testDateId: date.id,
      systemKey: practiceKey(date.dedup_key, m.index), source,
    });
    out.push({ id: c.card.id, created: c.created });
  }
  return out;
}

/** Creates the proposed Date (exact dedup still applies) plus, for a test, its practice cards (unless `withCards` is false). */
export async function createProposedDate(store: Store, p: ProposedDate, today: string, withCards = true, keySuffix?: string) {
  const { date, created } = await store.createDate({
    title: p.title, kind: p.kind, kidId: p.kidId, allDay: p.allDay, confidence: p.confidence, attend: p.attend, visibility: p.visibility,
    start: p.start, end: p.end, notes: p.notes, source: p.source,
  }, { keySuffix });
  const cards = p.kind === "test" && withCards ? await createPracticeCards(store, date, p.kidId, today, p.source) : [];
  return { date, created, cards };
}

/** Short stable token from a pair key: the distinct dedup-key part of a Date kept apart from an equal-key Date. */
export function pairSuffix(pairKey: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < pairKey.length; i++) { h ^= pairKey.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
