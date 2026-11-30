// HC-28 slice 2 (PRD calendar-recurring-maillinks): Loui's week via GET /api/app/loui-week/print?week= (the A4 page) and ?format=json.
// The week page is read as text: day sections are cut at the Dutch day headings Maandag..Zondag, "Binnenkort" closes the Zondag section.
// Not locked (manifest questions): Edial's week route/kid parameter (c28), "Geen toetsen..." text vs c12, national holiday source,
// Kalender/Overzicht occurrence feeds (c8-c11, c26 there), print font size/A4 fit (c16, manual), icons for Edial.
import { describe, expect, it } from "vitest";
import { DAYS, SCHOOL, createEntry, daySlices, setup, strip, type S } from "./helpers";

const date = (s: S, title: string, start: string, kind: any, extra: any = {}) =>
  s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...extra });
const blockOf = (t: string) => (t.includes("Binnenkort") ? t.slice(t.indexOf("Binnenkort")) : "");
const week = async (s: S, day: string) => { const w = await s.printWeek(day); expect(w.status).toBe(200); return { ...w, days: daySlices(w.text) }; };

describe("HC-28 Loui's week", () => {
  it("c12: an empty week shows Maandag..Zondag as separate days, and School on every weekday", async () => {
    const s = await setup();
    const w = await week(s, "2027-03-01"); // a week without Dates (the seeds only add BSO/Karate)
    expect(w.days.every((d) => d !== ""), "all seven day headings in order").toBe(true);
    for (let i = 0; i < 5; i++) expect(w.days[i], DAYS[i]).toMatch(SCHOOL);
    expect(w.days[5]).not.toMatch(SCHOOL); expect(w.days[6]).not.toMatch(SCHOOL);
  });

  it("c26: Wednesday reads 'School (korte dag)', the other school days just 'School'", async () => {
    const s = await setup();
    const w = await week(s, "2027-03-01");
    expect(w.days[2]).toContain("School (korte dag)");
    for (const i of [0, 1, 3, 4]) { expect(w.days[i]).toMatch(SCHOOL); expect(w.days[i]).not.toContain("korte dag"); }
  });

  it("c13: a holiday Date and a study day on weekdays show their name instead of School", async () => {
    const s = await setup();
    await date(s, "Kerstvakantie", "2026-12-21", "holiday", { end: "2026-12-25" });
    const hol = await week(s, "2026-12-21");
    for (let i = 0; i < 5; i++) { expect(hol.days[i], DAYS[i]).toContain("Kerstvakantie"); expect(hol.days[i], DAYS[i]).not.toMatch(SCHOOL); }
    await date(s, "Studiedag leraren", "2026-12-10", "study_day");
    const wk = await week(s, "2026-12-07");
    expect(wk.days[3]).toContain("Studiedag leraren"); expect(wk.days[3]).not.toMatch(SCHOOL);
    for (const i of [0, 1, 4]) expect(wk.days[i]).toMatch(SCHOOL);
    expect(wk.days[2]).toContain("School (korte dag)");
  });

  it("c14: regression, a practise card due Sat 2026-12-05 for a test on Mon 2026-12-07 shows on Saturday of the week of 2026-11-30; the test shows on Monday of the next week", async () => {
    const s = await setup();
    const test = (await date(s, "Topografie Groningen", "2026-12-07", "test", { kidId: s.k.loui })).date;
    await s.store.createCard({ title: "Oefenen Topografie zaterdag", type: "oefenen", testDateId: test.id, kidId: s.k.loui, due: "2026-12-05" });
    const w1 = await week(s, "2026-11-30");
    expect(w1.days[5]).toContain("Oefenen Topografie zaterdag");
    for (const i of [0, 1, 2, 3, 4, 6]) expect(w1.days[i]).not.toContain("Oefenen Topografie zaterdag");
    const w2 = await week(s, "2026-12-07");
    expect(w2.days[0]).toContain("Topografie Groningen");
    expect(JSON.parse(JSON.stringify(await s.jsonWeek("2026-11-30")))).toContain("Oefenen Topografie zaterdag");
  });

  it("c15: Loui's Schema entries show on their day (BSO as 'middag (na school)', Karate with its time) and Edial's Judo never shows", async () => {
    const s = await setup();
    const w = await week(s, "2026-12-07");
    expect(w.days[0]).toContain("BSO Hoenstraat"); expect(w.days[0]).toContain("middag (na school)"); expect(w.days[0]).not.toContain("CompaNanny");
    expect(w.days[2]).toContain("BSO CompaNanny"); expect(w.days[2]).not.toContain("Hoenstraat");
    expect(w.days[5]).toContain("Karate"); expect(w.days[5]).toMatch(/09[:.]45/); expect(w.days[5]).toMatch(/10[:.]45/);
    expect(w.text).not.toContain("Judo");
    expect(await s.jsonWeek("2026-12-07")).not.toContain("Judo");
  });

  it("c8: Loui's Karate runs on Saturdays 2027-01-09 and 2027-03-06 (Judo of Edial is not in Loui's week)", async () => {
    const s = await setup();
    const a = await week(s, "2027-01-09"), b = await week(s, "2027-03-06");
    expect(a.days[5]).toContain("Karate"); expect(a.days[5]).toMatch(/09[:.]45/); expect(a.text).not.toContain("Judo");
    expect(b.days[5]).toContain("Karate"); expect(b.text).not.toContain("Judo");
  });

  it("c9: BSO Hoenstraat shows on Monday 2026-12-07 and BSO CompaNanny on Wednesday, none before 2026-11-30", async () => {
    const s = await setup();
    const w = await week(s, "2026-12-07");
    expect(w.days[0]).toContain("BSO Hoenstraat - middag (na school)");
    expect(w.days[2]).toContain("BSO CompaNanny");
    expect((await week(s, "2026-11-23")).text).not.toMatch(/BSO/);
    expect((await week(s, "2026-11-30")).days[0]).toContain("BSO Hoenstraat");
  });

  it("c16: the print page is A4 and carries all 7 days plus the Binnenkort block (font size and clipping are manual)", async () => {
    const s = await setup();
    const res = await s.t.request("/api/app/loui-week/print?week=2027-03-01", { headers: { cookie: s.cookie } });
    const html = await res.text();
    expect(html).toMatch(/@page[^}]*A4/i);
    const w = daySlices(strip(html));
    expect(w.every((d) => d !== "")).toBe(true);
    expect(html).toContain("Binnenkort");
  });

  it("c27: the seeded BSO entries do not occur between 24 Dec and 1 Jan, but do the days around it", async () => {
    const s = await setup();
    const a = await week(s, "2026-12-21");
    expect(a.days[0]).toContain("BSO Hoenstraat"); // Mon 21 Dec
    expect(a.days[2]).toContain("BSO CompaNanny"); // Wed 23 Dec
    const b = await week(s, "2026-12-28");
    expect(b.days[0]).not.toContain("BSO Hoenstraat"); // Mon 28 Dec
    expect(b.days[2]).not.toContain("BSO CompaNanny"); // Wed 30 Dec
    const c = await week(s, "2027-01-04");
    expect(c.days[0]).toContain("BSO Hoenstraat"); expect(c.days[2]).toContain("BSO CompaNanny");
  });

  it("c10: an entry with skip_school_holidays does not show inside a holiday; with the flag off it does", async () => {
    const s = await setup();
    await date(s, "Kerstvakantie", "2026-12-21", "holiday", { end: "2026-12-25" });
    const base = { kid: s.k.loui, weekday: 2, start: "16:00", end: "17:00", from: "2026-11-30" };
    expect((await createEntry(s, { ...base, title: "Zwemmen vrij", skip: true })).status).toBeLessThan(300);
    expect((await createEntry(s, { ...base, title: "Zwemmen altijd", skip: false })).status).toBeLessThan(300);
    const inHol = await week(s, "2026-12-21");
    expect(inHol.days[1]).toContain("Zwemmen altijd"); expect(inHol.days[1]).not.toContain("Zwemmen vrij");
    const normal = await week(s, "2026-12-07");
    expect(normal.days[1]).toContain("Zwemmen altijd"); expect(normal.days[1]).toContain("Zwemmen vrij");
  });
});

