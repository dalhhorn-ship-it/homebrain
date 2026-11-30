// Regression tests moved from the HC-30 acceptance suite (they already passed before HC-30).
import { describe, expect, it } from "vitest";
import type { CardRow, DateRow, SummaryRow } from "../../../core/model";
import { buildDigest } from "./digest";

const card = (o: Partial<CardRow>): CardRow => ({
  position: 0, id: "c", system_key: null, title: "Taak", notes: "", due: null, owner: "Dan", status: "open", column: "todo", type: "taak",
  test_date_id: null, kid_id: null, created_at: "2026-12-01T00:00:00Z", ...o,
} as CardRow);
const date = (o: Partial<DateRow>): DateRow => ({
  notes: "", id: "d", title: "Schoolfeest", start: "2026-12-08", end: null, all_day: true, kind: "event", kid_id: null, visibility: "family",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-12-01T00:00:00Z", ...o,
});
const sum = (i: number, text?: string): SummaryRow => ({ id: `s${i}`, text: text ?? `Nieuwsbericht ${String(i).padStart(2, "0")} van school.`, kid_id: null, group_name: null, created_at: "2026-12-03T10:00:00Z" });
const run = { line: "Mailverwerking: 12 mails verwerkt", failed: false, tokens: 100 };
const build = (over: Record<string, unknown> = {}) =>
  buildDigest({ me: "Dan", slotDate: "2026-12-06", cards: [], dates: [], summaries: [], reviewOpen: 0, runs: [], appUrl: "https://app.test/", ...over } as any);
const week = (over: Record<string, unknown> = {}) => build({
  cards: [card({ id: "t1", title: "Zwemspullen meenemen", owner: "Dan", due: "2026-12-09" })],
  dates: [
    date({ id: "d1", title: "Schoolfeest", start: "2026-12-08", kind: "event" }),
    date({ id: "d2", title: "Rekentoets hoofdstuk 4", start: "2026-12-10", kind: "test", kid_id: "loui" }),
  ],
  summaries: [sum(1), sum(2)], reviewOpen: 3, runs: [run], ...over,
});

describe("digest regression", () => {
  it("mail-derived strings with < & \" and <script> are escaped in the html", () => {
    const evil = `<script>alert("x")</script> & "q" <b>`;
    const { html } = week({
      cards: [card({ id: "t1", title: `Taak ${evil}`, due: "2026-12-09" })],
      dates: [date({ title: `Feest ${evil}`, start: "2026-12-08" })],
      summaries: [sum(1, `Nieuws ${evil}`)],
      runs: [{ line: `Run ${evil}`, failed: true, errorSummary: `Fout ${evil}`, tokens: 1 }],
    });
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toMatch(/&amp;/);
    expect(html).toMatch(/&(quot|#34|#x22);/);
    expect(html).not.toMatch(/alert\("x"\)/);
  });

  it("the plain-text alternative is kept: same content, no markup", () => {
    const { text, subject } = week();
    expect(subject).toBe("Parent OS: week van 7 december 2026");
    expect(text).not.toMatch(/<\/?(table|td|div|span|html|body)\b/i);
    for (const s of ["Zwemspullen meenemen", "Schoolfeest", "Rekentoets hoofdstuk 4", "Nieuwsbericht 01"]) expect(text).toContain(s);
  });
});
