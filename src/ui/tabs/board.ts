// Pure board logic for the Taken tab (scope, filters, optimistic patches). No DOM, no I/O.
import type { Owner } from "../../core/model";
import { addDays, localParts } from "../../platform/clock";
import type { CardView, Column, Me } from "../../features/views/domain/views";

export type Scope = "mine" | "unassigned" | "all";
export type Deadline = "overdue" | "week" | "later" | "none";
export const DEADLINE_LABELS: Record<Deadline, string> = { overdue: "Verlopen", week: "Deze week", later: "Later", none: "Geen" };
export interface Filters { kidId: string | null; owner: Owner | null; deadline: Deadline | null }
export const NO_FILTERS: Filters = { kidId: null, owner: null, deadline: null };

/** Fields the PATCH /cards/:id API accepts. `placeAfter`: id to sit below, null = top of the column. */
export interface CardPatch { column?: Column; owner?: Owner; title?: string; notes?: string; due?: string | null; kidId?: string | null; placeAfter?: string | null }

export const inScope = (c: CardView, scope: Scope, me: Me): boolean =>
  scope === "all" || (scope === "mine" ? c.owner === me : c.owner === "Unassigned");

export function deadlineBucket(due: string | null, today: string): Deadline {
  if (!due) return "none";
  if (due < today) return "overdue";
  const weekday = localParts(new Date(`${today}T12:00:00Z`)).weekday; // 1 = Monday
  return due <= addDays(today, 7 - weekday) ? "week" : "later";
}

export function applyFilters(cards: CardView[], f: Filters, today: string): CardView[] {
  return cards.filter((c) => (!f.kidId || c.kidId === f.kidId) && (!f.owner || c.owner === f.owner) && (!f.deadline || deadlineBucket(c.due, today) === f.deadline));
}

/** Show a patch before the server confirms it: merge the fields and, on a move, reposition the card. */
export function applyPatch(cards: CardView[], id: string, patch: CardPatch): CardView[] {
  const card = cards.find((c) => c.id === id);
  if (!card) return cards;
  const { placeAfter, column, ...fields } = patch;
  const next: CardView = { ...card, ...fields, ...(column ? { column, done: column === "done" } : {}) };
  if (column === undefined && placeAfter === undefined) return cards.map((c) => (c.id === id ? next : c));
  const rest = cards.filter((c) => c.id !== id);
  let at = rest.length;
  if (placeAfter === null) { const i = rest.findIndex((c) => c.column === next.column); if (i >= 0) at = i; }
  else if (placeAfter !== undefined) { const i = rest.findIndex((c) => c.id === placeAfter); if (i >= 0) at = i + 1; }
  return [...rest.slice(0, at), next, ...rest.slice(at)];
}
