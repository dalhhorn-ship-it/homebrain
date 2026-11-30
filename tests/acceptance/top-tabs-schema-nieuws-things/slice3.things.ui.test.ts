// HC-35 slice 3 rendering (PRD top-tabs-schema-nieuws-things, criteria 9, 10, 13, 14): the "Things to do" top tab. The brief is stored
// through the real automation endpoint and the real GET JSON is fed back as the /uitjes poll fixture (as in the HC-31 suite). The
// renderer has no DOM: the vnode tree is serialised to markup. A card = the smallest list item or article holding the item's text.
// Not locked (manifest questions): card markup, how the title is cut from the item text, the exact "geen link" casing beyond the PRD's.
import { afterEach, describe, expect, it, vi } from "vitest";
import { attr, deepLink, isCurrent, meerHas, tabBtn, tags, textOfHtml } from "./helpers";
import { cardHtml, things } from "./things";
import { BRIEF } from "../uitjes-ideas/helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));
afterEach(() => { vi.unstubAllGlobals(); });

const bron = (card: string) => tags(card, "a").filter((a) => textOfHtml(a.inner) === "Bron");
const MIXED = `## Plannen

- Evil Place [x](javascript:alert(1))
- Data Place [y](data:text/html,hello)
- Plain Place without any link
- Two Links Place [a](https://first.example/a) en [b](https://second.example/b)
- File Place [f](ftp://files.example.com/a)
`;

describe("HC-35 slice 3: idea cards", () => {
  it("c9: every list item of the brief (numbered and bullet) shows as a card with its text, in order", async () => {
    const { html } = await things(BRIEF);
    const h = html();
    for (const n of ["Zoo Example", "Museum Sample", "Pancake Boat", "Indoor pool", "Library story hour", "Movie"]) expect(cardHtml(h, n), `card for ${n}`).toBeTruthy();
    const t = textOfHtml(h);
    expect(t.indexOf("Zoo Example")).toBeLessThan(t.indexOf("Museum Sample"));
    expect(t.indexOf("Museum Sample")).toBeLessThan(t.indexOf("Indoor pool"));
  });

  it("c9: an item with an http/https link shows a link 'Bron' to that URL that opens in a new tab with rel noopener noreferrer", async () => {
    const { html } = await things(BRIEF);
    const h = html();
    const expected: Record<string, string> = {
      "Zoo Example": "https://example.com/x", "Museum Sample": "https://museum.example.org/visit?a=1&b=2",
      "Pancake Boat": "http://pancakes.example.net/menu", "Indoor pool": "https://pool.example.com/",
    };
    for (const [title, href] of Object.entries(expected)) {
      const card = cardHtml(h, title)!;
      expect(card, `card ${title}`).toBeTruthy();
      const a = bron(card);
      expect(a, `one Bron link in ${title}`).toHaveLength(1);
      expect(attr(a[0].attrs, "href")).toBe(href);
      expect(attr(a[0].attrs, "target")).toBe("_blank");
      expect((attr(a[0].attrs, "rel") ?? "").split(/\s+/).sort()).toEqual(["noopener", "noreferrer"]);
    }
  });

  it("c9: with several links in one item the first http/https link is the Bron", async () => {
    const { html } = await things(MIXED);
    const a = bron(cardHtml(html(), "Two Links Place")!);
    expect(a).toHaveLength(1);
    expect(attr(a[0].attrs, "href")).toBe("https://first.example/a");
  });

  it("c10: an item without a valid http/https link shows 'geen link' and no Bron", async () => {
    const { html } = await things(BRIEF);
    for (const n of ["Library story hour"]) {
      const card = cardHtml(html(), n)!;
      expect(card, `card ${n}`).toBeTruthy();
      expect(textOfHtml(card)).toMatch(/geen link/i);
      expect(bron(card)).toHaveLength(0);
    }
  });

  it("c10: javascript:, data: and ftp: links never become links; those items say 'geen link'", async () => {
    const { html } = await things(MIXED);
    const h = html();
    for (const n of ["Evil Place", "Data Place", "Plain Place", "File Place"]) {
      const card = cardHtml(h, n)!;
      expect(card, `card ${n}`).toBeTruthy();
      expect(textOfHtml(card), n).toMatch(/geen link/i);
      expect(bron(card), n).toHaveLength(0);
    }
    expect(h).not.toMatch(/href="\s*(javascript|data|ftp):/i);
    expect(tags(h, "a").filter((a) => /^(javascript|data|ftp):/i.test(attr(a.attrs, "href") ?? ""))).toHaveLength(0);
  });

  it("c13: a brief without list items renders its headings and paragraphs, with no card, no 'geen link' and no '+ Agenda'", async () => {
    const { m, html } = await things("## Weather\n\nSunny all weekend.\n");
    const h = html();
    expect(textOfHtml(h)).toContain("Sunny all weekend");
    expect(tags(h, "h2").map((x) => textOfHtml(x.inner)).join(" ")).toContain("Weather");
    expect(textOfHtml(h)).not.toMatch(/geen link/i);
    expect(m.buttons().some((b) => /\+ Agenda/.test(m.text([b])))).toBe(false);
  });

  it("c13: with a brief that has list items, text outside the items (headings, paragraphs) still renders", async () => {
    const { html } = await things(BRIEF);
    const t = textOfHtml(html());
    for (const x of ["Weekend family plans", "Weather", "Saturday dry, Sunday rain from noon."]) expect(t).toContain(x);
  });

  it("c13: with no brief stored the existing empty text shows and nothing breaks", async () => {
    const { m, html } = await things(null);
    const t = textOfHtml(html());
    expect(t).toMatch(/\b(nog|geen)\b/i);
    expect(t).not.toMatch(/undefined|null|NaN|Invalid/i);
    expect(t).not.toContain("Bijgewerkt:");
    expect(m.buttons().some((b) => /\+ Agenda/.test(m.text([b])))).toBe(false);
  });
});

describe("HC-35 slice 3: the Things to do tab", () => {
  it("c14: the top bar labels the tab 'Things to do'; there is no 'Uitjes' tab and Meer lists neither", async () => {
    const { m } = await things(BRIEF);
    expect(tabBtn(m, "Things to do")).toBeTruthy();
    expect(isCurrent(tabBtn(m, "Things to do")!)).toBe(true);
    expect(tabBtn(m, "Uitjes"), "no tab named Uitjes").toBeUndefined();
    await (await import("./helpers")).gotoTop(m, "Meer");
    expect(meerHas(m, /^(Uitjes|Things to do)/), "Meer entry for the ideas").toBe(false);
  });

  it("c14: the old section id 'uitjes' (onOpenSection) opens the Things to do tab with the ideas", async () => {
    const { m } = await things(BRIEF);
    await (await import("./helpers")).gotoTop(m, "Overzicht");
    await deepLink(m, "uitjes");
    expect(isCurrent(tabBtn(m, "Things to do")!)).toBe(true);
    expect(m.text()).toContain("Zoo Example");
  });
});
