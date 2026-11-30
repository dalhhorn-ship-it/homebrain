import { describe, expect, it, vi } from "vitest";

vi.mock("preact/hooks", () => ({ useState: (v: unknown) => [v, () => undefined] }));
import { plain, plainError } from "./index";

describe("Automatisering in plain words (HC-32 criterion 46)", () => {
  it("replaces reason codes and mail ids", () => {
    expect(plain("Toets Frans (unknown_group)")).toBe("Toets Frans (onbekende groep)");
    expect(plain("Studiedag low_confidence fx-import-001")).toBe("Studiedag onzeker");
    expect(plain("Studiedag (iets_nieuws)")).toBe("Studiedag");
  });
  it("says an error as words, also for the old '<mail id>:<code>' form", () => {
    expect(plainError("fx-import-001:low_confidence")).toBe("onzeker");
    expect(plainError("fx-import-001:zzz")).toBe("Onbekende fout");
    expect(plainError("Het antwoord was geen geldige JSON.")).toBe("Het antwoord was geen geldige JSON.");
  });
});
