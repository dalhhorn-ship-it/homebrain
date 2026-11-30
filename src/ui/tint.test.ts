// HC-28 c3: day number and name on a holiday / study-day tint keep contrast >= 4.5:1 in both themes (tokens in public/tokens.css + app.css).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("public/tokens.css", "utf8") + readFileSync("public/app.css", "utf8");
const themeBlocks = (theme: "night" | "day") =>
  [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => (theme === "night" ? /:root|data-theme="night"/ : /data-theme="day"/).test(m[1]!)).map((m) => m[2]).join("\n");
const token = (theme: "night" | "day", name: string) => {
  const m = themeBlocks(theme).match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --${name} missing in ${theme}`);
  return m[1]!;
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe("holiday / study-day tint palette", () => {
  for (const theme of ["night", "day"] as const) for (const bg of ["holiday-bg", "study-bg"]) for (const ink of ["ink", "ink-muted"]) {
    it(`${theme}: --${ink} on --${bg} >= 4.5:1`, () => {
      expect(contrast(token(theme, ink), token(theme, bg))).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("tints differ from the plain surface", () => {
    for (const theme of ["night", "day"] as const) for (const bg of ["holiday-bg", "study-bg"]) expect(token(theme, bg)).not.toBe(token(theme, "surface"));
  });
});
