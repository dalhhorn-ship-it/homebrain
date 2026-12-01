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

// HC-51 near-duplicate matching: simple and explainable (no ML). Titles compare by normalised token overlap.
export const NEAR_THRESHOLD = 0.6;
/** Words that carry no identity: articles, filler and school group words ("groep 6", "klas"). Tuned on the 2026-12-01 fixture. */
const STOPWORDS = new Set(["de", "het", "een", "en", "van", "voor", "op", "in", "met", "aan", "bij", "om", "te", "is", "groep", "klas", "les", "dag"]);

/** Lowercase, accent-free word tokens without stopwords and bare group numbers/letters ("6", "6b"). */
export function titleTokens(title: string): string[] {
  const words = title.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    if (STOPWORDS.has(w) || /^\d{1,2}[a-z]?$/.test(w) || out.includes(w)) continue;
    out.push(w);
  }
  return out;
}

type NearItem = { kind: DateKind; title: string; start: string; kidId?: string | null };
const kindsMatch = (a: DateKind, b: DateKind): boolean => {
  const pair = [a, b].sort().join("/");
  return pair === "test/test" || pair === "event/event" || pair === "event/test";
};

/** Score in (0, 1] when `b` looks like the same item as `a`, else null. Rules: same civil day, kid equal or either empty,
 *  test/test, event/event or test/event, and titles that overlap (coefficient >= 0.6 with a shared token) or contain each other. */
export function nearMatch(a: NearItem, b: NearItem): number | null {
  if (startDateOf(a.start) !== startDateOf(b.start)) return null;
  if (a.kidId && b.kidId && a.kidId !== b.kidId) return null;
  if (!kindsMatch(a.kind, b.kind)) return null;
  const na = normaliseTitle(a.title), nb = normaliseTitle(b.title);
  if (!na || !nb) return null;
  const ta = titleTokens(a.title), tb = titleTokens(b.title);
  const shared = ta.filter((t) => tb.includes(t)).length;
  const smaller = Math.min(ta.length, tb.length);
  const overlap = smaller ? shared / smaller : 0;
  if (shared >= 1 && overlap >= NEAR_THRESHOLD) return Math.round(overlap * 100) / 100;
  if (Math.min(na.length, nb.length) >= 4 && (na.includes(nb) || nb.includes(na))) return 1;
  return null;
}
