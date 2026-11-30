// Wall tick (HC-37 slice 2, ADR 0016): the one write a wall token may do.
import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { signIn } from "../../../tests/acceptance/hc-phase1-foundation/helpers";

// "now" is Wednesday 2026-12-02 (Monday 2026-11-30 .. Sunday 2026-12-06).
async function ticking() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const kids = await store.kids();
  const loui = kids.find((k) => k.name === "Loui")!, edial = kids.find((k) => k.name === "Edial")!;
  const mk = (title: string, extra: object = {}) => store.createCard({ title, type: "taak", kidId: loui.id, due: "2026-12-03", ...extra }).then((r) => r.card);
  const card = await mk("Rekenen", { type: "oefenen", notes: "geheim" });
  const link = await t.request("/api/app/wall/link", { method: "POST", headers: hdr, body: "{}" });
  const token = ((await link.json()) as { token: string }).token;
  const tick = (id: string, payload: unknown = { done: true }, headers: Record<string, string> = {}, tok: string | undefined = token) =>
    t.request(`/api/wall/cards/${id}/done`, { method: "POST", headers: { ...(tok ? { authorization: `Bearer ${tok}` } : {}), "content-type": "application/json", ...headers }, body: typeof payload === "string" ? payload : JSON.stringify(payload) });
  const week = (q = "") => t.request(`/api/wall/week${q}`, { headers: { authorization: `Bearer ${token}` } });
  const audit = async () => (await t.db.prepare("SELECT * FROM wall_ticks ORDER BY at, rowid").all<any>()).results;
  return { t, store, hdr, loui, edial, mk, card, token, tick, week, audit };
}

