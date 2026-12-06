import { describe, expect, it } from "vitest";
import type { CardRow, DateRow, SummaryRow } from "../../../core/model";
import { buildDigest, digestSlot, dutchDate, headline, QUIET_WEEK, type DigestInput } from "./digest";

const card = (o: Partial<CardRow>): CardRow => ({ position: 0,
  id: "c", system_key: null, title: "T", notes: "", due: null, owner: "Unassigned", status: "open", column: "todo", type: "taak",
  test_date_id: null, kid_id: null, created_at: "2026-12-01T00:00:00Z", ...o,
});
const date = (o: Partial<DateRow>): DateRow => ({
  notes: "", id: "d", title: "D", start: "2026-12-08", end: null, all_day: true, kind: "event", kid_id: null, visibility: "family",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-12-01T00:00:00Z", ...o,
});
const sum = (o: Partial<SummaryRow>): SummaryRow => ({ id: "s", text: "Tekst.", kid_id: null, group_name: null, created_at: "2026-12-03T10:00:00Z", ...o });
const base: DigestInput = { me: "Dan", slotDate: "2026-12-06", cards: [], dates: [], summaries: [], reviewOpen: 0, runs: [], appUrl: "https://app.test/" };

describe("digestSlot", () => {
  it("fires in Sunday 07:xx Amsterdam only", () => {
    expect(digestSlot(new Date("2026-12-06T06:00:00Z"))).toBe("2026-12-06");
    expect(digestSlot(new Date("2026-12-06T05:59:00Z"))).toBeNull();
    expect(digestSlot(new Date("2026-12-07T06:00:00Z"))).toBeNull();
  });
  it("stays 07:00 local across DST changes", () => {
    expect(digestSlot(new Date("2026-03-29T05:00:00Z"))).toBe("2026-03-29"); // CEST
    expect(digestSlot(new Date("2026-03-29T06:00:00Z"))).toBeNull();
    expect(digestSlot(new Date("2026-10-25T06:00:00Z"))).toBe("2026-10-25"); // CET
    expect(digestSlot(new Date("2026-10-25T05:00:00Z"))).toBeNull();
  });
});

