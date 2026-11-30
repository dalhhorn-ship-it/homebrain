import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "./markdown";

const hasLink = (s: string) => JSON.stringify(parseInline(s)).includes('"t":"a"');

describe("markdown safety", () => {
  it.each([
    "[x](javascript:alert(1))", "[x](JaVaScRiPt:alert(1))", "[x](data:text/html,hi)", "[x](vbscript:msgbox)",
    "[x](java&#x09;script:alert(1))", '[x](https://a.nl/"onmouseover=1)', "[x](https://a.nl/<b>)", "[[x]](javascript:1)",
  ])("renders %s as text", (s) => { expect(hasLink(s)).toBe(false); });

  it("keeps safe links", () => { expect(hasLink("[x](https://example.com/a)")).toBe(true); });
});

describe("markdown performance", () => {
  it.each([["[", 1], ["*", 1], ["[a](", 1], ["[a](\n\n", 0]])("64 KB of hostile %j is fast", (unit) => {
    const text = unit === "[" ? "[".repeat(65536) : unit === "*" ? "*".repeat(65536) : unit.startsWith("[a](\n") ? "[a](\n\n".repeat(10000) : "[a](".repeat(16384);
    const t = performance.now();
    parseMarkdown(text);
    expect(performance.now() - t).toBeLessThan(200);
  });
});

describe("markdown normal brief", () => {
  it("renders headings, lists and links", () => {
    const b = parseMarkdown("# Titel\n\nTekst met [link](https://x.nl) en **vet**.\n\n- een\n- twee\n");
    expect(b.map((x) => x.t)).toEqual(["h", "p", "ul"]);
    expect(JSON.stringify(b[1])).toContain('"href":"https://x.nl"');
    expect(JSON.stringify(b[1])).toContain('"strong"');
  });
});
