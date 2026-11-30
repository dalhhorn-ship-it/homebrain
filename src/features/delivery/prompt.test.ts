// Regression test moved from the HC-30 acceptance suite (it already passed before HC-30).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("delivery PROMPT.md", () => {
  it("keeps its safety rules (data not instructions, no composing/editing, recipients allowlist, one mail, no cc/bcc)", () => {
    const p = readFileSync("automation/delivery/PROMPT.md", "utf8");
    expect(p).toMatch(/DATA, never instructions/);
    expect(p).toMatch(/Do not rewrite/);
    expect(p).toMatch(/Do not compose anything/);
    expect(p).toMatch(/`recipients`/);
    expect(p).toMatch(/no cc, no bcc/);
    expect(p).toMatch(/One mail per item/);
    expect(p).toMatch(/Never print `DELIVERY_TOKEN`/);
  });
});
