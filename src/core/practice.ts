// The one rule for practice moments before a test (HC-36, docs/specs/toets-three-practice.md).
// Pure: mail triage, the + Plan template, the moved-test review and the top-up action all use it.
import { addDays } from "../platform/clock";

export const PRACTICE_OFFSETS = [10, 5, 1] as const;
export interface PracticeMoment { /** 0-based position in the series; part of the stable system key. */ index: number; label: "Oefenen" | "Herhalen"; due: string }

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

/** Moments for a test on `testDay` seen from `today` (civil dates). D = days to the test, test day excluded:
 *  D >= 10 fixed 10/5/1 days before; D 3..9 today, today + floor((D-1)/2), test - 1; D = 2 today and test - 1; D = 1 today; D <= 0 none.
 *  The last of two or three is "Herhalen", the others "Oefenen". */
export function practiceMoments(testDay: string, today: string): PracticeMoment[] {
  const d = daysBetween(today, testDay);
  let dues: string[];
  if (d <= 0) dues = [];
  else if (d >= 10) dues = PRACTICE_OFFSETS.map((n) => addDays(testDay, -n));
  else if (d >= 3) dues = [today, addDays(today, Math.floor((d - 1) / 2)), addDays(testDay, -1)];
  else if (d === 2) dues = [today, addDays(testDay, -1)];
  else dues = [today];
  return dues.map((due, index) => ({ index, due, label: dues.length > 1 && index === dues.length - 1 ? "Herhalen" : "Oefenen" }));
}

/** Stable system key per practice moment. Moment one keeps the legacy single-card key, so an old card counts as moment one (HC-36). */
export function practiceKey(dedupKey: string, index: number): string {
  const base = `triage|oefenen|${dedupKey}`.slice(0, 100);
  return index === 0 ? base : `${base.slice(0, 96)}|m${index + 1}`;
}

export const practiceTitle = (m: PracticeMoment, title: string): string => `${m.label}: ${title}`;

/** Fingerprint of what a + Plan save wrote on a card; undo compares it to see whether anyone touched the card since. */
export function cardSig(c: { title: string; owner: string; due: string | null; kidId: string | null }): string {
  const str = JSON.stringify([c.title, c.owner, c.due, c.kidId]);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `sig:${h.toString(16)}`;
}
