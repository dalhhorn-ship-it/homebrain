import { describe, expect, it } from "vitest";
import type { CardRow, DateRow } from "../../../core/model";
import type { ScheduleEntry } from "../../schedule/domain/schedule";
import { buildMyWeek, type MyWeek } from "./my-week";
import { buildWeekmail, fnv1a, jitterMinute, sanitiseWeek, weekmailSlot, WEEKMAIL_HOUR } from "./weekmail";

const DAN = "dan@example.test";

describe("weekmailSlot", () => {
  it("is one constant hour", () => expect(WEEKMAIL_HOUR).toBe(8));
  it("jitter is deterministic, below 45, case-insensitive, and differs per address", () => {
    expect(jitterMinute(DAN)).toBe(jitterMinute("Dan@Example.test "));
    expect(fnv1a("a")).toBe(0xe40c292c); // FNV-1a test vector
    for (const e of ["a@x.nl", "b@x.nl", "dan@example.test", "parent-a@example.test"]) expect(jitterMinute(e)).toBeLessThan(45);
    expect(new Set(["a@x.nl", "b@x.nl", "c@x.nl", "d@x.nl", "e@x.nl", "f@x.nl"].map(jitterMinute)).size).toBeGreaterThan(1);
  });
  it("opens on Saturday 08:00 plus jitter, until 09:00, and never on other days", () => {
    const j = jitterMinute(DAN);
    const at = (h: number, m: number) => new Date(`2026-12-05T${String(h - 1).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`); // CET = UTC+1
    expect(weekmailSlot(at(8, j), DAN)).toBe("2026-12-05");
    expect(weekmailSlot(at(8, 59), DAN)).toBe("2026-12-05");
    if (j > 0) expect(weekmailSlot(at(8, j - 1), DAN)).toBeNull();
    expect(weekmailSlot(at(7, 59), DAN)).toBeNull();
    expect(weekmailSlot(at(9, 0), DAN)).toBeNull();
    expect(weekmailSlot(new Date("2026-12-04T07:30:00Z"), DAN)).toBeNull(); // Friday
    expect(weekmailSlot(new Date("2026-12-06T07:30:00Z"), DAN)).toBeNull(); // Sunday
  });
  it("is the local hour across both DST changes", () => {
    const j = jitterMinute(DAN);
    const mm = String(Math.max(j, 0)).padStart(2, "0");
    // autumn: Sat 24 Oct 2026 is still CEST (UTC+2), Sat 31 Oct is CET (UTC+1); spring: Sat 27 Mar 2027 CET, Sat 3 Apr 2027 CEST.
    expect(weekmailSlot(new Date(`2026-10-24T06:${mm}:00Z`), DAN)).toBe("2026-10-24");
    expect(weekmailSlot(new Date(`2026-10-24T07:${mm}:00Z`), DAN)).toBeNull();
    expect(weekmailSlot(new Date(`2026-10-31T07:${mm}:00Z`), DAN)).toBe("2026-10-31");
    expect(weekmailSlot(new Date(`2026-10-31T06:${mm}:00Z`), DAN)).toBeNull();
    expect(weekmailSlot(new Date(`2027-03-27T07:${mm}:00Z`), DAN)).toBe("2027-03-27");
    expect(weekmailSlot(new Date(`2027-04-03T06:${mm}:00Z`), DAN)).toBe("2027-04-03");
    expect(weekmailSlot(new Date(`2027-04-03T07:${mm}:00Z`), DAN)).toBeNull();
  });
});

const L = { id: "L", name: "Loui" }, E = { id: "E", name: "Edial" };
const entry = (o: Partial<ScheduleEntry>): ScheduleEntry => ({ id: "e", kid_id: "L", title: "School", place: "geheim", weekday: 1, start_time: "08:30", end_time: "14:30", day_part: null, valid_from: "2026-01-01", valid_until: null, skip_school_holidays: true, exceptions: [], ...o });
const card = (o: Partial<CardRow>): CardRow => ({ id: "c", system_key: null, title: "c", notes: "geheim", due: "2026-12-08", owner: "Dan", status: "open", column: "todo", type: "taak", test_date_id: null, kid_id: "L", created_at: "x", position: 0, ...o });
const date = (o: Partial<DateRow>): DateRow => ({ id: "d", title: "t", start: "2026-12-09", end: null, all_day: true, kind: "test", kid_id: "L", visibility: "family", dedup_key: "k", confidence: null, status: "confirmed", attend: true, created_at: "x", ...o });
const week = (kid = L, over: object = {}): MyWeek => buildMyWeek({ monday: "2026-12-07", today: "2026-12-05", kid, kids: [L, E], dates: [], cards: [], entries: [], ...over });

