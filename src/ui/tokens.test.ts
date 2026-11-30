// HC-30 c7: the digest email reads src/ui/tokens.ts; public/tokens.css must carry the same colour values.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { darkPalette, lightPalette, type Palette } from "./tokens";

const css = readFileSync("public/tokens.css", "utf8");
const parse = (selector: string): Palette => {
  const m = css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`block ${selector} missing`);
  return Object.fromEntries([...m[1]!.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((x) => [x[1]!, x[2]!]));
};

describe("tokens module vs public/tokens.css", () => {
  it("dark palette matches the night theme", () => expect(darkPalette).toEqual(parse(':root, [data-theme="night"]')));
  it("light palette matches the day theme", () => expect(lightPalette).toEqual(parse('[data-theme="day"]')));
});