describe("HC-28 Binnenkort block (Loui's week)", () => {
  it("c25: lists Loui's important items of the 2 weeks after W in date order, with weekday and date; not Edial's, not items inside or beyond", async () => {
    const s = await setup();
    await date(s, "Engels toets", "2026-12-16", "test", { kidId: s.k.loui });
    const t2 = (await date(s, "Rekentoets", "2026-12-14", "test", { kidId: s.k.loui })).date;
    await date(s, "Deadline werkstuk", "2026-12-10", "deadline", { kidId: s.k.loui });
    await date(s, "Edial toets nee", "2026-12-15", "test", { kidId: s.k.edial });
    await date(s, "Te ver weg", "2026-12-28", "test", { kidId: s.k.loui });
    await date(s, "Toets in week zelf", "2026-12-03", "test", { kidId: s.k.loui });
    await s.store.createCard({ title: "Oefenen rekenen voor toets", type: "oefenen", testDateId: t2.id, kidId: s.k.loui, due: "2026-12-11" });
    await s.store.createCard({ title: "Gewone taak zonder toets", owner: "Dan", kidId: s.k.loui, due: "2026-12-09" });
    const w = await week(s, "2026-11-30");
    expect(w.text.indexOf("Binnenkort"), "Binnenkort block").toBeGreaterThan(w.text.indexOf("Zondag"));
    const block = blockOf(w.text);
    const at = (x: string) => block.indexOf(x);
    for (const x of ["Deadline werkstuk", "Rekentoets", "Engels toets", "Oefenen rekenen voor toets"]) expect(at(x), x).toBeGreaterThan(0);
    expect(at("Deadline werkstuk")).toBeLessThan(at("Oefenen rekenen voor toets"));
    expect(at("Oefenen rekenen voor toets")).toBeLessThan(at("Rekentoets"));
    expect(at("Rekentoets")).toBeLessThan(at("Engels toets"));
    expect(block).toMatch(/Donderdag|Vrijdag|Maandag|Woensdag|Dinsdag/);
    for (const x of ["Edial toets nee", "Te ver weg", "Gewone taak zonder toets"]) expect(block, x).not.toContain(x);
    expect(block).not.toContain("Toets in week zelf");
  });

  it("c25: an empty block says 'Niets belangrijks de 2 weken erna'", async () => {
    const s = await setup();
    const w = await week(s, "2027-03-01");
    expect(blockOf(w.text)).toContain("Niets belangrijks de 2 weken erna");
  });

  it("c25: the block is capped at 6 items and then says '+N meer'", async () => {
    const s = await setup();
    for (let i = 0; i < 8; i++) await date(s, `Toets nummer ${i}`, `2026-12-${String(8 + i).padStart(2, "0")}`, "test", { kidId: s.k.loui });
    const w = await week(s, "2026-11-30");
    const block = blockOf(w.text);
    expect((block.match(/Toets nummer \d/g) ?? []).length).toBe(6);
    expect(block).toMatch(/\+\s?2 meer/);
  });
});

