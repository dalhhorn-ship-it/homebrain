// HC-14 / HC-15 acceptance (PRD hc-phase1-loui). Server-observable criteria only: c1-c3, c5, c6 (print view) and c7-c9 (server side),
// c11-c13 (wall). c4 (A4 layout), c9 refresh timer, c10 wake lock runtime and c14 (viewport font size) are browser/UI behaviour.
import { describe, expect, it } from "vitest";
import { kidIds, setup } from "./helpers";

const sel = (h: string, re: RegExp) => (h.match(re) ?? []).length;
const BOXES = /<input[^>]*type=["']?checkbox|☐|□/g;

async function seedWeek(s: Awaited<ReturnType<typeof setup>>) {
  const k = await kidIds(s);
  const d = (title: string, start: string, kind: any, extra: any = {}) =>
    s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...extra });
  const t1 = (await d("Topografie Groningen", "2026-12-03", "test", { kidId: k.loui })).date;
  const t2 = (await d("Spelling hoofdstuk 3", "2026-12-04", "test", { kidId: k.loui })).date;
  const t3 = (await d("Breuken Edialtoets", "2026-12-03", "test", { kidId: k.edial })).date;
  await d("Studiedag", "2026-12-07", "study_day");
  for (const [dt, kid, n] of [[t1, k.loui, "Topo"], [t2, k.loui, "Spel"], [t3, k.edial, "Breuk"]] as const)
    for (let i = 1; i <= 2; i++) await s.store.createCard({ title: `Oefenen ${n} ${i}`, type: "oefenen", testDateId: dt.id, kidId: kid, due: "2026-12-02" });
  await s.store.createCard({ title: "Facturen betalen", owner: "Dan", due: "2026-12-03" });
  return k;
}

describe("HC-14 Loui's week (print view)", () => {
  it("c1: lists Loui's 2 tests each with 2-3 empty checkboxes; no Edial test, no parent card, no owner names", async () => {
    const s = await setup();
    await seedWeek(s);
    const res = await s.week();
    expect(res.status).toBe(200);
    const html = await s.text(res);
    expect(html).toContain("Topografie Groningen");
    expect(html).toContain("Spelling hoofdstuk 3");
    const boxes = sel(html, BOXES);
    expect(boxes).toBeGreaterThanOrEqual(4);
    expect(boxes).toBeLessThanOrEqual(6);
    expect(html).not.toMatch(/checked/i);
    expect(html).not.toContain("Breuken");
    expect(html).not.toContain("Oefenen Breuk");
    expect(html).not.toContain("Facturen betalen");
    expect(html).not.toMatch(/\bDan\b|\bPartner\b/);
  });

  it("c2: a meenemen note on Thursday appears under Thursday", async () => {
    const s = await setup();
    const k = await kidIds(s);
    await s.store.createCard({ title: "Zwemspullen", type: "meenemen", due: "2026-12-03", kidId: k.loui });
    await s.store.createDate({ title: "Kerstontbijt", start: "2026-12-04T07:30:00Z", kind: "event", attend: true, visibility: "family", status: "confirmed" } as any);
    const html = await s.text(await s.week());
    const thu = html.indexOf("Donderdag");
    const fri = html.indexOf("Vrijdag");
    const bring = html.indexOf("Zwemspullen");
    expect(thu).toBeGreaterThanOrEqual(0);
    expect(bring).toBeGreaterThan(thu);
    expect(fri).toBeGreaterThan(bring);
  });

  it("c3: a school event this week shows with date and time", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Kerstontbijt", start: "2026-12-04T07:30:00Z", kind: "event", attend: true, visibility: "family", status: "confirmed" } as any);
    const html = await s.text(await s.week());
    expect(html).toContain("Kerstontbijt");
    expect(html).toMatch(/08[:.]30/);
    expect(html).toMatch(/\b4 dec|04-12|4\/12|2026-12-04|vrijdag 4/i);
  });

  it("c5: an empty week says 'Geen toetsen of afspraken deze week'", async () => {
    const s = await setup();
    const html = await s.text(await s.week());
    expect(html).toContain("Geen toetsen of afspraken deze week");
  });

  it("c6: a signed-in parent gets the print view; a visitor with no session gets no access and no data", async () => {
    const s = await setup();
    await seedWeek(s);
    expect((await s.week()).status).toBe(200);
    const anon = await s.t.request("/api/app/loui-week", { redirect: "manual" });
    expect(anon.status).not.toBe(200);
    expect(await anon.text()).not.toContain("Topografie Groningen");
  });
});

