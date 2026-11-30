import { describe, expect, it } from "vitest";
import { parseSummary, summaryLine, LINK_NOTE } from "./summary-text";

const BODY = "- Studiedag op 3 december.\n- Neem [link verwijderd] mee naar school.\nWat we ermee deden: 2 Dates, 1 Card, 0 voor controle, 3 verwijderd omdat voorbij.";

describe("parseSummary", () => {
  it("splits bullets from the 'what we did' line and drops the dashes", () => {
    const p = parseSummary(BODY);
    expect(p.bullets).toEqual(["Studiedag op 3 december.", `Neem ${LINK_NOTE} mee naar school.`]);
    expect(p.did).toBe("Wat we ermee deden: 2 data, 1 taak, 0 voor controle, 3 verwijderd omdat voorbij.");
  });
  it("says datum/taak in the singular and keeps unknown text as lead lines", () => {
    const p = parseSummary("Hoi allemaal\nWat we ermee deden: Niets nieuws: 0 Dates, 0 Cards, 1 verwijderd omdat voorbij.\nWat we ermee deden: 1 Date, 3 Cards, 0 voor controle, 0 verwijderd omdat voorbij.");
    expect(p.lead).toEqual(["Hoi allemaal"]);
    expect(p.did).toContain("1 datum, 3 taken");
  });
  it("never produces markup: the text stays as it is for the caller to render as text", () => {
    expect(parseSummary("- <img src=x onerror=alert(1)>").bullets).toEqual(["<img src=x onerror=alert(1)>"]);
  });
  it("handles empty and missing text", () => {
    expect(parseSummary("")).toEqual({ lead: [], bullets: [], did: null });
    expect(summaryLine(null)).toBeNull();
  });
  it("summaryLine is the first bullet, shortened", () => {
    expect(summaryLine(BODY)).toBe("Studiedag op 3 december.");
    expect(summaryLine(`- ${"x".repeat(300)}`, 20)).toHaveLength(20);
  });
});
