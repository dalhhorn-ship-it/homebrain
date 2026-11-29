import { describe, expect, it } from "vitest";
import { describeEvent, markerOf, sanitiseTitle, TITLE_MAX } from "./sanitise";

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
});