// c28 route (coordinator choice, see manifest questions): the week routes take ?kid=<name or id>; no kid = Loui (old links keep working).
describe("HC-28 per-kid week (c28)", () => {
  const kidWeek = async (s: S, kid: string, day: string) => {
    const r = await s.t.request(`/api/app/loui-week/print?kid=${encodeURIComponent(kid)}&week=${day}`, { headers: { cookie: s.cookie } });
    return { status: r.status, text: strip(await r.text()) };
  };
  it("c28: ?kid=Edial shows Edial's week (his Judo, 7 days, School line), not Loui's Karate", async () => {
    const s = await setup();
    const w = await kidWeek(s, "Edial", "2027-01-04");
    expect(w.status).toBe(200);
    expect(w.text).toContain("Edial");
    expect(w.text).toContain("Judo");
    expect(w.text).not.toContain("Karate");
    const days = daySlices(w.text);
    expect(days.every((d) => d !== "")).toBe(true);
    expect(days[2]).toContain("School (korte dag)");
  });
  it("c28: the kid can be given by id, and the week page carries the kid in its URLs/switcher", async () => {
    const s = await setup();
    const byId = await s.t.request(`/api/app/loui-week/print?kid=${s.k.edial}&week=2027-01-04`, { headers: { cookie: s.cookie } });
    expect(byId.status).toBe(200);
    expect(strip(await byId.text())).toContain("Judo");
    const html = await (await s.t.request(`/api/app/loui-week/print?kid=Edial&week=2027-01-04`, { headers: { cookie: s.cookie } })).text();
    expect(html).toMatch(/kid=/);
  });
  it("c28: Loui's old route (no kid parameter) still shows Loui's week, with Karate and not Edial's Judo", async () => {
    const s = await setup();
    const w = await s.printWeek("2027-01-04");
    expect(w.status).toBe(200);
    expect(w.text).toContain("Karate");
    expect(w.text).not.toContain("Judo");
    const j = await s.t.request("/api/app/loui-week?format=json&week=2027-01-04", { headers: { cookie: s.cookie, accept: "application/json" } });
    expect(j.status).toBe(200);
  });
  it("c28: an unknown kid is refused, not answered with another kid's week", async () => {
    const s = await setup();
    const w = await kidWeek(s, "Nobody", "2027-01-04");
    expect(w.status).toBeGreaterThanOrEqual(400);
    expect(w.status).toBeLessThan(500);
  });
});
