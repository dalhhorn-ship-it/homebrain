// HC-14 / HC-15 acceptance (PRD hc-phase1b-loui). Routes from the PRD: GET /api/app/loui-week, GET /print, POST|DELETE /api/app/wall/link,
// GET /api/wall/dates (Authorization: Bearer), static public/wall.html. Response shapes are not named: JSON is searched as text.
// Not locked (see manifest questions): week picker parameter (c4), A4 fit (c3), refresh timer/offline hint (c9), font sizes (c10).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

const NOW = "2026-12-02T10:00:00+01:00"; // Wednesday; week = 30 Nov - 6 Dec
const BOXES = /<input[^>]*type=["']?checkbox|☐|□/g;
const WALL = "public/wall.html";
// the static page may keep its script inline or in a sibling file it references
const wallSource = () => {
  const html = readFileSync(WALL, "utf8");
  const refs = [...html.matchAll(/<script[^>]*\ssrc="\/?([^"]+)"/g)].map((m) => m[1]).filter((f) => !/^https?:/.test(f));
  return [html, ...refs.map((f) => readFileSync(`public/${f.replace(/^public\//, "")}`, "utf8"))].join("\n");
};

async function setup() {
  const t = createTestApp({ now: NOW });
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const kids = await store.kids();
  const k = { loui: kids.find((x: any) => x.name === "Loui")!.id, edial: kids.find((x: any) => x.name === "Edial")!.id };
  const week = () => t.request("/api/app/loui-week?format=json", { headers: { cookie, accept: "application/json" } });
  // PRD says "/print" without naming the zone; accept the root path or the app-zone path.
  const print = async () => {
    const r = await t.request("/print", { headers: { cookie } });
    return r.status === 404 ? t.request("/api/app/loui-week/print", { headers: { cookie } }) : r;
  };
  // HC-37 ADR 0016: a link has no mode; a mode sent on creating is ignored (c8 sends one on purpose).
  const link = async (mode?: "family" | "loui") => {
    const res = await t.request("/api/app/wall/link", { method: "POST", headers: hdr, body: JSON.stringify(mode ? { mode } : {}) });
    const body: any = await res.json();
    return { status: res.status, body, token: String(body.token ?? "") };
  };
  const revoke = () => t.request("/api/app/wall/link", { method: "DELETE", headers: hdr });
  // HC-37: /api/wall/dates is gone; the wall reads GET /api/wall/week?kid=&week= (any day of the week, kid id).
  const dates = (token?: string, init: RequestInit = {}, kid: "loui" | "edial" = "loui") =>
    t.request(`/api/wall/week?kid=${k[kid]}&week=2026-12-02`, { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers as any) } });
  return { t, store, k, cookie, hdr, week, print, link, revoke, dates };
}
type S = Awaited<ReturnType<typeof setup>>;

async function seedWeek(s: S) {
  const d = (title: string, start: string, kind: any, extra: any = {}) =>
    s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...extra });
  const t1 = (await d("Topografie Groningen", "2026-12-03", "test", { kidId: s.k.loui })).date;
  const t2 = (await d("Spelling hoofdstuk 3", "2026-12-04", "test", { kidId: s.k.loui })).date;
  const t3 = (await d("Breuken Edialtoets", "2026-12-03", "test", { kidId: s.k.edial })).date;
  await d("Studiedag", "2026-12-07", "study_day");
  for (const [dt, kid, n] of [[t1, s.k.loui, "Topo"], [t2, s.k.loui, "Spel"], [t3, s.k.edial, "Breuk"]] as const)
    for (let i = 1; i <= 2; i++) await s.store.createCard({ title: `Oefenen ${n} ${i}`, type: "oefenen", testDateId: dt.id, kidId: kid, due: "2026-12-02" });
  await s.store.createCard({ title: "Facturen betalen", owner: "Dan", due: "2026-12-03" });
}

async function seedWall(s: S) {
  const d = (title: string, start: string, kind: any, extra: any = {}) =>
    s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...extra });
  await d("Kerstvakantie", "2026-12-19", "holiday");
  await d("Studiedag", "2026-12-04", "study_day");
  await d("Voorstelling Louis klas", "2026-12-08", "event", { kidId: s.k.loui });
  await d("Schoolreisje Edialklas", "2026-12-10", "event", { kidId: s.k.edial });
  await s.store.createCard({ title: "Facturen betalen", owner: "Dan", due: "2026-12-03" });
  await s.store.createSummary({ text: "Geheime samenvatting nieuwsbrief xyz", kidId: s.k.loui });
}
const order = (text: string, titles: string[]) => titles.map((x) => text.indexOf(x));

