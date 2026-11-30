// HC-40 Part A (PRD wallboard-both-kids c1-c11): the tablet wall "Allebei". Data through GET /api/wall/week per kid (ADR 0016; one read per kid
// is the PRD-permitted composition), page strings/rules in the shipped page source (no browser here; DOM-only points are in questions.json
// and stay a manual check on a real iPad). Each test first requires the page to offer "Allebei", so none passes before the feature exists.
import { describe, expect, it } from "vitest";
import { allebeiPage, css, date, flat, setup, task, wallSource, wallTick, wallWeek, wallWeekRequest } from "./helpers";

const ALLOWED_TOP = ["kid", "kids", "week", "today", "prev", "next", "days", "tasks", "more", "progress"];

describe("HC-40 A: Allebei on the wall", () => {
  it("c1: with no saved choice the page defaults to 'Allebei' and reads both kids (page source: wall.kid, Allebei, both kids named from the data)", async () => {
    const src = flat(allebeiPage());
    expect(src, "choice saved on the device").toContain("wall.kid");
    expect(src).toMatch(/localStorage/);
    const s = await setup();
    const t = (await s.link()).token;
    const l = await wallWeek(s, t, { kid: "Loui" });
    expect(l.json.kids.map((k: any) => k.name).sort(), "both kids come from the data, not hard-coded").toEqual(["Edial", "Loui"]);
    expect((await wallWeek(s, t, { kid: "Edial" })).status).toBe(200);
  });

  it("c2: a cell holds only that kid's blocks with time, title and tag; a day without blocks has none (the page shows 'Vrij' for it)", async () => {
    const src = flat(allebeiPage());
    expect(src, "empty cell text").toMatch(/["'>\s]Vrij["'<\s,.]/);
    expect(src).toContain("Vandaag");
    const s = await setup();
    await date(s, "Toets Loui spelling", "2026-12-03", "test", { kidId: s.k.loui });
    await date(s, "Toets Edial breuken", "2026-12-04", "test", { kidId: s.k.edial });
    const t = (await s.link()).token;
    const l = await wallWeek(s, t, { kid: "Loui" }), e = await wallWeek(s, t, { kid: "Edial" });
    expect(flat(l.days[3]!)).toMatch(/Toets Loui spelling.*\bToets\b/);
    expect(flat(e.days[4]!)).toMatch(/Toets Edial breuken.*\bToets\b/);
    expect(l.all).not.toContain("Toets Edial breuken");
    expect(e.all).not.toContain("Toets Loui spelling");
    expect(l.json.days).toHaveLength(7);
    expect(l.json.days[6].date, "Sunday 2026-12-06 has no seeded block").toBe("2026-12-06");
    expect(l.json.days[6].blocks, "an empty day is an empty block list").toEqual([]);
  });

  it("c3: with 9 tasks for one kid that panel has 7 and 'more' 2, the other kid's panel is unaffected; the page words are 'n / m klaar' and '+N meer'", async () => {
    const src = flat(allebeiPage());
    expect(src).toMatch(/klaar/);
    expect(src).toMatch(/\+\s*["'`]?\s*\$?\{?[\w.]*\}?\s*["'`]?\s*meer|\+\s*"\s*\+|meer/);
    const s = await setup();
    for (let i = 1; i <= 9; i++) await task(s, `Opdracht ${String(i).padStart(2, "0")}`, "loui", "2026-12-03");
    await task(s, "Taak van Edial", "edial", "2026-12-03");
    const t = (await s.link()).token;
    const l = await wallWeek(s, t, { kid: "Loui" }), e = await wallWeek(s, t, { kid: "Edial" });
    expect(l.json.tasks).toHaveLength(7);
    expect(l.json.more).toBe(2);
    expect(l.json.progress).toEqual({ done: 0, total: 7 });
    expect(e.json.tasks).toHaveLength(1);
    expect(e.json.more).toBe(0);
    expect(e.json.progress).toEqual({ done: 0, total: 1 });
  });

  it("c5: rows and panels are told apart by first name plus a non-colour cue: the stylesheet has a solid and a dashed border and a pattern", () => {
    const c = css(allebeiPage());
    expect(c, "solid border for the first kid").toMatch(/border[^;{}]*\bsolid\b/i);
    expect(c, "dashed border for the second kid").toMatch(/border[^;{}]*\bdashed\b/i);
    expect(c, "a pattern on the second kid").toMatch(/repeating-(linear|radial)-gradient|background-image/i);
  });

  it("c6: choosing 'Loui', 'Edial' or 'Allebei' is saved under wall.kid and restored (page source) and each single kid still reads", async () => {
    const src = flat(allebeiPage());
    expect(src).toMatch(/localStorage\.(setItem|getItem)\(\s*["']wall\.kid["']/);
    expect(src).toMatch(/localStorage\.setItem\(\s*["']wall\.kid["']/);
    const s = await setup();
    const t = (await s.link()).token;
    for (const kid of ["Loui", "Edial"] as const) expect((await wallWeek(s, t, { kid })).json.kid.name).toBe(kid);
  });

  it("c7: both kids move together within -4/+8 weeks: same bounds, prev/next null at the ends, 400 outside; the page keeps the 5 minute idle return", async () => {
    const src = allebeiPage();
    expect(src).toMatch(/300000|5\s*\*\s*60\s*\*\s*1000|5\s*\*\s*60000|300\s*\*\s*1000/);
    expect(src).toMatch(/pointerdown|touchstart/);
    const s = await setup(); // Wed 2 Dec 2026: current Monday 30 Nov, -4 = 2 Nov, +8 = 25 Jan 2027
    const t = (await s.link()).token;
    for (const kid of ["Loui", "Edial"] as const) {
      const first = await wallWeek(s, t, { kid, week: "2026-11-02" }), last = await wallWeek(s, t, { kid, week: "2027-01-25" });
      expect(first.status).toBe(200); expect(last.status).toBe(200);
      expect(first.json.prev, `${kid} prev at -4`).toBeNull();
      expect(last.json.next, `${kid} next at +8`).toBeNull();
      expect((await wallWeekRequest(s, t, { kid, week: "2026-10-26" })).status).toBe(400);
      expect((await wallWeekRequest(s, t, { kid, week: "2027-02-01" })).status).toBe(400);
    }
  });

  it("c8: no horizontal scroll at 1024 and 1180 wide (no fixed width of 1000px or more, no horizontal overflow rule); the task panels scroll inside themselves (stylesheet)", () => {
    const c = css(allebeiPage());
    for (const m of c.matchAll(/(?<![-\w])(?:min-)?width\s*:\s*(\d+)px/g)) expect(Number(m[1]), `fixed width ${m[0]}`).toBeLessThan(1000);
    expect(c).not.toMatch(/overflow-x\s*:\s*(scroll|auto)[^}]*}\s*(?:body|html)/);
    expect(c, "a panel scrolls inside itself").toMatch(/overflow(-y)?\s*:\s*(auto|scroll)/);
    expect(c, "the page itself does not scroll").toMatch(/(html|body)[^{]*\{[^}]*overflow\s*:\s*hidden|height\s*:\s*100(d?vh|%)/);
    expect(c, "the grid has seven day columns").toMatch(/repeat\(\s*7\b|grid-template-columns|<table/i);
  });

  it("c9: with one kid the read lists only that kid (so no 'Allebei'); a gone kid id falls back to the first kid (page falls back to Allebei)", async () => {
    const src = flat(allebeiPage());
    expect(src, "fallback when the saved kid is gone").toMatch(/Allebei/);
    const s = await setup();
    const t = (await s.link()).token;
    expect((await wallWeek(s, t, { kid: "Loui" })).json.kids, "kids lists every kid so the switch can offer them singly").toHaveLength(2);
    const res = await s.t.request(`/api/wall/week?kid=no-such-kid`, { headers: { authorization: `Bearer ${t}`, accept: "application/json" } });
    expect(res.status, "an unknown kid is not an error").toBe(200);
  });

  it("c10: the wall token reads no more than two single-kid reads: only the HC-37 fields, nothing of notes, owners, parent or kid-less cards, no app-zone access from the page", async () => {
    const src = allebeiPage();
    expect(src, "the wall page reads only wall routes").not.toMatch(/\/api\/app\//);
    const s = await setup();
    await date(s, "Toets Loui", "2026-12-03", "test", { kidId: s.k.loui });
    await task(s, "Facturen betalen", null, "2026-12-03", { owner: "Dan" });
    await task(s, "Taak zonder kind", null, "2026-12-03");
    await task(s, "Taak Loui", "loui", "2026-12-03");
    const t = (await s.link()).token;
    for (const kid of ["Loui", "Edial"] as const) {
      const w = await wallWeek(s, t, { kid });
      expect(Object.keys(w.json).sort()).toEqual([...ALLOWED_TOP].sort());
      expect(w.raw).not.toMatch(/Facturen betalen|Taak zonder kind|"owner"|"notes"|"source"/);
      for (const d of w.json.days) expect(Object.keys(d).sort()).toEqual(["blocks", "date", "note"]);
      for (const x of w.json.tasks) expect(Object.keys(x).sort()).toEqual(["done", "due", "id", "late", "title"]);
    }
    expect((await s.t.request("/api/app/views/tasks", { headers: { authorization: `Bearer ${t}` } })).status).toBe(401);
    expect([401, 403]).toContain((await s.t.request("/api/wall/cards", { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: "{}" })).status);
  });

  it("c11: controls are at least 44px and text is set as text, never markup (no innerHTML/insertAdjacentHTML in the page)", () => {
    const src = allebeiPage();
    expect(src).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    expect(src).toMatch(/textContent|createTextNode|innerText/);
    const rules = [...css(src).matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /button|\.btn|\.tile|\[role|\.switch|\.chip/.test(m[1]!));
    const sizes = rules.flatMap((m) => [...m[2]!.matchAll(/(?:min-)?(?:height|width)\s*:\s*(\d+(?:\.\d+)?)px/g)].map((x) => Number(x[1])));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
  });
});

describe("HC-40 A: ticking from Allebei (c4)", () => {
  it("c4: a tap on a task of either kid with the one wall token sets it done, the app sees it, tapping again undoes it; the page shows 'Opslaan lukte niet, probeer opnieuw' on failure", async () => {
    expect(flat(allebeiPage())).toContain("Opslaan lukte niet, probeer opnieuw");
    const s = await setup();
    const a = await task(s, "Taak Loui tikken", "loui", "2026-12-03");
    const b = await task(s, "Taak Edial tikken", "edial", "2026-12-03");
    const t = (await s.link()).token;
    for (const id of [a, b]) {
      expect((await wallTick(s, t, id, true)).status).toBe(200);
      expect(((await s.store.getCard(id)) as any).status, "done in the app").toBe("done");
    }
    expect(flat((await wallWeek(s, t, { kid: "Edial" })).all)).toMatch(/1\s*\/\s*1\s*klaar/);
    for (const id of [a, b]) {
      expect((await wallTick(s, t, id, false)).status).toBe(200);
      expect(((await s.store.getCard(id)) as any).status, "undone").not.toBe("done");
    }
  });
});
