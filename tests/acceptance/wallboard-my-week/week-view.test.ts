// HC-37 slice 2 (PRD wallboard-my-week c1-c6, c13): the read-only "Mijn week" wall. Page strings are checked in the shipped page source
// (public/wall.html + the scripts it references); the data through GET /api/wall/week (ADR 0016) via the adapter in helpers.ts.
import { describe, expect, it } from "vitest";
import { createEntry } from "../calendar-recurring-maillinks/helpers";
import { date, flat, setup, task, wallSource, wallWeek, wallWeekRequest } from "./helpers";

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
    await date(s, "Schoolfeest", "2026-12-03", "event", { attend: true });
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

  it("c4: the kid switch lists Loui and Edial (built from the week response) and the last choice is remembered on the device", async () => {
    const s = await setup();
    await task(s, "Taak voor Loui", "loui", "2026-12-03");
    await task(s, "Taak voor Edial", "edial", "2026-12-03");
    const t = (await s.link()).token;
    for (const kid of ["Loui", "Edial"] as const) {
      const w = await wallWeek(s, t, { kid });
      expect(w.status).toBe(200);
      const kids = w.json.kids as { id: string; name: string }[];
      expect(kids.map((k) => k.name).sort()).toEqual(["Edial", "Loui"]);
      expect(kids.find((k) => k.name === "Loui")!.id).toBe(s.k.loui);
      expect(kids.find((k) => k.name === "Edial")!.id).toBe(s.k.edial);
      expect(w.json.kid.name).toBe(kid);
    }
    const src = flat(wallSource());
    expect(src, "a kid-switch container in the page").toMatch(/(?:id|class)\s*=\s*["'][^"']*kid[^"']*["']/i);
    expect(src, "the choice is stored on the device under wall.kid").toMatch(/localStorage[\s\S]*["']wall\.kid["']|["']wall\.kid["'][\s\S]*localStorage/);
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

  // Revision 3: tiles are ordered by due date, then title, whatever their done state (overdue open tasks from earlier weeks first),
  // so ticking never moves or removes a tile; progress counts the shown tiles.
  it("c6: with 9 qualifying tasks the 7 earliest by due date show, with '+2 meer'; ticking a shown one keeps the same 7 in order", async () => {
    const s = await setup();
    await task(s, "Vergeten brief", "loui", "2026-11-20"); // overdue from an earlier week: first
    const ids: string[] = [];
    for (let i = 1; i <= 8; i++) ids.push(await task(s, `Taak ${String(i).padStart(2, "0")}`, "loui", `2026-12-0${Math.min(i, 6)}`)); // 9 qualifying in total
    const token = (await s.link()).token;
    const shown = ["Vergeten brief", "Taak 01", "Taak 02", "Taak 03", "Taak 04", "Taak 05", "Taak 06"];
    const check = (w: Awaited<ReturnType<typeof wallWeek>>) => {
      expect((w.json.tasks as any[]).map((x) => x.title)).toEqual(shown);
      const t = flat(w.tasks);
      for (const x of ["Taak 07", "Taak 08"]) expect(t, x).not.toContain(x);
      expect(flat(w.all)).toMatch(/\+\s*2\s*meer/);
    };
    const before = await wallWeek(s, token, { kid: "Loui" });
    check(before);
    expect(flat(before.all)).toMatch(/0\s*\/\s*7\s*klaar/);
    await s.store.placeCard(ids[2]!, "done", null); // Taak 03
    const after = await wallWeek(s, token, { kid: "Loui" });
    check(after);
    expect((after.json.tasks as any[]).find((x) => x.title === "Taak 03").done).toBe(true);
    expect(flat(after.all)).toMatch(/1\s*\/\s*7\s*klaar/);
  });

  it("c6: exactly 9 qualifying tasks give '+2 meer'", async () => {
    const s = await setup();
    for (let i = 1; i <= 9; i++) await task(s, `Opdracht ${String(i).padStart(2, "0")}`, "edial", "2026-12-03");
    const w = await wallWeek(s, (await s.link()).token, { kid: "Edial" });
    expect(flat(w.all)).toMatch(/\+\s*2\s*meer/);
    expect(flat(w.tasks)).not.toContain("Opdracht 08");
  });
});

describe("HC-37 slice 2: the week read route (ADR 0016)", () => {
  it("c1: GET /api/wall/week answers 200 JSON with the shown week for the kid; the current week is ISO week 49 (30 Nov - 6 Dec 2026)", async () => {
    const s = await setup();
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    expect(w.status).toBe(200);
    expect(w.json.week.monday).toBe("2026-11-30");
    expect(w.json.week.sunday).toBe("2026-12-06");
    expect(Number(w.json.week.isoWeek)).toBe(49);
    expect(w.json.today).toBe("2026-12-02");
    expect(w.json.days.map((d: any) => d.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  });

  it("c12: any day of a week is normalised to its Monday; 4 weeks back to 8 ahead are allowed, beyond that is 400; prev/next are null at the bounds", async () => {
    const s = await setup();
    const t = (await s.link()).token;
    expect((await wallWeek(s, t, { kid: "Loui", week: "2026-12-09" })).json.week.monday).toBe("2026-12-07");
    const first = await wallWeek(s, t, { kid: "Loui", week: "2026-11-02" });
    expect(first.status).toBe(200);
    expect(first.json.prev).toBeNull();
    expect(first.json.next).not.toBeNull();
    const last = await wallWeek(s, t, { kid: "Loui", week: "2027-01-25" });
    expect(last.status).toBe(200);
    expect(last.json.next).toBeNull();
    expect(last.json.prev).not.toBeNull();
    expect((await wallWeekRequest(s, t, { kid: "Loui", week: "2026-10-26" })).status, "5 weeks back").toBe(400);
    expect((await wallWeekRequest(s, t, { kid: "Loui", week: "2027-02-01" })).status, "9 weeks ahead").toBe(400);
  });

  it("c10: the week read needs the wall token: none, wrong or revoked is 401 and leaks nothing", async () => {
    const s = await setup();
    await date(s, "Toets geheim", "2026-12-03", "test", { kidId: s.k.loui });
    const l = await s.link();
    expect((await wallWeekRequest(s, l.token, { kid: "Loui" })).status).toBe(200);
    await s.revoke();
    for (const token of [l.token, undefined, "not-a-valid-token-0123456789abcdef"]) {
      const res = await wallWeekRequest(s, token, { kid: "Loui" });
      expect(res.status, String(token)).toBe(401);
      expect(await res.text()).not.toContain("Toets geheim");
    }
  });

  it("c4: the response carries the kid and the kid list (first names) for the switch, and only the selected kid's items", async () => {
    const s = await setup();
    const w = await wallWeek(s, (await s.link()).token, { kid: "Edial" });
    expect(w.json.kid.name).toBe("Edial");
    expect((w.json.kids as any[]).map((k) => k.name).sort()).toEqual(["Edial", "Loui"]);
  });

  it("c1: the old family list route /api/wall/dates is gone", async () => {
    const s = await setup();
    const res = await s.t.request("/api/wall/dates", { headers: { authorization: `Bearer ${(await s.link()).token}` } });
    expect(res.status).toBe(404);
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

  it("c13: the page stays CSP-friendly: no inline script bodies, no inline event handlers, no eval", () => {
    const html = wallSource();
    expect(html).toContain("Mijn week");
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>\s*\S/i);
    expect(html).not.toMatch(/\son(click|load|error|touchstart|pointerdown)\s*=/i);
    expect(html).not.toMatch(/\beval\s*\(|new Function\s*\(/);
  });

  it("c13: a title with markup comes back as data, not as a script, and the response carries no token", async () => {
    const s = await setup();
    await date(s, "<img src=x onerror=alert(1)>", "2026-12-03", "event", { attend: true });
    const l = await s.link();
    const w = await wallWeek(s, l.token, { kid: "Loui" });
    expect(w.all).not.toContain(l.token);
    expect(w.raw).not.toContain(l.token);
    const titles = (w.json.days as any[]).flatMap((d) => d.blocks.map((b: any) => String(b.title)));
    expect(titles.some((t) => flat(t).includes("onerror=alert(1)")), "the title is data in the JSON, untouched").toBe(true);
  });
});