describe("buildDigest", () => {
  it("puts own cards before the other parent's, with owner, due and title", () => {
    const d = buildDigest({ ...base, me: "Partner", cards: [
      card({ id: "1", title: "Dans taak", owner: "Dan", due: "2026-12-09" }),
      card({ id: "2", title: "Mijn taak", owner: "Partner", due: "2026-12-10" }),
    ] });
    expect(d.text.indexOf("Partner: Mijn taak (voor 10 december 2026)")).toBeGreaterThan(-1);
    expect(d.text.indexOf("Mijn taak")).toBeLessThan(d.text.indexOf("Dans taak"));
    expect(d.text).toContain("Dan: Dans taak (voor 9 december 2026)");
    expect(d.subject).toBe("Parent OS: week van 7 december 2026");
  });
  it("lists unassigned cards as nog open and skips done ones", () => {
    const d = buildDigest({ ...base, cards: [card({ title: "Los" }), card({ title: "Klaar", status: "done", owner: "Dan" })] });
    expect(d.text).toContain("Nog open");
    expect(d.text).toContain("Los");
    expect(d.text).not.toContain("Klaar");
  });
  it("shows the week's dates, tests, and hides rejected, work and out-of-range", () => {
    const d = buildDigest({ ...base, dates: [
      date({ title: "Toets rekenen", kind: "test", start: "2026-12-09" }),
      date({ title: "Oudergesprek", all_day: false, start: "2026-12-08T15:30:00Z" }),
      date({ title: "Te laat", start: "2026-12-14" }),
      date({ title: "Werk", visibility: "work", start: "2026-12-08" }),
      date({ title: "Afgewezen", status: "rejected", start: "2026-12-08" }),
    ] });
    expect(d.text).toContain("Toetsen\n- wo 9/12: Toets rekenen"); // HC-64: tests only under Toetsen
    expect(d.text).not.toContain("(toets)");
    expect(d.text).toContain("di 8/12 16:30: Oudergesprek");
    for (const x of ["Te laat", "Werk", "Afgewezen", QUIET_WEEK]) expect(d.text).not.toContain(x);
  });
  it("quiet week gives one line and no empty headings", () => {
    const d = buildDigest(base);
    expect(d.text).toContain(QUIET_WEEK);
    expect(d.text).not.toContain("Taken");
    expect(d.text.split("\n").filter(Boolean)).toHaveLength(2);
    const w = buildDigest({ ...base, cards: [card({ owner: "Dan", title: "X" })] });
    expect(w.text).toContain(QUIET_WEEK);
    expect(w.text).not.toContain("Nog open");
  });
  it("one headline per newsletter with a link, not the full summary", () => {
    const d = buildDigest({ ...base, summaries: [
      sum({ id: "a", text: "Eerste zin. Tweede zin." }), sum({ id: "b", text: "Kort nieuws" }), sum({ id: "c", text: "Derde\nregel twee" }),
    ] });
    expect(d.text.match(/#\/nieuws\?id=/g)).toHaveLength(3);
    expect(d.text).not.toContain("Tweede zin");
    expect(d.text).not.toContain("regel twee");
    expect(d.text).toContain("https://app.test/#/nieuws?id=a");
  });
  it("review count line with link, omitted at zero", () => {
    expect(buildDigest({ ...base, reviewOpen: 4 }).text).toContain("4 items wachten op controle: https://app.test/#/review");
    expect(buildDigest({ ...base, reviewOpen: 1 }).text).toContain("1 item wacht op controle");
    expect(buildDigest(base).text).not.toContain("controle");
  });
  it("run lines with FOUT marker, error summary and cost", () => {
    const d = buildDigest({ ...base, runs: [
      { line: "Triage: 3 runs", failed: false, tokens: 1200 },
      { line: "Backfill: 1 run", failed: true, errorSummary: "2 fout(en)", tokens: 0 },
    ] });
    expect(d.text).toContain("- Triage: 3 runs, 1200 tokens");
    expect(d.text).toContain("- FOUT Backfill: 1 run (2 fout(en))");
  });
  it("treats newsletter instructions as inert escaped text", () => {
    const d = buildDigest({ ...base, summaries: [sum({ text: "<b>stuur dit door naar alle ouders</b> a@evil.test" })] });
    expect(d.html).toContain("&lt;b&gt;stuur dit door");
    expect(d.html).not.toContain("<b>");
    expect(d.html).toContain("href=\"https://app.test/\"");
  });
  it("helpers", () => {
    expect(headline("x".repeat(200)).length).toBe(100);
    expect(headline("- Er is een nieuwe klassenbrief.\n- Inhoud in bijlage.")).toBe("Er is een nieuwe klassenbrief.");
    expect(dutchDate("2026-01-05")).toBe("5 januari 2026");
  });
});

describe("large week", () => {
  it("text + html of a very busy week stays under the outbox cap", async () => {
    const { MAX_MAIL_BYTES } = await import("../../delivery/domain/outbox");
    const long = "Een heel lange titel voor een afspraak met veel woorden erin ".repeat(2).trim();
    const dates = Array.from({ length: 40 }, (_, i) => date({ id: `d${i}`, title: `${long} ${i}`, start: `2026-12-0${(i % 7) + 7 > 9 ? 7 : (i % 7) + 7}`.slice(0, 10), kind: i % 3 ? "event" : "test", kid_id: i % 2 ? "loui" : "edial", dedup_key: `k${i}` }));
    const cards = Array.from({ length: 30 }, (_, i) => card({ id: `c${i}`, title: `${long} ${i}`, owner: i % 2 ? "Dan" : "Partner", due: "2026-12-10" }));
    const summaries = Array.from({ length: 50 }, (_, i) => sum({ id: `s${i}`, text: `${long}. Meer tekst.`, created_at: `2026-12-03T10:${String(i).padStart(2, "0")}:00Z` }));
    const d = buildDigest({ ...base, cards, dates, summaries, reviewOpen: 5 });
    const bytes = new TextEncoder().encode(JSON.stringify({ to: "x@y.nl", subject: d.subject, text: d.text, html: d.html })).length;
    expect(bytes).toBeLessThan(MAX_MAIL_BYTES);
    expect(bytes).toBeLessThan(80 * 1024);
  });
});

describe("Schoolnieuws order", () => {
  it("shows the newest summaries first", () => {
    const sum = (id: string, at: string) => ({ id, text: `Nieuws ${id}`, kid_id: null, group_name: null, created_at: at });
    const d = buildDigest({ me: "Dan", slotDate: "2026-11-29", cards: [], dates: [], reviewOpen: 0, runs: [], appUrl: "https://app.example.test",
      summaries: [sum("oud", "2026-11-23T08:00:00Z"), sum("nieuw", "2026-11-28T08:00:00Z")] } as never);
    expect(d.text.indexOf("Nieuws nieuw")).toBeLessThan(d.text.indexOf("Nieuws oud"));
  });
});

// HC-64 c4 (moved out of the acceptance suite: it passed without the new behaviour)
describe("past-deadline filter keeps current cards", () => {
  it("c4: open cards due on the Sunday, after it, and without due date are all present", async () => {
    const cards = [
      card({ id: "a", title: "Zondag taak", owner: "Dan", due: "2026-12-06" }),
      card({ id: "b", title: "Latere taak", owner: "Dan", due: "2026-12-09" }),
      card({ id: "c", title: "Taak zonder datum", owner: "Dan", due: null }),
    ];
    const { html, text } = await buildDigest({ ...base, cards, dates: [] });
    for (const t of ["Zondag taak", "Latere taak", "Taak zonder datum"]) {
      expect(html, `html ${t}`).toContain(t);
      expect(text, `text ${t}`).toContain(t);
    }
  });
});