describe("HC-15 wall mode", () => {
  async function seedWall(s: Awaited<ReturnType<typeof setup>>) {
    const k = await kidIds(s);
    const d = (title: string, start: string, kind: any, extra: any = {}) =>
      s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...extra });
    await d("Kerstvakantie", "2026-12-19", "holiday");
    await d("Studiedag", "2026-12-04", "study_day");
    await d("Voorstelling Louis klas", "2026-12-08", "event", { kidId: k.loui });
    await d("Schoolreisje Edialklas", "2026-12-10", "event", { kidId: k.edial });
    await s.store.createCard({ title: "Facturen betalen", owner: "Dan", due: "2026-12-03" });
    await s.store.createSummary({ text: "Geheime samenvatting nieuwsbrief xyz", kidId: k.loui });
    return k;
  }
  const order = (html: string, titles: string[]) => titles.map((x) => html.indexOf(x));

  it("c7: the link created by a parent shows the next key dates sorted by date and nothing else, with no login", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    expect(l.status).toBeLessThan(300);
    expect(l.token.length).toBeGreaterThanOrEqual(24);
    const res = await s.wall(l.path);
    expect(res.status).toBe(200);
    const html = await s.text(res);
    const idx = order(html, ["Studiedag", "Voorstelling Louis klas", "Schoolreisje Edialklas", "Kerstvakantie"]);
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(html).not.toContain("Facturen betalen");
    expect(html).not.toContain("Geheime samenvatting");
  });

  it("c8: 'Alleen Loui' hides Edial items but keeps family-wide dates; 'Hele gezin' shows both", async () => {
    const s = await setup();
    await seedWall(s);
    const loui = await s.text(await s.wall((await s.link("loui")).path));
    expect(loui).toContain("Voorstelling Louis klas");
    expect(loui).toContain("Studiedag");
    expect(loui).toContain("Kerstvakantie");
    expect(loui).not.toContain("Schoolreisje Edialklas");
    const fam = await s.text(await s.wall((await s.link("family")).path));
    expect(fam).toContain("Voorstelling Louis klas");
    expect(fam).toContain("Schoolreisje Edialklas");
  });

  it("c9: a Date added in the app shows on the wall page on its next load", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    expect(await s.text(await s.wall(l.path))).not.toContain("Sinterklaasviering");
    await s.store.createDate({ title: "Sinterklaasviering", start: "2026-12-05", allDay: true, kind: "event", visibility: "family", status: "confirmed" });
    expect(await s.text(await s.wall(l.path))).toContain("Sinterklaasviering");
  });

  it("c10: the page requests a screen wake lock and guards for browsers without support", async () => {
    const s = await setup();
    const html = await s.text(await s.wall((await s.link()).path));
    expect(html).toContain("wakeLock");
    expect(html).toMatch(/['"]wakeLock['"]\s+in\s+navigator|navigator\.wakeLock\s*(&&|\?)|if\s*\(\s*!?\s*navigator\.wakeLock/);
  });

  it("c11: a revoked link and a wrong token are refused with no data", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    expect((await s.wall(l.path)).status).toBe(200);
    expect((await s.revoke(l.id)).status).toBeLessThan(300);
    for (const path of [l.path, "/api/wall/not-a-valid-token-0123456789abcdef"]) {
      const res = await s.wall(path);
      expect([401, 403, 404]).toContain(res.status);
      const body = await res.text();
      expect(body).not.toContain("Studiedag");
      expect(body).not.toContain("Kerstvakantie");
    }
  });

  it("c12: write requests with a link token are rejected and change nothing", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    const before = (await s.store.listDates()).length;
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await s.t.request(l.path, { method, headers: { origin: "http://localhost", "content-type": "application/json" }, body: method === "DELETE" ? undefined : JSON.stringify({ title: "Hack", start: "2026-12-05" }) });
      expect([401, 403, 404, 405]).toContain(res.status);
    }
    const viaApp = await s.t.request("/api/app/wall-links", { method: "POST", headers: { authorization: `Bearer ${l.token}`, origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    expect([401, 403]).toContain(viaApp.status);
    expect((await s.store.listDates()).length).toBe(before);
  });

  it("c13: the wall page source contains no email addresses, card owners or summary text", async () => {
    const s = await setup();
    await seedWall(s);
    const html = await s.text(await s.wall((await s.link()).path));
    expect(html).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(html).not.toMatch(/\bDan\b|\bPartner\b/);
    expect(html).not.toContain("Facturen betalen");
    expect(html).not.toContain("Geheime samenvatting");
  });
});
