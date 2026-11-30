// HC-40 acceptance helpers (PRD wallboard-both-kids, on top of HC-37 / ADR 0016). Public surface only: createTestApp(), HTTP, the static wall
// page source, the Shell through the test renderer. Everything the PRD leaves to the architect (combined wall read, app data route) is NOT
// assumed: Allebei is composed from two single-kid reads (GET /api/wall/week?kid=), which the PRD allows and ADR 0016 names.
import { expect } from "vitest";
export * from "../wallboard-my-week/helpers";
import { flat, wallSource } from "../wallboard-my-week/helpers";

/** The shipped wall page (html + scripts + styles) offers "Allebei": the marker every Part A source check starts from. */
export function allebeiPage(): string {
  const src = wallSource();
  expect(src, "the wall page offers 'Allebei'").toContain("Allebei");
  return src;
}
export const css = (src: string) => [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n") + "\n" + src;
export const names = (b: any): string[] => (b?.kids ?? []).map((k: any) => k.name);
export { flat };