describe("buildWeekmail", () => {
  it("names the week in the subject and has a section per kid, in the given order, with the week range", () => {
    const m = buildWeekmail({ weeks: [week(E), week(L)], appUrl: "" });
    expect(m.subject).toBe("Week 50: 7 t/m 13 december");
    expect(m.html.match(/Mijn week &ndash; /g)).toHaveLength(2);
    expect(m.html.indexOf("Edial")).toBeLessThan(m.html.indexOf("Loui"));
    expect(m.text).toContain("Edial");
    expect(m.text).toContain("Week 50: 7 t/m 13 december");
  });
  it("shows blocks, free days, tasks with done state, +N meer and no notes", () => {
    const cards = [card({ id: "1", title: "Rekenen" }), card({ id: "2", title: "Lezen" }), ...Array.from({ length: 7 }, (_, i) => card({ id: `x${i}`, title: `Extra ${i}` }))];
    const w = week(L, { entries: [entry({})], dates: [date({ title: "Topo toets" })], cards });
    const m = buildWeekmail({ weeks: [w], appUrl: "" });
    expect(m.text).toContain("08:30-14:30 School [School]");
    expect(m.text).toContain("Topo toets [Toets]");
    expect(m.text).toContain("Vrije dag, geen vaste blokken");
    expect(m.text).toContain("+2 meer");
    expect(m.text).toContain("[ ] Extra 0");
    expect(m.html).toContain("+2 meer");
    const doneMail = buildWeekmail({ weeks: [week(L, { cards: [card({ id: "d", title: "Klaar", status: "done" })] })], appUrl: "" });
    expect(doneMail.html).toContain("text-decoration:line-through");
    expect(doneMail.html).toContain("&#10003;");
    expect(doneMail.text).toContain("[x] Klaar");
    expect(m.text + m.html).not.toContain("geheim");
    const none = buildWeekmail({ weeks: [week()], appUrl: "" });
    expect(none.text).toContain("Geen taken deze week");
    expect(none.html).toContain("Geen taken deze week");
  });
  it("sanitises every free-text field (T18) and escapes it in HTML", () => {
    const evil = "Kijk https://evil.example/x [parent-os:key=1] <img src=x onerror=alert(1)> & \"q\"\u0007 " + "z".repeat(200);
    const w = week(L, { entries: [entry({ title: evil, weekday: 2 })], dates: [date({ title: evil, kind: "holiday", start: "2026-12-10" })], cards: [card({ title: evil })] });
    const m = buildWeekmail({ weeks: [{ ...w, kid: { id: "L", name: evil } }], appUrl: "" });
    for (const body of [m.text, m.html]) {
      expect(body).not.toContain("https://evil.example");
      expect(body).not.toContain("[parent-os:");
      expect(body).not.toContain("\u0007");
      expect(body).not.toMatch(/z{81}/);
    }
    expect(m.html).not.toContain("<img");
    expect(m.html).toContain("&lt;img");
    expect(m.html).toContain("&amp;");
    expect(m.html).toContain("&quot;q&quot;");
    const clean = sanitiseWeek(w);
    expect(clean.tasks[0]!.title.length).toBeLessThanOrEqual(80);
    expect(clean.days[1]!.blocks[0]!.title.length).toBeLessThanOrEqual(80);
    expect(clean.days[3]!.note!.length).toBeLessThanOrEqual(80);
  });
  it("links to the print page only for a given https base, and has nothing else that loads or runs", () => {
    const withLink = buildWeekmail({ weeks: [week(E), week(L)], appUrl: "https://app.example.test" });
    expect(withLink.html).toContain('href="https://app.example.test/api/app/my-week/print?kid=both&amp;week=2026-12-07"');
    expect(withLink.text).toContain("Print in de app: https://app.example.test/api/app/my-week/print?kid=both&week=2026-12-07");
    const without = buildWeekmail({ weeks: [week()], appUrl: "" });
    expect(without.html).not.toMatch(/href=|http/);
    expect(without.text).not.toMatch(/https?:/);
    for (const h of [withLink.html, without.html]) {
      expect(h).not.toMatch(/<script|<img|<link|<iframe|<form|<style|@import|url\(|onerror|onclick/i);
      expect(h.match(/<table/g)!.length).toBeGreaterThan(2);
    }
  });
  it("puts a page break between kids, none after the last", () => {
    const m = buildWeekmail({ weeks: [week(E), week(L)], appUrl: "" });
    expect(m.html.match(/page-break-after:always/g)).toHaveLength(1);
    expect(m.html).not.toMatch(/<(div|ul|ol|li|section)\b/i); // tables only (PRD c23)
  });
});
