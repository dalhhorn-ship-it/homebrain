// HC-64 acceptance (PRD digest-mail-fix-past-deadlines), criteria 1-4 and 9. Public surface: buildDigest(DigestInput) -> {subject, text, html}
// (src/features/digest/domain/digest). Criterion 10 is manual. Open points are in manifest.json questions, not tested here.
import { describe, expect, it } from "vitest";
import type { CardRow, DateRow } from "../../../src/core/model";

const APP = "https://app.test";
const card = (o: Partial<CardRow>): CardRow => ({
  position: 0, id: "c", system_key: null, title: "Taak", notes: "", due: null, owner: "Dan", status: "open", column: "todo", type: "taak",
  test_date_id: null, kid_id: null, created_at: "2026-12-01T00:00:00Z", ...o,
} as CardRow);
const date = (o: Partial<DateRow>): DateRow => ({
  id: "d", title: "Schoolfeest", start: "2026-12-08", end: null, all_day: true, kind: "event", kid_id: null, visibility: "family",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-12-01T00:00:00Z", ...o,
});
async function build(over: Record<string, unknown> = {}) {
  const { buildDigest } = await import("../../../src/features/digest/domain/digest");
  return buildDigest({ me: "Dan", slotDate: "2026-12-06", cards: [], dates: [], summaries: [], reviewOpen: 0, runs: [], appUrl: APP + "/", ...over } as any);
}
const week = (over: Record<string, unknown> = {}) => build({
  cards: [card({ id: "t1", title: "Zwemspullen meenemen", owner: "Dan", due: "2026-12-09" }), card({ id: "t2", title: "Formulier invullen", owner: "Partner", due: null })],
  dates: [
    date({ id: "d1", title: "Schoolfeest", start: "2026-12-08", kind: "event" }),
    date({ id: "d2", title: "Rekentoets hoofdstuk 4", start: "2026-12-10", kind: "test", kid_id: "loui" }),
  ],
  ...over,
});
const stripStyle = (html: string) => html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
const styleOf = (tag: string) => /\bstyle\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? "";
const HEADINGS = ["Komende week", "Taken", "Toetsen", "Nog open", "Schoolnieuws", "Automatiseringen"];

/** Slice of the html (after the header) from a section heading to the next section heading. */
function htmlSection(html: string, name: string): string {
  const start = html.search(new RegExp(`>\\s*${name}\\s*<`));
  if (start < 0) return "";
  const rest = html.slice(start + 1);
  const ends = HEADINGS.filter((h) => h !== name).map((h) => rest.search(new RegExp(`>\\s*${h}\\s*<`))).filter((i) => i > 0);
  return rest.slice(0, ends.length ? Math.min(...ends) : undefined);
}
/** Slice of the plain text from a heading line to the next heading line. */
function textSection(text: string, name: string): string {
  const lines = text.split("\n");
  const isHead = (l: string) => HEADINGS.some((h) => l.trim().toLowerCase() === h.toLowerCase());
  const i = lines.findIndex((l) => l.trim().toLowerCase() === name.toLowerCase());
  if (i < 0) return "";
  let j = i + 1;
  while (j < lines.length && !isHead(lines[j]!)) j++;
  return lines.slice(i + 1, j).join("\n");
}