describe("wall tick", () => {
  it("ticks and unticks an eligible card, visible in the app, and logs each change", async () => {
    const s = await ticking();
    const r = await s.tick(s.card.id);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: s.card.id, done: true, changed: true });
    const row = (await s.store.getCard(s.card.id))!;
    expect([row.status, row.column, row.title, row.notes, row.due]).toEqual(["done", "done", "Rekenen", "geheim", "2026-12-03"]);
    const wk: any = await (await s.week(`?kid=${s.loui.id}`)).json();
    expect(wk.tasks[0]).toMatchObject({ id: s.card.id, done: true });
    expect(wk.progress).toEqual({ done: 1, total: 1 });
    const un = await s.tick(s.card.id, { done: false });
    expect(await un.json()).toEqual({ id: s.card.id, done: false, changed: true });
    const back = (await s.store.getCard(s.card.id))!;
    expect([back.status, back.column]).toEqual(["open", "todo"]);
    const log = await s.audit();
    expect(log.map((x: any) => [x.card_id, x.done])).toEqual([[s.card.id, 1], [s.card.id, 0]]);
    expect(JSON.stringify(log)).not.toContain(s.token);
    expect(log[0].link_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("is idempotent: the same state answers 200 changed:false with no write and no audit row", async () => {
    const s = await ticking();
    await s.tick(s.card.id);
    const again = await s.tick(s.card.id);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ id: s.card.id, done: true, changed: false });
    expect(await s.audit()).toHaveLength(1);
    const noop = await s.tick((await s.mk("Open")).id, { done: false });
    expect(await noop.json()).toMatchObject({ changed: false });
    expect(await s.audit()).toHaveLength(1);
  });

  it("prunes audit rows older than 180 days on a write", async () => {
    const s = await ticking();
    await s.t.db.prepare("INSERT INTO wall_ticks (id, link_id, card_id, done, at) VALUES ('old', 'l', 'c', 1, ?)").bind("2026-05-01T00:00:00.000Z").run();
    await s.t.db.prepare("INSERT INTO wall_ticks (id, link_id, card_id, done, at) VALUES ('new', 'l', 'c', 1, ?)").bind("2026-07-01T00:00:00.000Z").run();
    await s.tick(s.card.id);
    const ids = (await s.audit()).map((x: any) => x.id);
    expect(ids).toContain("new");
    expect(ids).not.toContain("old");
  });

  it("rejects ineligible and unknown cards with one 404 and changes nothing", async () => {
    const s = await ticking();
    const kidless = (await s.store.createCard({ title: "Zonder kind", type: "taak", due: "2026-12-03" })).card.id;
    const noDue = (await s.store.createCard({ title: "Zonder datum", type: "taak", kidId: s.loui.id })).card.id;
    const far = (await s.store.createCard({ title: "Te ver", type: "taak", kidId: s.loui.id, due: "2027-03-01" })).card.id;
    for (const id of [kidless, noDue, far, "does-not-exist"]) {
      const r = await s.tick(id);
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: "not_found" });
    }
    expect((await s.store.getCard(kidless))!.status).toBe("open");
    expect(await s.audit()).toHaveLength(0);
  });

  it("rejects bad bodies, content types and extra fields", async () => {
    const s = await ticking();
    for (const payload of [{}, { done: "yes" }, { done: true, title: "x" }, { done: true, kid_id: "x" }, [true], "not json", "null"]) {
      expect((await s.tick(s.card.id, payload)).status).toBe(400);
    }
    expect((await s.tick(s.card.id, { done: true }, { "content-type": "text/plain" })).status).toBe(415);
    expect((await s.tick(s.card.id, JSON.stringify({ done: true, pad: "x".repeat(100) }))).status).toBe(413);
    expect((await s.store.getCard(s.card.id))!.status).toBe("open");
    expect(await s.audit()).toHaveLength(0);
  });

  it("rejects by Content-Length before reading the body", async () => {
    const s = await ticking();
    const r = await s.t.request(`/api/wall/cards/${s.card.id}/done`, { method: "POST", headers: { authorization: `Bearer ${s.token}`, "content-type": "application/json", "content-length": "65" }, body: JSON.stringify({ done: true }) });
    expect(r.status).toBe(413);
    expect(await s.audit()).toHaveLength(0);
  });

  it("allows no other method or route for the wall token", async () => {
    const s = await ticking();
    const h = { authorization: `Bearer ${s.token}`, "content-type": "application/json" };
    const calls: [string, string][] = [
      ["PUT", `/api/wall/cards/${s.card.id}/done`], ["PATCH", `/api/wall/cards/${s.card.id}/done`], ["DELETE", `/api/wall/cards/${s.card.id}/done`],
      ["POST", `/api/wall/cards/${s.card.id}`], ["POST", "/api/wall/cards"], ["POST", `/api/wall/cards/${s.card.id}/title`], ["POST", `/api/wall/cards/${s.card.id}/done/x`],
      ["POST", "/api/wall/week"], ["POST", "/api/wall/dates"], ["POST", "/api/wall/link"], ["DELETE", "/api/wall/week"],
      ["POST", `/api/app/views/cards/${s.card.id}/tick`], ["POST", "/api/app/views/cards"],
    ];
    for (const [method, path] of calls) {
      const r = await s.t.request(path, { method, headers: h, body: JSON.stringify({ done: true, title: "x" }) });
      expect(r.status, `${method} ${path}`).toBeGreaterThanOrEqual(400);
      expect(r.status, `${method} ${path}`).toBeLessThan(500);
    }
    const row = (await s.store.getCard(s.card.id))!;
    expect([row.status, row.title]).toEqual(["open", "Rekenen"]);
    expect(await s.audit()).toHaveLength(0);
  });

  it("a revoked, missing or malformed token gets 401 and writes nothing", async () => {
    const s = await ticking();
    for (const tok of ["x".repeat(32), "short", ""]) expect((await s.tick(s.card.id, { done: true }, {}, tok)).status).toBe(401);
    await s.t.request("/api/app/wall/link", { method: "DELETE", headers: s.hdr });
    expect((await s.tick(s.card.id)).status).toBe(401);
    expect((await s.store.getCard(s.card.id))!.status).toBe("open");
  });

  it("refuses a foreign Origin, accepts none or the same one", async () => {
    const s = await ticking();
    expect((await s.tick(s.card.id, { done: true }, { origin: "https://evil.test" })).status).toBe(403);
    expect((await s.store.getCard(s.card.id))!.status).toBe("open");
    expect((await s.tick(s.card.id, { done: true }, { origin: "http://localhost" })).status).toBe(200);
  });

  it("limits writes to 30 a minute and recovers", async () => {
    const s = await ticking();
    const cards = [];
    for (let i = 0; i < 31; i++) cards.push(await s.mk(`T${i}`));
    const codes: number[] = [];
    for (const c of cards) codes.push((await s.tick(c.id)).status);
    expect(codes.slice(0, 30).every((x) => x === 200)).toBe(true);
    expect(codes[30]).toBe(429);
    s.t.clock.set("2026-12-02T10:02:00+01:00");
    expect((await s.tick(cards[30]!.id)).status).toBe(200);
  });

  it("unknown ids count as guard failures and lock out the caller", async () => {
    const s = await ticking();
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await s.tick(`nope${i}`, { done: true }, { "cf-connecting-ip": "9.9.9.9" })).status;
    expect(last).toBe(429);
  });

  it("shows parents the last 20 ticks with card title and kid name, app zone only", async () => {
    const s = await ticking();
    await s.tick(s.card.id);
    const out: any = await (await s.t.request("/api/app/wall/ticks", { headers: s.hdr })).json();
    expect(out.ticks).toHaveLength(1);
    expect(out.ticks[0]).toMatchObject({ title: "Rekenen", kid: "Loui", done: true });
    expect(JSON.stringify(out)).not.toContain(s.token);
    expect((await s.t.request("/api/app/wall/ticks", { headers: { authorization: `Bearer ${s.token}` } })).status).toBe(401);
    expect((await s.t.request("/api/wall/ticks", { headers: { authorization: `Bearer ${s.token}` } })).status).toBe(404);
    for (let i = 0; i < 22; i++) {
      const c = await s.mk(`L${i}`);
      s.t.clock.set(new Date(Date.parse("2026-12-02T09:00:00Z") + (i + 1) * 1000).toISOString());
      await s.tick(c.id);
    }
    expect(((await (await s.t.request("/api/app/wall/ticks", { headers: s.hdr })).json()) as any).ticks).toHaveLength(20);
  });
});