describe("HC-14 Loui's week (API and print)", () => {
  it("c1: the week data has Loui's 2 tests with empty practise boxes (print), no Edial test, parent card or owner name", async () => {
    const s = await setup();
    await seedWeek(s);
    const res = await s.week();
    expect(res.status).toBe(200);
    const api = await res.text();
    const print = await (await s.print()).text();
    for (const text of [api, print]) {
      expect(text).toContain("Topografie Groningen");
      expect(text).toContain("Spelling hoofdstuk 3");
      expect(text).not.toContain("Breuken");
      expect(text).not.toContain("Oefenen Breuk");
      expect(text).not.toContain("Facturen betalen");
      expect(text).not.toMatch(/\bDan\b|\bPartner\b/);
    }
    const boxes = (print.match(BOXES) ?? []).length;
    expect(boxes).toBeGreaterThanOrEqual(4);
    expect(boxes).toBeLessThanOrEqual(6);
    expect(print).not.toMatch(/checked/i);
  });

  it("c2: a meenemen item on Thursday appears under Thursday; a school event shows with its time", async () => {
    const s = await setup();
    await s.store.createCard({ title: "Zwemspullen", type: "meenemen", due: "2026-12-03", kidId: s.k.loui });
    await s.store.createDate({ title: "Kerstontbijt", start: "2026-12-04T07:30:00Z", kind: "event", attend: true, visibility: "family", status: "confirmed" } as any);
    const html = await (await s.print()).text();
    const thu = html.indexOf("Donderdag");
    const bring = html.indexOf("Zwemspullen");
    const fri = html.indexOf("Vrijdag");
    expect(thu).toBeGreaterThanOrEqual(0);
    expect(bring).toBeGreaterThan(thu);
    expect(fri).toBeGreaterThan(bring);
    expect(html).toContain("Kerstontbijt");
    expect(html).toMatch(/08[:.]30/);
  });

  it("c3: the print page is A4 and an empty week shows all 7 day rows (HC-28 c12: no bare 'Geen ...' empty state) and no tests", async () => {
    const s = await setup();
    const html = await (await s.print()).text();
    for (const d of ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"]) expect(html).toContain(d);
    expect(html).not.toContain("Geen toetsen of afspraken deze week");
    expect(html).toMatch(/@page[^}]*A4/i);
  });

  it("c4: with no session, the week API and the print page refuse access and leak no data", async () => {
    const s = await setup();
    await seedWeek(s);
    expect((await s.week()).status).toBe(200);
    for (const path of ["/api/app/loui-week", "/print"]) {
      const anon = await s.t.request(path, { redirect: "manual" });
      expect(anon.status, path).not.toBe(200);
      expect(await anon.text()).not.toContain("Topografie Groningen");
    }
  });
});

