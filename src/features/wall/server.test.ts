import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { signIn } from "../../../tests/acceptance/hc-phase1-foundation/helpers";
import { selectLouiExtras, selectWallDates, weekOf } from "./domain/wall";

async function setup() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const [edial, loui] = (await store.kids()).sort((a, b) => a.name.localeCompare(b.name));
  const d = (title: string, start: string, extra: object = {}) =>
    store.createDate({ title, start, allDay: true, kind: "event", visibility: "family", status: "confirmed", ...extra });
  await d("Studiedag", "2026-12-04");
  await d("Voorstelling Loui", "2026-12-08", { kidId: loui!.id });
  await d("Schoolreisje Edial", "2026-12-10", { kidId: edial!.id });
  await d("Oud", "2026-11-01");
  await d("Werk", "2026-12-05", { visibility: "work" });
  await d("Voorstel", "2026-12-06", { status: "proposed" });
  const link = async (mode?: string) => {
    const res = await t.request("/api/app/wall/link", { method: "POST", headers: hdr, body: JSON.stringify(mode ? { mode } : {}) });
    return { res, body: (await res.json()) as any };
  };
  const dates = (token?: string, init: RequestInit = {}, ip?: string) =>
    t.request("/api/wall/dates", { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(ip ? { "cf-connecting-ip": ip } : {}) } });
  return { t, store, hdr, link, dates };
}

describe("wall link and dates", () => {
  it("creates a link, shows sorted family-visible upcoming dates only", async () => {
    const s = await setup();
    const { res, body } = await s.link();
    expect(res.status).toBe(201);
    expect(body.token.length).toBeGreaterThanOrEqual(24);
    expect(body.url).toBe(`/wall#t=${body.token}`);
    const out: any = await (await s.dates(body.token)).json();
    expect(out.mode).toBe("family");
    expect(out.dates.map((x: any) => x.title)).toEqual(["Studiedag", "Voorstelling Loui", "Schoolreisje Edial"]);
  });

  it("loui mode hides Edial items but keeps family-wide ones", async () => {
    const s = await setup();
    const { body } = await s.link("loui");
    const out: any = await (await s.dates(body.token)).json();
    expect(out.dates.map((x: any) => x.title)).toEqual(["Studiedag", "Voorstelling Loui"]);
    expect(out.dates.every((x: any) => x.kid === null)).toBe(true);
  });

  it("stores only a hash, and a new link revokes the old one", async () => {
    const s = await setup();
    const a = (await s.link()).body;
    const rows = await s.t.db.prepare("SELECT token_hash FROM wall_tokens").all<{ token_hash: string }>();
    expect(JSON.stringify(rows.results)).not.toContain(a.token);
    const b = (await s.link()).body;
    expect((await s.dates(a.token)).status).toBe(401);
    expect((await s.dates(b.token)).status).toBe(200);
  });

  it("revoke, wrong, missing and malformed tokens get 401 and no data", async () => {
    const s = await setup();
    const { body } = await s.link();
    const del = await s.t.request("/api/app/wall/link", { method: "DELETE", headers: s.hdr });
    expect(del.status).toBe(200);
    for (const tok of [body.token, "x".repeat(32), "short", undefined]) {
      const r = await s.dates(tok);
      expect(r.status).toBe(401);
      expect(await r.text()).not.toContain("Studiedag");
    }
  });

  it("is read-only and the token does not open the app zone", async () => {
    const s = await setup();
    const { body } = await s.link();
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect((await s.dates(body.token, { method })).status).toBe(403);
    }
    const app = await s.t.request("/api/app/wall/link", { method: "POST", headers: { authorization: `Bearer ${body.token}`, origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    expect(app.status).toBe(401);
    const anon = await s.t.request("/api/app/wall/link", { method: "POST", headers: { origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    expect(anon.status).toBe(401);
  });

  it("rejects an unknown mode and rate limits repeated bad tokens", async () => {
    const s = await setup();
    expect((await s.link("everyone")).res.status).toBe(400);
    const { body } = await s.link();
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await s.dates("x".repeat(32), {}, "1.2.3.4")).status;
    expect(last).toBe(429);
    expect((await s.dates(body.token, {}, "1.2.3.4")).status).toBe(429);
    expect((await s.dates(body.token, {}, "5.6.7.8")).status).toBe(200);
    s.t.clock.set("2026-12-02T10:05:00+01:00");
    expect((await s.dates(body.token, {}, "1.2.3.4")).status).toBe(200);
  });

  it("without CF-Connecting-IP, failures never lock out a valid token at the per-IP cap", async () => {
    const s = await setup();
    const { body } = await s.link();
    for (let i = 0; i < 30; i++) await s.dates("x".repeat(32));
    expect((await s.dates(body.token)).status).toBe(200);
  });

  it("does not leak the token in log output", async () => {
    const lines: string[] = [];
    const orig = console.log;
    console.log = (l: unknown) => { lines.push(String(l)); };
    try {
      const s = await setup();
      const { body } = await s.link();
      await s.dates(body.token);
      await s.dates("y".repeat(32));
      expect(lines.join("\n")).not.toContain(body.token);
    } finally { console.log = orig; }
  });
});

describe("selectWallDates", () => {
  it("caps at five", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ id: String(i), title: `T${i}`, start: `2026-12-0${i + 1}`, end: null, all_day: true, kind: "event", kid_id: null, visibility: "family", status: "confirmed" })) as any;
    expect(selectWallDates(rows, [], "family", "2026-12-01")).toHaveLength(5);
  });
});

