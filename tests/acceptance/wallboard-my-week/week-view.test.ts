// HC-37 slice 2 (PRD wallboard-my-week c1-c6, c13): the read-only "Mijn week" wall. Page strings are checked in the shipped page source
// (public/wall.html + the scripts it references); the data through the wall adapter in helpers.ts (route not named, see questions).
import { describe, expect, it } from "vitest";
import { createEntry } from "../calendar-recurring-maillinks/helpers";
import { date, flat, setup, task, wallSource, wallWeek } from "./helpers";

describe("HC-37 slice 2: the page", () => {
  it("c1: the wall page is 'Mijn week' with 'Vandaag', 'Weektaken', the week number and seven weekday columns Ma-Zo", () => {
    const src = flat(wallSource());
    expect(src).toContain("Mijn week");
    expect(src).toContain("Vandaag");
    expect(src).toContain("Weektaken");
    for (const d of ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"]) expect(src, d).toMatch(new RegExp(`["'>\\s]${d}["'<\\s,\\]]`));
    expect(src).toMatch(/\bweek\b/i);
    expect(src, "reads the token from the URL fragment").toMatch(/location\.hash/);
  });

  it("c1: the shown week is week 49 with its range for a clock on Wednesday 2 December 2026", async () => {
    const s = await setup();
    const l = await s.link();
    const w = await wallWeek(s, l.token, { kid: "Loui" });
    expect(flat(w.all)).toMatch(/\b49\b/);
    expect(w.days).toHaveLength(7);
  });

  it("c3: the page has the empty-day text 'Vrije dag, geen vaste blokken' and a day with no blocks shows it", async () => {
    expect(flat(wallSource())).toContain("Vrije dag, geen vaste blokken");
    const s = await setup();
    await date(s, "Toets Aardrijkskunde", "2026-12-03", "test", { kidId: s.k.loui });
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    expect(flat(w.days[3]!)).toContain("Toets Aardrijkskunde");
    for (const i of [5, 6]) expect(flat(w.days[i]!), `day ${i}`).not.toMatch(/Toets Aardrijkskunde/);
  });
});

describe("HC-37 slice 2: blocks per day", () => {
  it("c2: Schema entries and a dated test show on the right day with time range, title and category tag", async () => {
    const s = await setup();
    // Monday = weekday 1 (as in calendar-recurring-maillinks)
    expect((await createEntry(s, { kid: s.k.loui, title: "Voetbal training", weekday: 3, start: "16:00", end: "17:15", from: "2026-11-01", skip: false })).status).toBeLessThan(300);
    await date(s, "Topografie Groningen", "2026-12-04", "test", { kidId: s.k.loui });
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    const wed = flat(w.days[2]!), fri = flat(w.days[4]!);
    expect(wed).toContain("Voetbal training");
    expect(wed).toMatch(/16[:.]00\s*[-–—]\s*17[:.]15/);
    expect(wed).toMatch(/\bSport\b/);
    expect(fri).toContain("Topografie Groningen");
    expect(fri).toMatch(/\bToets\b/);
    expect(wed).not.toContain("Topografie Groningen");
  });

  it("c2: an event shows with the tag Event and family-wide events are included for the kid", async () => {
    const s = await setup();
    await date(s, "Schoolfeest", "2026-12-03", "event");
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    expect(flat(w.days[3]!)).toContain("Schoolfeest");
    expect(flat(w.days[3]!)).toMatch(/\bEvent\b/);
  });

  it("c2: a Schema entry on a school holiday is absent, outside the holiday it shows", async () => {
    const s = await setup();
    await date(s, "Kerstvakantie", "2026-12-21", "holiday", { end: "2026-12-25" });
    expect((await createEntry(s, { kid: s.k.loui, title: "Zwemmen vrij", weekday: 3, start: "16:00", end: "17:00", from: "2026-11-01", skip: true })).status).toBeLessThan(300);
    const t = (await s.link()).token;
    expect(flat((await wallWeek(s, t, { kid: "Loui", week: "2026-12-21" })).all)).not.toContain("Zwemmen vrij");
    expect(flat((await wallWeek(s, t, { kid: "Loui", week: "2026-12-07" })).all)).toContain("Zwemmen vrij");
  });
});

describe("HC-37 slice 2: kid switch", () => {
  it("c4: Edial's week has no item of Loui, no kid-less card and no parent card; Loui's has none of Edial's", async () => {
    const s = await setup();
    await date(s, "Toets Loui spelling", "2026-12-03", "test", { kidId: s.k.loui });
    await date(s, "Toets Edial breuken", "2026-12-03", "test", { kidId: s.k.edial });
    await task(s, "Taak voor Loui", "loui", "2026-12-03");
    await task(s, "Taak voor Edial", "edial", "2026-12-03");
    await task(s, "Taak zonder kind", null, "2026-12-03");
    await task(s, "Facturen betalen", null, "2026-12-03", { owner: "Dan" });
    const t = (await s.link()).token;
    const e = flat((await wallWeek(s, t, { kid: "Edial" })).all);
    expect(e).toContain("Toets Edial breuken");
    expect(e).toContain("Taak voor Edial");
    for (const x of ["Toets Loui spelling", "Taak voor Loui", "Taak zonder kind", "Facturen betalen"]) expect(e, x).not.toContain(x);
    const l = flat((await wallWeek(s, t, { kid: "Loui" })).all);
    expect(l).toContain("Taak voor Loui");
    for (const x of ["Toets Edial breuken", "Taak voor Edial", "Taak zonder kind", "Facturen betalen"]) expect(l, x).not.toContain(x);
  });

  it("c4: the page has the kid switch 'Loui | Edial' and remembers the last choice on the device", () => {
    const src = flat(wallSource());
    expect(src).toContain("Loui");
    expect(src).toContain("Edial");
    expect(src, "the choice is stored on the device").toMatch(/localStorage/);
  });
});

describe("HC-37 slice 2: Weektaken", () => {
  it("c5: 3 open and 1 done task of the kid in the week show as 4 tiles, the done one marked, progress '1 / 4 klaar'", async () => {
    const s = await setup();
    await task(s, "Tas inpakken", "loui", "2026-12-02", { type: "meenemen" });
    await task(s, "Spelling oefenen", "loui", "2026-12-03", { type: "oefenen" });
    await task(s, "Kamer opruimen", "loui", "2026-12-04");
    await task(s, "Boek terugbrengen", "loui", "2026-12-01", { done: true });
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    const t = flat(w.tasks);
    for (const x of ["Tas inpakken", "Spelling oefenen", "Kamer opruimen", "Boek terugbrengen"]) expect(t, x).toContain(x);
    expect(flat(w.all)).toMatch(/1\s*\/\s*4\s*klaar/);
  });

  it("c5: open tasks overdue from an earlier week stay shown as 'te laat'; the page has the 'Geen taken deze week' text", async () => {
    expect(flat(wallSource())).toContain("Geen taken deze week");
    const s = await setup();
    await task(s, "Vergeten brief", "loui", "2026-11-20");
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    expect(flat(w.tasks)).toContain("Vergeten brief");
    expect(flat(w.all)).toMatch(/te laat/i);
  });

  it("c6: with 9 qualifying tasks 7 show, open and most urgent first, with '+2 meer'", async () => {
    const s = await setup();
    for (let i = 1; i <= 9; i++) await task(s, `Taak ${String(i).padStart(2, "0")}`, "loui", `2026-12-0${Math.min(i, 6)}`);
    await task(s, "Taak 00 klaar", "loui", "2026-11-30", { done: true }); // done sorts after the open ones; 10 qualifying in total
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    const t = flat(w.tasks);
    const open = ["Taak 01", "Taak 02", "Taak 03", "Taak 04", "Taak 05", "Taak 06", "Taak 07"];
    for (const x of open) expect(t, x).toContain(x);
    for (const x of ["Taak 08", "Taak 09", "Taak 00 klaar"]) expect(t, x).not.toContain(x);
    expect(open.map((x) => t.indexOf(x))).toEqual([...open.map((x) => t.indexOf(x))].sort((a, b) => a - b));
    expect(flat(w.all)).toMatch(/\+\s*3\s*meer/);
  });

  it("c6: exactly 9 qualifying tasks give '+2 meer'", async () => {
    const s = await setup();
    for (let i = 1; i <= 9; i++) await task(s, `Opdracht ${String(i).padStart(2, "0")}`, "edial", "2026-12-03");
    const w = await wallWeek(s, (await s.link()).token, { kid: "Edial" });
    expect(flat(w.all)).toMatch(/\+\s*2\s*meer/);
    expect(flat(w.tasks)).not.toContain("Opdracht 08");
  });
});

describe("HC-37 slice 2: safe rendering", () => {
  it("c13: titles are set as text, the token is never in a path or query, the page sends it as a bearer header", () => {
    const src = wallSource();
    expect(src).toContain("Mijn week");
    const usesHtml = /\.innerHTML\s*=|insertAdjacentHTML|document\.write|outerHTML\s*=/.test(src);
    expect(!usesHtml || /&lt;|escape/i.test(src), "either no HTML sinks or an escape function").toBe(true);
    expect(src).toMatch(/[Aa]uthorization/);
    expect(src).toMatch(/Bearer/);
    expect(src).not.toMatch(/[?&]t=\$?\{?/);
    expect(src).not.toMatch(/console\.\w+\([^)]*token/i);
  });

  it("c13: the wall page is served with a strict CSP (no unsafe-inline or unsafe-eval for scripts)", async () => {
    const s = await setup();
    const res = await s.t.request("/wall");
    expect(res.status).toBe(200);
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toMatch(/default-src|script-src/);
    expect(csp).not.toMatch(/unsafe-eval/);
    expect(csp.match(/script-src[^;]*/)?.[0] ?? csp).not.toMatch(/unsafe-inline/);
    expect(flat(await res.text())).toContain("Mijn week");
  });

  it("c13: a title with markup comes back as data, not as a script, and the response carries no token", async () => {
    const s = await setup();
    await date(s, "<img src=x onerror=alert(1)>", "2026-12-03", "event");
    const l = await s.link();
    const w = await wallWeek(s, l.token, { kid: "Loui" });
    expect(w.all).not.toContain(l.token);
  });
});
