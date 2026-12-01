import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { signIn } from "../../../tests/acceptance/hc-phase1-foundation/helpers";
import { buildMyWeek } from "./domain/my-week";
import { PRINT_CSP, PRINT_SCRIPT, PRINT_HINT, PRINT_SCRIPT_HASH, renderPrint } from "./domain/print";

// "now" is Wednesday 2026-12-02 (week 49).
async function setup() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const kids = await store.kids();
  const loui = kids.find((k) => k.name === "Loui")!, edial = kids.find((k) => k.name === "Edial")!;
  const get = (q: string, headers: Record<string, string> = { cookie }) => t.request(`/api/app/my-week/print${q}`, { headers });
  return { t, store, loui, edial, get, cookie };
}

describe("print page", () => {
  it("pins the CSP script hash to the script", () => {
    expect(`sha256-${createHash("sha256").update(PRINT_SCRIPT).digest("base64")}`).toBe(PRINT_SCRIPT_HASH);
    expect(PRINT_CSP).toContain(`script-src '${PRINT_SCRIPT_HASH}'`);
  });

  it("prints one landscape A4 page for the chosen kid, same model as the wall", async () => {
    const s = await setup();
    for (const [i, done] of [false, false, false, true].entries()) {
      const c = (await s.store.createCard({ title: `Taak ${i}`, type: "taak", kidId: s.loui.id, due: "2026-12-03" })).card;
      if (done) await s.store.setCardDone(c.id, true);
    }
    await s.store.createCard({ title: "Van Edial", type: "taak", kidId: s.edial.id, due: "2026-12-03" });
    const res = await s.get(`?kid=${s.loui.id}&week=2026-12-02`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toBe(PRINT_CSP);
    expect(res.headers.get("x-print-page")).toBeNull();
    const html = await res.text();
    expect(html).toContain("@page{size:A4 landscape");
    expect(html).toContain("Mijn week &ndash; Loui");
    expect(html).toContain("Week 49, 30 november t/m 6 december");
    expect(html.match(/<section class="kid"/g)).toHaveLength(1);
    expect(html.match(/class="day"/g)).toHaveLength(7);
    expect(html.match(/<li><span class="box/g)).toHaveLength(4);
    expect(html.match(/class="box on"/g)).toHaveLength(1);
    expect(html).toContain("1 / 4 klaar");
    expect(html).not.toContain("Van Edial");
    // the wall reads the same model
    const link = await s.t.request("/api/app/wall/link", { method: "POST", headers: { cookie: s.cookie, origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    const token = ((await link.json()) as any).token;
    const wk: any = await (await s.t.request(`/api/wall/week?kid=${s.loui.id}&week=2026-12-02`, { headers: { authorization: `Bearer ${token}` } })).json();
    expect(wk.tasks.map((t: any) => t.title).sort()).toEqual(["Taak 0", "Taak 1", "Taak 2", "Taak 3"]);
    expect(wk.week.isoWeek).toBe(49);
  });

  it("shows 7 tasks and +N meer, and an empty day or empty task area in words", async () => {
    const s = await setup();
    for (let i = 0; i < 9; i++) await s.store.createCard({ title: `T${i}`, type: "oefenen", kidId: s.loui.id, due: "2026-12-04" });
    const html = await (await s.get(`?kid=Loui&week=2026-12-02`)).text();
    expect(html.match(/<li><span class="box/g)).toHaveLength(7);
    expect(html).toContain("+2 meer");
    expect(html).toContain("Vrije dag, geen vaste blokken");
    const empty = await (await s.get(`?kid=${s.edial.id}`)).text();
    expect(empty).toContain("Geen taken deze week");
  });

  it("'both' gives ONE page (one sheet, no forced break), both kids, solid and dashed cues, capped blocks and +N meer", async () => {
    const s = await setup();
    await s.store.createCard({ title: "Alleen Loui", type: "taak", kidId: s.loui.id, due: "2026-12-03" });
    await s.store.createCard({ title: "Alleen Edial", type: "taak", kidId: s.edial.id, due: "2026-12-03" });
    for (const l of "ABCDEFGHIJ") await s.store.createDate({ title: `Blok ${l}`, start: "2026-12-03", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: s.loui.id } as never);
    const html = await (await s.get("?kid=both&week=2026-12-02")).text();
    expect(html.split('<section class="sheet">')).toHaveLength(2);
    expect(html).not.toContain('<section class="kid">');
    expect(html).not.toMatch(/break-after:page|page-break-after:always/);
    expect(html).toContain("Mijn week &ndash; Edial en Loui");
    expect(html).toContain("Alleen Loui");
    expect(html).toContain("Alleen Edial");
    expect(html).toContain("1.5px solid");
    expect(html).toContain("1.5px dashed");
    // cap: 10 blocks (+ the seeded schedule) in one cell: first BOTH_CAP-1 shown, the rest as +N meer
    expect(html).toContain("Blok A<");
    expect(html).not.toContain("Blok J<");
    expect(html).toMatch(/<p class="more">\+\d+ meer<\/p>/);
    expect(html).toContain("Vrij");
  });

  it("the app week read is parent-only and equals the wall shape for one kid and { weeks } for both", async () => {
    const s = await setup();
    const get = (q: string, headers: Record<string, string> = { cookie: s.cookie }) => s.t.request(`/api/app/my-week/week${q}`, { headers });
    const one: any = await (await get(`?kid=${s.loui.id}&week=2026-12-02`)).json();
    expect(one.kid.name).toBe("Loui");
    const both: any = await (await get("?kid=both")).json();
    expect(both.weeks.map((w: any) => w.kid.name)).toEqual(["Edial", "Loui"]);
    expect((await get("?kid=both&week=2030-01-01")).status).toBe(400);
    expect((await get("?kid=both", {})).status).toBe(401);
    expect((await get("?kid=both", { authorization: "Bearer nope" })).status).toBe(401);
  });

  it("escapes titles, has no buttons in print media, and rejects bad input", async () => {
    const s = await setup();
    await s.store.createCard({ title: "<script>x</script> & \"q\"", type: "taak", kidId: s.loui.id, due: "2026-12-03" });
    const html = await (await s.get(`?kid=Loui`)).text();
    expect(html).not.toContain("<script>x");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot;");
    expect(html).toContain("@media print{.bar{display:none}}");
    expect(html, "no button, no nav on the page").not.toMatch(/<button\b|<nav\b/i);
    expect(html).toContain("window.print()");
    expect((await s.get("?kid=nope")).status).toBe(404);
    expect((await s.get("?kid=both&week=2026-02-30")).status).toBe(400);
    expect((await s.get("?week=junk")).status).toBe(400);
  });

  it("is a parent route: the wall token, no session and no token all get 401", async () => {
    const s = await setup();
    const link = await s.t.request("/api/app/wall/link", { method: "POST", headers: { cookie: s.cookie, origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    const token = ((await link.json()) as any).token;
    expect((await s.get("?kid=both", { authorization: `Bearer ${token}` })).status).toBe(401);
    expect((await s.get("?kid=both", {})).status).toBe(401);
    expect((await s.t.request("/api/wall/my-week/print", { headers: { authorization: `Bearer ${token}` } })).status).toBe(404);
  });

  it("renderPrint: one kid page for one week, one sheet for two weeks", () => {
    const k = { id: "L", name: "Loui" };
    const w = buildMyWeek({ monday: "2026-12-07", today: "2026-12-09", kid: k, kids: [k], dates: [], cards: [], entries: [] });
    expect(renderPrint([w]).match(/<section class="kid"/g)).toHaveLength(1);
    const two = renderPrint([w, w]);
    expect(two.match(/<section class="sheet"/g)).toHaveLength(1);
    expect(two).not.toContain('<section class="kid"');
  });

  it("HC-49: margins of 10mm, sheet heights fit the 190mm printable area, rows flex to fill, and a hint for a margin-less print dialog", () => {
    const k = { id: "L", name: "Loui" };
    const w = buildMyWeek({ monday: "2026-12-07", today: "2026-12-09", kid: k, kids: [k], dates: [], cards: [], entries: [] });
    for (const html of [renderPrint([w]), renderPrint([w, w])]) {
      expect(html).toContain("@page{size:A4 landscape;margin:10mm}");
      const heights = [...html.matchAll(/\.(?:kid|sheet)\{height:(\d+)mm/g)].map((m) => Number(m[1]));
      expect(heights.length).toBeGreaterThan(0);
      for (const h of heights) { expect(h).toBeLessThanOrEqual(190); expect(h).toBeGreaterThanOrEqual(180); }
      expect(html).toContain(PRINT_HINT);
    }
    expect(renderPrint([w, w])).toContain("grid-template-rows:5mm minmax(0,1fr) minmax(0,1fr)");
  });
});
