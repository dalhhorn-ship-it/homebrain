import { describe, expect, it } from "vitest";
import { slotBetween } from "./store";

describe("card position (ADR 0013)", () => {
  it("splits gaps and signals when too small", () => {
    expect(slotBetween(undefined, undefined)).toBe(1024);
    expect(slotBetween(undefined, 10)).toBe(-1014);
    expect(slotBetween(10, undefined)).toBe(1034);
    expect(slotBetween(10, 20)).toBe(15);
    expect(slotBetween(1, 1.0000001)).toBeNull();
  });
});
