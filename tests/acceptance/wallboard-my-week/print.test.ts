// HC-37 slice A (PRD wallboard-my-week c15-c17 + ADR 0016): A4 print "Mijn week" for signed-in parents at
// GET /api/app/my-week/print?kid=<kid id>|both&week=<day> (adapters in helpers.ts). The old /api/app/loui-week/print is untouched by HC-37.
import { describe, expect, it } from "vitest";
import { createEntry } from "../calendar-recurring-maillinks/helpers";
import { TICKED, date, flat, kidSections, printBothRequest, printKidRequest, rowOf, setup, strip, task, wallWeek, type S } from "./helpers";

async function page(s: S, kid: "Loui" | "Edial", week = "2026-12-02") {
  const res = await printKidRequest(s, kid, { cookie: s.cookie }, week);
  expect(res.status).toBe(200);
  const html = await res.text();
  return { html, text: flat(strip(html)) };
}
describe("HC-37 slice A: the A4 page for one kid", () => {
  it("c15: header 'Mijn week', kid first name, week number; seven columns; A4 landscape; black on white", async () => {
    const s = await setup();
    await date(s, "Toets Aardrijkskunde", "2026-12-03", "test", { kidId: s.k.edial });
    const p = await page(s, "Edial");
    expect(p.text).toContain("Mijn week");
    expect(p.text).toContain("Edial");
    expect(p.text).toMatch(/\b49\b/);
    expect(p.text).toContain("Toets Aardrijkskunde");
    for (const d of ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"]) expect(p.text, d).toMatch(new RegExp(`\\b${d}\\b|\\b${d.slice(0, 2)}\\b`));
    expect(p.html).toMatch(/@page[^}]*size\s*:[^;}]*A4[^;}]*landscape|@page[^}]*size\s*:[^;}]*landscape[^;}]*A4/i);
    expect(p.html, "black text").toMatch(/color\s*:\s*(#000\b|#000000|black)/i);
  });

  it("c15: no buttons, navigation or kid switch on the paper, and no content of the other kid", async () => {
    const s = await setup();
    await date(s, "Toets van Loui", "2026-12-03", "test", { kidId: s.k.loui });
    await date(s, "Toets van Edial", "2026-12-03", "test", { kidId: s.k.edial });
    const p = await page(s, "Edial");
    expect(p.text).toContain("Mijn week");
    expect(p.html).not.toMatch(/<button\b|<nav\b|type=["']?button|role=["']?(button|tab|radio)/i);
    expect(p.text).not.toContain("Vandaag");
    expect(p.text).not.toContain("Toets van Loui");
    expect(p.text).not.toMatch(/\bLoui\b/);
  });

  it("c15: blocks as on screen: time, title and the category tag in words", async () => {
    const s = await setup();
    expect((await createEntry(s, { kid: s.k.loui, title: "Voetbal training", weekday: 3, start: "16:00", end: "17:15", from: "2026-11-01", skip: false })).status).toBeLessThan(300);
    const p = await page(s, "Loui");
    expect(p.text).toContain("Voetbal training");
    expect(p.text).toMatch(/16[:.]00\s*[-–—]\s*17[:.]15/);
    expect(p.text).toMatch(/\bSport\b/);
  });

  it("c15: the week and kid are chosen by the parent: another week number and range for another week", async () => {
    const s = await setup();
    const p = await page(s, "Loui", "2026-12-09");
    expect(p.text).toMatch(/\b50\b/);
    expect(p.text).not.toMatch(/\b49\b/);
  });

  it("c15: without a session the print page is refused and leaks nothing", async () => {
    const s = await setup();
    await date(s, "Toets geheim", "2026-12-03", "test", { kidId: s.k.loui });
    expect((await page(s, "Loui")).text, "sanity: a parent gets the Mijn week page").toContain("Mijn week");
    const res = await s.t.request(`/api/app/my-week/print?week=2026-12-02&kid=${s.k.loui}`, { redirect: "manual" });
    expect(res.status).not.toBe(200);
    expect(await res.text()).not.toContain("Toets geheim");
  });
});