describe("HC-15 wall mode", () => {
  // HC-37 ADR 0016 (supersedes "next 3-5 key dates"): the token returns the kid's week data and nothing else; it is header-only.
  it("c5: with a created link the token returns the next 3-5 key dates sorted by date and nothing else; the token is header-only", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    expect(l.status).toBeLessThan(300);
    expect(l.token.length).toBeGreaterThanOrEqual(24);
    expect(l.body.id).toBeTruthy();
    expect(l.body.url).toBe(`/wall#t=${l.token}`);
    const res = await s.dates(l.token);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Studiedag"); // 2026-12-04 falls in the shown week, family-wide
    expect(text).not.toContain("Kerstvakantie"); // 2026-12-19: outside the shown week, no "next dates" list any more
    expect(text).not.toContain("Facturen betalen");
    expect(text).not.toContain("Geheime samenvatting");
    expect(text).not.toContain(l.token);
    for (const url of [`/api/wall/week?t=${l.token}`, `/api/wall/week/${l.token}`]) {
      const viaUrl = await s.t.request(url);
      expect([401, 403, 404], url).toContain(viaUrl.status);
    }
  });

  // HC-37: the 401 checks now go through /api/wall/week (ADR 0016).
  it("c6: a revoked, wrong or missing token gets 401 and no data; the token is stored hashed only", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    expect((await s.dates(l.token)).status).toBe(200);
    const tables: any[] = ((await s.t.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) as any).results ?? [];
    for (const { name } of tables) {
      const rows: any[] = ((await s.t.db.prepare(`SELECT * FROM "${name}"`).all()) as any).results ?? [];
      expect(JSON.stringify(rows), `token stored in ${name}`).not.toContain(l.token);
    }
    expect((await s.revoke()).status).toBeLessThan(300);
    for (const token of [l.token, "not-a-valid-token-0123456789abcdef", undefined]) {
      const res = await s.dates(token);
      expect(res.status).toBe(401);
      const body = await res.text();
      expect(body).not.toContain("Studiedag");
    }
  });

  it("c7: any non-GET request with the token is rejected with 403 and changes nothing", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    const before = (await s.store.listDates()).length;
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await s.dates(l.token, { method, headers: { origin: "http://localhost", "content-type": "application/json" }, body: method === "DELETE" ? undefined : JSON.stringify({ title: "Hack", start: "2026-12-05" }) });
      expect(res.status, method).toBe(403);
    }
    const viaApp = await s.t.request("/api/app/wall/link", { method: "POST", headers: { authorization: `Bearer ${l.token}`, origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    expect([401, 403]).toContain(viaApp.status);
    expect((await s.store.listDates()).length).toBe(before);
  });

  // HC-37 c1/ADR 0016 (supersedes the modes): a link has no mode, a mode sent on creating is ignored, and the one link answers the
  // week for either kid (kid switch on the wall).
  it("c8: 'Alleen Loui' hides Edial items but keeps family-wide dates; 'Hele gezin' shows both", async () => {
    const s = await setup();
    await seedWall(s);
    for (const mode of [undefined, "loui", "family"] as const) {
      const l = await s.link(mode);
      expect(l.body.mode, `no mode returned (sent ${mode})`).toBeUndefined();
      const st = await (await s.t.request("/api/app/wall/link", { headers: { cookie: s.cookie } })).json() as any;
      expect(st.mode, "link state carries no mode").toBeUndefined();
      expect(st.active).toBe(true);
    }
    const l = await s.link("loui"); // the mode is ignored: Edial's week is served too
    const loui = await (await s.dates(l.token, {}, "loui")).text();
    expect(loui).toContain("Studiedag");
    expect(loui).not.toContain("Schoolreisje Edialklas");
    const edial = await (await s.dates(l.token, {}, "edial")).text();
    expect(edial).toContain("Studiedag");
    expect(edial).not.toContain("Voorstelling Louis klas");
  });

  // HC-37 (supersedes "the dates data"): a new confirmed date for the kid shows as a block in that week's data on the next request.
  it("c9: a Date added in the app shows on the next wall data request; the static page refreshes on a timer", async () => {
    const s = await setup();
    await seedWall(s);
    const l = await s.link();
    expect(await (await s.dates(l.token)).text()).not.toContain("Sinterklaasviering");
    await s.store.createDate({ title: "Sinterklaasviering", start: "2026-12-05", allDay: true, kind: "event", attend: true, visibility: "family", status: "confirmed" } as any); // attend: events are shown on the week only when attended (existing week rule)
    expect(await (await s.dates(l.token)).text()).toContain("Sinterklaasviering");
    const page = wallSource();
    expect(page).toMatch(/setInterval|setTimeout/);
    expect(page).toMatch(/location\.hash/);
  });

  it("c10: the wall page requests a screen wake lock and guards for browsers without support", () => {
    const page = wallSource();
    expect(page).toContain("wakeLock");
    expect(page).toMatch(/['"]wakeLock['"]\s+in\s+navigator|navigator\.wakeLock\s*(&&|\?)|if\s*\(\s*!?\s*navigator\.wakeLock/);
  });

  it("c11: neither the wall page source nor the API response contains an email address, card owner or summary text", async () => {
    const s = await setup();
    await seedWall(s);
    const page = readFileSync(WALL, "utf8");
    const api = await (await s.dates((await s.link()).token)).text();
    for (const text of [page, api]) {
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
      expect(text).not.toMatch(/\bDan\b|\bPartner\b/);
      expect(text).not.toContain("Facturen betalen");
      expect(text).not.toContain("Geheime samenvatting");
    }
  });
});
