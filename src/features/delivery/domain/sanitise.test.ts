import { describe, expect, it } from "vitest";
import { describeEvent, markerOf, sanitiseTitle, TITLE_MAX, validSource } from "./sanitise";

describe("sanitiseTitle (T18)", () => {
  it("strips a forged marker, even nested, in any case", () => {
    expect(sanitiseTitle("Sport [parent-os:key=abc] dag")).toBe("Sport key=abc] dag");
    expect(sanitiseTitle("[parent-[parent-os:os:key=x]")).not.toMatch(/\[parent-os:/i);
    expect(sanitiseTitle("a [PARENT-OS:key=1]")).not.toMatch(/\[parent-os:/i);
  });
  it("caps at 80 characters and removes control characters", () => {
    expect(sanitiseTitle("x".repeat(200))).toHaveLength(TITLE_MAX);
    const dirty = sanitiseTitle("Studie\u0000dag\nmet‮regel\u0085breuk\u007f!");
    expect(dirty).not.toMatch(new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]"));
    expect(dirty).toContain("Studie");
  });
  it("removes links and collapses whitespace", () => {
    const t = sanitiseTitle("Zie   https://evil.example.test/x nu");
    expect(t).not.toContain("evil.example.test");
    expect(t).not.toMatch(/\s{2}/);
  });
});

describe("describeEvent", () => {
  it("is a fixed template whose last line is the marker", () => {
    const d = describeEvent("https://app.example.test", "k-1");
    expect(d.split("\n").at(-1)).toBe(markerOf("k-1"));
    expect(d).toContain("https://app.example.test");
    expect(describeEvent("", "k-2")).toBe(`Bekijk in Parent OS\n[parent-os:key=k-2]`);
  });
  it("adds one Bron line above the app line for a checked http(s) URL, marker still last", () => {
    const d = describeEvent("https://app.example.test", "k-3", "https://www.rijksmuseum.nl/nl/bezoek?a=1");
    expect(d).toBe("Bron: https://www.rijksmuseum.nl/nl/bezoek?a=1\nBekijk in Parent OS: https://app.example.test\n[parent-os:key=k-3]");
  });
  it("drops a source that is not a plain http(s) URL, has whitespace or control characters, is over 500 chars or forges a marker", () => {
    for (const bad of ["javascript:alert(1)", "ftp://x.test/a", "https://x.test/a b", "https://x.test/a\u0001b", "https://x.test/a\nBron: https://evil.test", `https://x.test/${"a".repeat(500)}`, "https://x.test/[parent-os:key=1]", "https://x.test/[PARENT-OS:key=1]", "", "notaurl"]) {
      expect(validSource(bad), bad).toBeNull();
      expect(describeEvent("", "k", bad)).toBe("Bekijk in Parent OS\n[parent-os:key=k]");
    }
    expect(validSource(`https://x.test/${"a".repeat(485)}`)).toHaveLength(500);
  });
});
