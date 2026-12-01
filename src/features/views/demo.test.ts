import { describe, expect, it } from "vitest";
import { holidayName } from "./demo";

describe("demo holiday name (TD-022)", () => {
  it("follows the month the holiday starts in", () => {
    expect(holidayName("2026-12-21")).toBe("Kerstvakantie");
    expect(holidayName("2026-10-17")).toBe("Herfstvakantie");
    expect(holidayName("2027-02-20")).toBe("Voorjaarsvakantie");
    expect(holidayName("2026-03-05")).toBe("Vakantie");
  });
});
