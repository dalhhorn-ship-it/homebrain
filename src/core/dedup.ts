// Deterministic de-dup key: kind + normalised title + start date + child (time of day excluded).
import { localParts } from "../platform/clock";
import type { DateKind } from "./model";

export function normaliseTitle(title: string): string {
  return title
    .normalize("NFD").replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

/** Civil start date: all-day values pass through; datetimes are read in Europe/Amsterdam. */
export function startDateOf(start: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : localParts(new Date(start)).date;
}

export function dedupKey(d: { kind: DateKind; title: string; start: string; kidId?: string | null }): string {
  // A title of only punctuation normalises to "": fall back to the raw text so such dates don't collide.
  const t = normaliseTitle(d.title) || `~${d.title.trim().toLowerCase()}`;
  return [d.kind, t, startDateOf(d.start), d.kidId ?? ""].join("|");
}