describe("Alleen Loui wall extras (HC-32 slice 5)", () => {
  const dateRow = (o: object) => ({ id: "d", title: "t", start: "2026-12-09", end: null, all_day: true, kind: "test", kid_id: "L", visibility: "family", status: "confirmed", ...o }) as any;
  const cardRow = (o: object) => ({ id: "c", title: "c", due: "2026-12-03", type: "oefenen", kid_id: "L", status: "open", test_date_id: "d", ...o }) as any;
  const kids = [{ id: "L", name: "Loui" }, { id: "E", name: "Edial" }] as any;
  it("finds Monday to Sunday of the week", () => {
    expect(weekOf("2026-12-02")).toEqual({ monday: "2026-11-30", sunday: "2026-12-06" });
    expect(weekOf("2026-12-06")).toEqual({ monday: "2026-11-30", sunday: "2026-12-06" });
    expect(weekOf("2026-11-30").monday).toBe("2026-11-30");
  });
  it("takes only his own upcoming confirmed tests (not work) and this week's open practise moments", () => {
    const out = selectLouiExtras(
      [dateRow({ title: "Mijn toets" }), dateRow({ title: "Edial", kid_id: "E" }), dateRow({ title: "Voorbij", start: "2026-11-20" }), dateRow({ title: "Voorstel", status: "proposed" }), dateRow({ title: "Werk", visibility: "work" }), dateRow({ title: "Zonder kind", kid_id: null }), dateRow({ title: "Cockpit", visibility: "cockpit", start: "2026-12-10" }), dateRow({ title: "Afspraak", kind: "event", visibility: "cockpit" })],
      [cardRow({ title: "Deze week" }), cardRow({ title: "Volgende week", due: "2026-12-07" }), cardRow({ title: "Klaar", status: "done" }), cardRow({ title: "Edial", kid_id: "E" }), cardRow({ title: "Taak", type: "taak" }), cardRow({ title: "Zonder datum", due: null })],
      kids, "2026-12-02");
    expect(out.tests.map((x) => x.title)).toEqual(["Mijn toets", "Cockpit"]);
    expect(out.practise).toEqual([{ title: "Deze week", due: "2026-12-03" }]);
  });
  it("shows a practise card only when its linked test is Loui's and confirmed, any visibility but work (HC-33 A1)", () => {
    const ok = dateRow({ id: "ok", title: "Mijn toets" });
    const out = selectLouiExtras(
      [ok, dateRow({ id: "cp", visibility: "cockpit" }), dateRow({ id: "werk", visibility: "work" }), dateRow({ id: "voorstel", status: "proposed" }), dateRow({ id: "edial", kid_id: "E" })],
      [cardRow({ id: "1", title: "Goed", test_date_id: "ok" }), cardRow({ id: "7", title: "Cockpit", test_date_id: "cp" }), cardRow({ id: "2", title: "Werk", test_date_id: "werk" }), cardRow({ id: "3", title: "Voorstel", test_date_id: "voorstel" }),
        cardRow({ id: "4", title: "Edial toets", test_date_id: "edial" }), cardRow({ id: "5", title: "Onbekend", test_date_id: "weg" }), cardRow({ id: "6", title: "Zonder toets", test_date_id: null })],
      kids, "2026-12-02");
    expect(out.practise.map((p) => p.title)).toEqual(["Cockpit", "Goed"]);
  });
  it("does not repeat a test that is already in the next dates, and gives nothing without a Loui", () => {
    const row = dateRow({ title: "Mijn toets" });
    expect(selectLouiExtras([row], [], kids, "2026-12-02", [{ title: "Mijn toets", start: row.start } as any]).tests).toEqual([]);
    expect(selectLouiExtras([row], [], [{ id: "E", name: "Edial" }] as any, "2026-12-02")).toEqual({ tests: [], practise: [] });
  });
  it("the loui link sends the extras, the family link does not, and neither leaks other data", async () => {
    const s = await setup();
    const kids2 = await s.store.kids();
    const loui = kids2.find((k) => k.name === "Loui")!, edial = kids2.find((k) => k.name === "Edial")!;
    const test = (await s.store.createDate({ title: "Aardrijkskunde", start: "2026-12-15", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: loui.id })).date;
    await s.store.createCard({ title: "Oefenen kaart", type: "oefenen", testDateId: test.id, kidId: loui.id, due: "2026-12-04", notes: "geheim" });
    await s.store.createCard({ title: "Oefenen Edial", type: "oefenen", kidId: edial.id, due: "2026-12-04" });
    const lt = await (await s.dates((await s.link("loui")).body.token)).text();
    expect(lt).toContain("Aardrijkskunde"); expect(lt).toContain("Oefenen kaart");
    expect(lt).not.toMatch(/Edial|geheim/);
    const ft = await (await s.dates((await s.link("family")).body.token)).text();
    expect(ft).not.toContain("Oefenen kaart");
    expect(JSON.parse(ft)).not.toHaveProperty("tests");
  });
  it("a family link never gets Loui's cockpit test or practise cards, and a query parameter cannot switch scope (A1)", async () => {
    const s = await setup();
    const loui = (await s.store.kids()).find((k) => k.name === "Loui")!;
    const test = (await s.store.createDate({ title: "Cockpit toets", start: "2026-12-15", allDay: true, kind: "test", visibility: "cockpit", status: "confirmed", kidId: loui.id })).date;
    await s.store.createCard({ title: "Oefenen cockpit", type: "oefenen", testDateId: test.id, kidId: loui.id, due: "2026-12-04" });
    const { body } = await s.link("family");
    const r = await s.t.request("/api/wall/dates?mode=loui&scope=loui", { headers: { authorization: `Bearer ${body.token}` } });
    const text = await r.text();
    expect(text).not.toMatch(/Cockpit toets|Oefenen cockpit/);
    expect(JSON.parse(text)).toEqual({ mode: "family", dates: expect.any(Array) });
    const lt = JSON.parse(await (await s.dates((await s.link("loui")).body.token)).text());
    expect(lt.tests).toEqual([{ title: "Cockpit toets", start: "2026-12-15", allDay: true }]);
    expect(lt.practise).toEqual([{ title: "Oefenen cockpit", due: "2026-12-04" }]);
    await s.t.request("/api/app/wall/link", { method: "DELETE", headers: s.hdr });
    const gone = await s.dates(body.token);
    expect(gone.status).toBe(401);
  });
  it("a revoked Loui link returns no test or practise data (A1)", async () => {
    const s = await setup();
    const loui = (await s.store.kids()).find((k) => k.name === "Loui")!;
    const test = (await s.store.createDate({ title: "Cockpit toets", start: "2026-12-15", allDay: true, kind: "test", visibility: "cockpit", status: "confirmed", kidId: loui.id })).date;
    await s.store.createCard({ title: "Oefenen cockpit", type: "oefenen", testDateId: test.id, kidId: loui.id, due: "2026-12-04" });
    const { body } = await s.link("loui");
    expect((await s.dates(body.token)).status).toBe(200);
    await s.t.request("/api/app/wall/link", { method: "DELETE", headers: s.hdr });
    const r = await s.dates(body.token);
    expect(r.status).toBe(401);
    expect(await r.text()).not.toMatch(/Cockpit toets|Oefenen cockpit/);
  });
  it("a revoked link gets 401 and no body data; creating needs a signed-in parent", async () => {
    const s = await setup();
    const { body } = await s.link("loui");
    await s.t.request("/api/app/wall/link", { method: "DELETE", headers: s.hdr });
    const r = await s.dates(body.token);
    expect(r.status).toBe(401);
    expect(await r.text()).not.toMatch(/Studiedag|dates/);
    for (const method of ["POST", "DELETE", "GET"]) {
      const anon = await s.t.request("/api/app/wall/link", { method, headers: { origin: "http://localhost", "content-type": "application/json" }, body: method === "GET" ? undefined : "{}" });
      expect(anon.status).toBe(401);
    }
  });
});