describe("HC-37 slice A: Weektaken on paper", () => {
  it("c16: 3 open and 1 done task print as 4 checkboxes with titles, the done one ticked, the open ones empty", async () => {
    const s = await setup();
    await task(s, "Tas inpakken", "loui", "2026-12-02", { type: "meenemen" });
    await task(s, "Spelling oefenen", "loui", "2026-12-03", { type: "oefenen" });
    await task(s, "Kamer opruimen", "loui", "2026-12-04");
    await task(s, "Boek terugbrengen", "loui", "2026-12-01", { done: true });
    const p = await page(s, "Loui");
    for (const x of ["Tas inpakken", "Spelling oefenen", "Kamer opruimen", "Boek terugbrengen"]) expect(p.text, x).toContain(x);
    for (const x of ["Tas inpakken", "Spelling oefenen", "Kamer opruimen", "Boek terugbrengen"]) expect(rowOf(p.html, x), `${x} has a box in its row`).not.toBe("");
    expect(TICKED.test(rowOf(p.html, "Boek terugbrengen")), "done is ticked").toBe(true);
    for (const x of ["Tas inpakken", "Spelling oefenen", "Kamer opruimen"]) expect(TICKED.test(rowOf(p.html, x)), `${x} is empty`).toBe(false);
  });

  it("c16: with 9 tasks 7 print and '+2 meer'", async () => {
    const s = await setup();
    for (let i = 1; i <= 9; i++) await task(s, `Opdracht ${String(i).padStart(2, "0")}`, "loui", "2026-12-03");
    const p = await page(s, "Loui");
    for (let i = 1; i <= 7; i++) expect(p.text).toContain(`Opdracht 0${i}`);
    expect(p.text).not.toContain("Opdracht 08");
    expect(p.text).toMatch(/\+\s*2\s*meer/);
    for (let i = 1; i <= 7; i++) expect(rowOf(p.html, `Opdracht 0${i}`), `Opdracht 0${i} has a box`).not.toBe("");
  });

  it("c16: the print uses the wall read model: the same tasks and blocks as the wall for the same week and kid", async () => {
    const s = await setup();
    await date(s, "Toets Aardrijkskunde", "2026-12-03", "test", { kidId: s.k.loui });
    for (let i = 1; i <= 9; i++) await task(s, `Opdracht ${String(i).padStart(2, "0")}`, "loui", "2026-12-03");
    const wall = flat((await wallWeek(s, (await s.link()).token, { kid: "Loui" })).all);
    const p = await page(s, "Loui");
    const titles = ["Toets Aardrijkskunde", ...Array.from({ length: 9 }, (_, i) => `Opdracht 0${i + 1}`)];
    for (const x of titles) expect(p.text.includes(x), x).toBe(wall.includes(x));
  });
});

describe("HC-37 slice A: Print beide", () => {
  it("c17: 'Print beide' gives two pages, one per kid, with a page break between and nothing of one kid on the other's page", async () => {
    const s = await setup();
    await date(s, "Toets van Loui", "2026-12-03", "test", { kidId: s.k.loui });
    await date(s, "Toets van Edial", "2026-12-03", "test", { kidId: s.k.edial });
    const res = await printBothRequest(s, { cookie: s.cookie });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html, "a page break rule").toMatch(/page-break-(before|after)\s*:\s*always|break-(before|after)\s*:\s*page/i);
    const parts = kidSections(html);
    expect(parts, "one section.kid per kid").toHaveLength(2);
    const l = parts.find((x) => x.includes("Toets van Loui"))!;
    const e = parts.find((x) => x.includes("Toets van Edial"))!;
    expect(l).toBeTruthy();
    expect(e).toBeTruthy();
    expect(l).not.toContain("Toets van Edial");
    expect(e).not.toContain("Toets van Loui");
    for (const part of parts) expect(flat(strip(part)), "each page has its own header").toContain("Mijn week");
  });

  it("c17: the wall token cannot reach the print routes (401/403) and gets no data", async () => {
    const s = await setup();
    await date(s, "Toets van Loui", "2026-12-03", "test", { kidId: s.k.loui });
    const l = await s.link();
    expect((await printBothRequest(s, { cookie: s.cookie })).status, "sanity: parents can").toBe(200);
    expect((await printKidRequest(s, "Loui", { cookie: s.cookie })).status, "sanity: parents can print one kid").toBe(200);
    const bearer = { authorization: `Bearer ${l.token}` };
    for (const res of [
      await printBothRequest(s, bearer),
      await printKidRequest(s, "Loui", bearer),
    ]) {
      expect(res.status).toBe(401);
      expect(await res.text()).not.toContain("Toets van Loui");
    }
    for (const res of [
      await s.t.request("/api/app/loui-week/print?week=2026-12-02&kid=Loui", { headers: bearer }),
      await s.t.request("/print", { headers: bearer }),
    ]) {
      expect([401, 403, 404]).toContain(res.status);
      expect(await res.text()).not.toContain("Toets van Loui");
    }
  });
});