describe("HC-64 digest html survives style stripping", () => {
  it("c1: without the <style> block each row has inline padding and each chip has inline background and a gap to the title", async () => {
    const { html } = await week();
    const bare = stripStyle(html);
    expect(bare).not.toMatch(/<style/i);
    const chips = [...bare.matchAll(/<(span|div|b|strong)\b([^>]*)>\s*((?:ma|di|wo|do|vr|za|zo) \d{1,2}\/\d{1,2})\s*<\/\1>([\s\S]{0,12})/gi)];
    expect(chips.length, "date chips for the two Dates").toBeGreaterThanOrEqual(2);
    for (const m of chips) {
      const st = styleOf(m[2]!);
      expect(st, `chip ${m[3]} inline background`).toMatch(/background(-color)?\s*:\s*#?[\w(),.% ]+/i);
      const gap = /margin(-right)?\s*:\s*[^;"]*?[1-9]\d*(px|em|rem)|gap\s*:\s*[1-9]/i.test(st) || /^(\s|&nbsp;|&#160;)/.test(m[4]!);
      expect(gap, `chip ${m[3]} has a margin/gap or a real space before the title`).toBe(true);
      // row: the closest td open tag before the chip carries inline padding
      const before = bare.slice(0, m.index!);
      const rowTag = [...before.matchAll(/<td\b[^>]*>/gi)].pop()?.[0] ?? "";
      expect(styleOf(rowTag), `row of ${m[3]} inline padding`).toMatch(/padding\s*:\s*[^;"]*[1-9]/i);
    }
    // text rows (without chip) also carry inline padding: the row holding the Taken line
    const taak = bare.indexOf("Zwemspullen meenemen");
    expect(taak).toBeGreaterThan(-1);
    const taakRow = [...bare.slice(0, taak).matchAll(/<td\b[^>]*>/gi)].pop()?.[0] ?? "";
    expect(styleOf(taakRow), "Taken row inline padding").toMatch(/padding\s*:\s*[^;"]*[1-9]/i);
  });

  it("c1: each card heading cell has inline padding and each link has an inline colour", async () => {
    const { html } = await week();
    const bare = stripStyle(html);
    for (const h of ["Komende week", "Taken", "Toetsen", "Automatiseringen"]) {
      const m = new RegExp(`(<td\\b[^>]*>)\\s*${h}\\s*</td>`, "i").exec(bare);
      expect(m, `heading cell ${h}`).not.toBeNull();
      expect(styleOf(m![1]!), `${h} heading inline padding`).toMatch(/padding\s*:\s*[^;"]*[1-9]/i);
    }
    const anchors = [...bare.matchAll(/<a\b[^>]*>/gi)].map((m) => m[0]);
    expect(anchors.length).toBeGreaterThan(0);
    for (const a of anchors) expect(styleOf(a), `link ${a}`).toMatch(/(^|;)\s*color\s*:\s*#[0-9a-f]{3,8}/i);
  });
});

describe("HC-64 the <style> block", () => {
  it("c2: contains only prefers-color-scheme dark-mode rules (nothing outside such a media block)", async () => {
    const { html } = await week();
    const blocks = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!);
    for (const css of blocks) {
      let rest = css, out = "";
      for (;;) {
        const i = rest.search(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{/i);
        if (i < 0) { out += rest; break; }
        out += rest.slice(0, i);
        let k = rest.indexOf("{", i) + 1, depth = 1;
        while (k < rest.length && depth > 0) { if (rest[k] === "{") depth++; else if (rest[k] === "}") depth--; k++; }
        rest = rest.slice(k);
      }
      expect(out.replace(/\/\*[\s\S]*?\*\//g, "").trim(), "css outside the dark-mode media block").toBe("");
    }
  });
});

describe("HC-64 past deadlines are not nagged", () => {
  const past = [
    card({ id: "p1", title: "Verlopen taak Dan", owner: "Dan", due: "2026-12-03" }),
    card({ id: "p2", title: "Verlopen taak Partner", owner: "Partner", due: "2026-12-05" }),
  ];
  it("c3: open cards due before the Sunday are absent from html, text and preheader", async () => {
    const { html, text } = await build({ cards: [...past, card({ id: "k", title: "Blijft staan", owner: "Dan", due: "2026-12-09" })], dates: [] });
    for (const t of ["Verlopen taak Dan", "Verlopen taak Partner"]) {
      expect(html, `html ${t}`).not.toContain(t);
      expect(text, `text ${t}`).not.toContain(t);
    }
    expect(html).toContain("Blijft staan");
    expect(text).toContain("Blijft staan");
    expect(html).not.toContain("3 december");
  });
  it("c3: with only past cards neither the card titles nor a hidden preheader mention them", async () => {
    const { html, text } = await build({ cards: past, dates: [] });
    for (const t of ["Verlopen taak Dan", "Verlopen taak Partner"]) { expect(html).not.toContain(t); expect(text).not.toContain(t); }
  });
  it("c4: open cards due on the Sunday, after it, and without due date are all present", async () => {
    const cards = [
      card({ id: "a", title: "Zondag taak", owner: "Dan", due: "2026-12-06" }),
      card({ id: "b", title: "Latere taak", owner: "Dan", due: "2026-12-09" }),
      card({ id: "c", title: "Taak zonder datum", owner: "Dan", due: null }),
    ];
    const { html, text } = await build({ cards, dates: [] });
    for (const t of ["Zondag taak", "Latere taak", "Taak zonder datum"]) {
      expect(html, `html ${t}`).toContain(t);
      expect(text, `text ${t}`).toContain(t);
    }
  });
});

describe("HC-64 a test Date is listed under Toetsen only", () => {
  it("c9: html lists the test Date under Toetsen, not under Komende week; other kinds stay under Komende week", async () => {
    const { html } = await week();
    const komende = htmlSection(html, "Komende week");
    const toetsen = htmlSection(html, "Toetsen");
    expect(komende, "Komende week section present").not.toBe("");
    expect(komende).toContain("Schoolfeest");
    expect(komende).not.toContain("Rekentoets hoofdstuk 4");
    expect(toetsen).toContain("Rekentoets hoofdstuk 4");
  });
  it("c9: text does not list the test Date under Komende week; other kinds stay there", async () => {
    const { text } = await week();
    const komende = textSection(text, "Komende week");
    expect(komende).toContain("Schoolfeest");
    expect(komende).not.toContain("Rekentoets hoofdstuk 4");
    // if the text has a Toetsen section the test sits there (whether text must have one: see manifest questions)
    const toetsen = textSection(text, "Toetsen");
    if (toetsen) expect(toetsen).toContain("Rekentoets hoofdstuk 4");
  });
  it("c9: a week with only a test Date has no Komende week listing for it", async () => {
    const { html, text } = await build({ dates: [date({ id: "d2", title: "Aardrijkskundetoets", start: "2026-12-10", kind: "test" })] });
    expect(htmlSection(html, "Komende week")).not.toContain("Aardrijkskundetoets");
    expect(textSection(text, "Komende week")).not.toContain("Aardrijkskundetoets");
    expect(htmlSection(html, "Toetsen")).toContain("Aardrijkskundetoets");
  });
});
