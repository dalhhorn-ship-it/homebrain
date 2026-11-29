import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Allowlist: file -> reason. Empty; no identifier or comment keeps the old name.
const ALLOW: Record<string, string> = {};

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("rebrand: no old product name in src/ and public/", () => {
  it("has no 'Home Copilot' / 'HomeCopilot' matches outside the allowlist", () => {
    const hits = [...walk("src"), ...walk("public")]
      .filter((f) => !f.endsWith("rebrand.test.ts") && !(f in ALLOW))
      .filter((f) => /home[ -]?copilot/i.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
