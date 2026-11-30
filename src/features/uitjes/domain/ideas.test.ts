import { describe, expect, it } from "vitest";
import { ideaOf, ideasOf, prefillOf, readDate } from "./ideas";
import { parseInline, parseMarkdown } from "./markdown";

const TODAY = "2026-11-30";
const idea = (s: string) => ideaOf(parseInline(s), TODAY);

describe("readDate", () => {
  it("reads ISO dates, only real ones", () => {
    expect(readDate("Open op 2026-12-12 tot 17:00", TODAY)).toBe("2026-12-12");
    expect(readDate("2026-02-30", TODAY)).toBeNull();
    expect(readDate("Tuinen https://example.com/agenda/2026-12-12/ openen", TODAY)).toBeNull();
    expect(readDate("https://example.com/2026-12-12/ open op 2026-12-14", TODAY)).toBe("2026-12-14");
  });
  it("reads Dutch dates with or without weekday, month abbreviation, full name or year", () => {
    expect(readDate("za 12 dec", TODAY)).toBe("2026-12-12");
    expect(readDate("Zaterdag 12 december", TODAY)).toBe("2026-12-12");
    expect(readDate("12 dec 2027", TODAY)).toBe("2027-12-12");
    expect(readDate("zo 3 jan", TODAY)).toBe("2027-01-03"); // no year, over 31 days past this year: next year
    expect(readDate("do 5 mrt", TODAY)).toBe("2027-03-05");
    expect(readDate("1 mei", "2026-05-20")).toBe("2026-05-01"); // within 31 days past: still this year
    expect(readDate("30 nov", TODAY)).toBe("2026-11-30");
    expect(readDate("12 sept.", "2026-08-01")).toBe("2026-09-12");
  });
  it("reads nothing from times, ranges or impossible dates", () => {
    expect(readDate("open 10-17 uur, 5 euro", TODAY)).toBeNull();
    expect(readDate("31 feb", TODAY)).toBeNull();
    expect(readDate("Geen datum, wel leuk", TODAY)).toBeNull();
    expect(readDate("12 decennia", TODAY)).toBeNull();
  });
});

describe("ideaOf", () => {
  it("takes the first link node as Bron and the leading bold text as the title", () => {
    const i = idea("**Rijksmuseum** za 12 dec - [Bezoek](https://www.rijksmuseum.nl/nl/bezoek) en [ander](https://x.test)");
    expect(i).toMatchObject({ title: "Rijksmuseum", href: "https://www.rijksmuseum.nl/nl/bezoek", date: "2026-12-12" });
  });
  it("falls back to a bare http(s) URL, then to none", () => {
    expect(idea("Dierentuin, zie https://www.artis.nl/nl.").href).toBe("https://www.artis.nl/nl");
    expect(idea("Dierentuin zonder link").href).toBeNull();
  });
  it("never links javascript:, data: or other schemes", () => {
    for (const s of ["Trap [klik](javascript:alert(1))", "javascript:alert(1)", "data:text/html,<b>x</b>", "ftp://x.test/a", "[x](ftp://x.test)", "file:///etc/passwd"]) expect(idea(s).href, s).toBeNull();
  });
  it("title: first link label without bold, else text up to ' - ' or ':', plain, capped at 120", () => {
    expect(idea("[Naturalis](https://naturalis.nl) open 10-17").title).toBe("Naturalis");
    expect(idea("Pannenkoeken eten: bij Boerderij X").title).toBe("Pannenkoeken eten");
    expect(idea("Schaatsen - Jaap Eden").title).toBe("Schaatsen");
    expect(idea("*x*".repeat(5) + " " + "a".repeat(300)).title.length).toBeLessThanOrEqual(120);
    expect(idea("<b>Gevaarlijk</b> - tekst").title).toBe("<b>Gevaarlijk</b>"); // plain text: the UI renders it escaped
  });
});

describe("ideasOf", () => {
  const md = "# Uitjes\n\nIntro tekst.\n\n- **A** za 12 dec [Bron](https://a.test)\n- B zonder link\n\n1. C https://c.test/x\n\nSlot.";
  it("turns each list item (bullet or numbered) into an idea and passes headings and paragraphs through", () => {
    const s = ideasOf(parseMarkdown(md), TODAY);
    expect(s.map((x) => (x.t === "block" ? x.block.t : x.idea.title))).toEqual(["h", "p", "A", "B zonder link", "C", "p"]);
    expect(s.filter((x) => x.t === "idea")).toHaveLength(3);
  });
  it("a brief without list items has no ideas; empty text gives nothing", () => {
    expect(ideasOf(parseMarkdown("Alleen een alinea."), TODAY).every((x) => x.t === "block")).toBe(true);
    expect(ideasOf(parseMarkdown(""), TODAY)).toEqual([]);
  });
});

describe("prefillOf", () => {
  it("title, type uitje, the link in the notes, the date only when read", () => {
    expect(prefillOf(idea("**Artis** za 12 dec [Bron](https://www.artis.nl)"))).toEqual({ title: "Artis", type: "uitje", date: "2026-12-12", notes: "Bron: https://www.artis.nl" });
    const p = prefillOf(idea("Park zonder datum"));
    expect(p).toEqual({ title: "Park zonder datum", type: "uitje", notes: "" });
    expect("date" in p).toBe(false);
  });
  it("title is the item's own text, not the link label, URL or date", () => {
    const a = prefillOf(idea("Pannenkoekenboot, za 12 dec. [Info](https://pb.example.com/menu)"));
    expect(a.title).toBe("Pannenkoekenboot");
    expect(a).toMatchObject({ date: "2026-12-12", notes: "Bron: https://pb.example.com/menu" });
    expect(prefillOf(idea("**Naam** - tekst [link](https://x.example.com)")).title).toBe("Naam");
    expect(prefillOf(idea("Speeltuin - leuk [link](https://x.example.com)")).title).toBe("Speeltuin");
    const bare = prefillOf(idea("https://www.artis.nl/tickets")).title;
    expect(bare).not.toMatch(/https?:/);
  });
});
