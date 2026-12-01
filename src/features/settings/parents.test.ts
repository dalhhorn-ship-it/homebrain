// HC-46 (ADR 0019) parents in settings, and HC-47 "all kids" accept. Unit tests next to the settings route.
import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { loadParents } from "../../core/parents";
import { createTestApp } from "../../platform/testing";
import { standinAuth } from "../auth/provider";
import { runDigest } from "../digest/server";
import { runWeekmail } from "../my-week/server";
import { newStandinCalendar } from "../invites/domain/adapter";
import { runPublisher } from "../invites/server";
import { familyTarget } from "../invites/domain/targets";

const TOKEN = "m".repeat(40);
const A = "parent-a@example.test";
const B = "parent-b@example.test";
const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? "";
type T = ReturnType<typeof createTestApp>;
async function login(t: T): Promise<string> {
  standinAuth.signedInAs = A;
  const l = await t.request("/auth/login");
  const loc = new URL(l.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(l, "__Host-hc_oauth") } });
  return cookieOf(cb, "__Host-hc_session");
}
beforeEach(() => { standinAuth.signedInAs = null; });
const hdr = (c?: string) => ({ ...(c ? { cookie: c } : {}), origin: "http://localhost", "content-type": "application/json" });
const put = (t: T, c: string, body: unknown) => t.request("/api/app/settings/parents", { method: "PUT", headers: hdr(c), body: JSON.stringify(body) });
const get = async (t: T, c: string) => (await (await t.request("/api/app/settings/parents", { headers: hdr(c) })).json()) as any;
const claim = async (t: T) => ((await (await t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: "{}" })).json()) as { items: { op: string; payload: any }[] }).items;
const mk = (now = "2026-12-06T06:00:00Z") => createTestApp({ now, env: { DELIVERY_TOKEN: TOKEN } as never });

describe("parents settings API", () => {
  it("401 signed out; first read seeds from PARENTS once and later env edits do not matter", async () => {
    const t = mk();
    expect((await t.request("/api/app/settings/parents")).status).toBe(401);
    const c = await login(t);
    expect((await get(t, c)).parents).toEqual([{ owner: "Dan", email: A, active: true }, { owner: "Partner", email: B, active: true }]);
    const later = await loadParents(t.db, { PARENTS: JSON.stringify([{ email: "x@example.test", owner: "Dan" }]) });
    expect(later.map((p) => p.email)).toEqual([A, B]);
  });

  it("toggle and address change are audited; no-op and rejected requests write nothing", async () => {
    const t = mk();
    const c = await login(t);
    await get(t, c);
    expect((await put(t, c, { owner: "Partner", active: false })).status).toBe(200);
    expect((await put(t, c, { owner: "Partner", active: false })).status).toBe(200);
    const r = await (await put(t, c, { owner: "Partner", email: " New@Example.test " })).json() as any;
    expect(r.parents[1]).toEqual({ owner: "Partner", email: "new@example.test", active: false });
    expect(r.audit.map((a: any) => [a.parent, a.field, a.old, a.new, a.by])).toEqual([
      ["Partner", "email", B, "new@example.test", "Dan"], ["Partner", "active", true, false, "Dan"],
    ]);
    for (const body of [{ owner: "Partner", email: "" }, { owner: "Partner", email: "a b@x.y" }, { owner: "Partner", email: "nope" }, { owner: "Partner", email: A.toUpperCase() }, { owner: "Dan", active: false }, { owner: "Third", email: "t@example.test" }, { owner: "Anna", email: "t@example.test" }]) {
      const res = await put(t, c, body);
      expect(res.status).toBe(400);
      expect(((await res.json()) as { message: string }).message).toMatch(/e-mail|ongeldig|ouder|dubbel|gebruik/i);
    }
    expect((await get(t, c)).audit).toHaveLength(2);
  });
});

describe("parents in jobs", () => {
  it("digest and weekmail skip an inactive parent without error; none active sends nothing", async () => {
    const t = mk();
    const c = await login(t);
    await put(t, c, { owner: "Partner", active: false });
    expect(await runDigest({ env: t.env, db: t.db, clock: t.clock })).toBe(1);
    t.clock.set("2026-12-05T06:00:00Z");
    expect(await runWeekmail({ env: t.env, db: t.db, clock: t.clock })).toBeLessThanOrEqual(1);
    const n = mk();
    await get(n, await login(n));
    await n.db.prepare("UPDATE parents SET active = 0").run();
    expect(await runDigest({ env: n.env, db: n.db, clock: n.clock })).toBe(0);
    n.clock.set("2026-12-05T06:00:00Z");
    expect(await runWeekmail({ env: n.env, db: n.db, clock: n.clock })).toBe(0);
  });

  it("fail closed: missing table makes jobs throw and queue nothing", async () => {
    const t = mk();
    await t.db.prepare("DROP TABLE parents").run();
    await expect(runDigest({ env: t.env, db: t.db, clock: t.clock })).rejects.toThrow();
    t.clock.set("2026-12-05T06:00:00Z");
    await expect(runWeekmail({ env: t.env, db: t.db, clock: t.clock })).rejects.toThrow();
    expect((await t.db.prepare("SELECT COUNT(*) AS n FROM deliveries").first<{ n: number }>())!.n).toBe(0);
    expect(await claim(t)).toEqual([]);
  });

  it("invite attendees are the active parents; a switch-off before claim drops the attendee and cancels queued mail", async () => {
    const t = mk();
    const c = await login(t);
    const store = createStore(t.db, t.clock);
    await store.createDate({ title: "Schoolreis", start: "2026-12-10", allDay: true, kind: "event", visibility: "family", status: "confirmed" });
    await runPublisher({ env: t.env, db: t.db, clock: t.clock, targets: [familyTarget] }, store);
    await runDigest({ env: t.env, db: t.db, clock: t.clock });
    await put(t, c, { owner: "Partner", active: false });
    const items = await claim(t);
    const ev = items.filter((i) => i.op === "event.create");
    expect(ev.length).toBeGreaterThan(0);
    for (const e of ev) expect(e.payload.attendees).toEqual([A]);
    expect(items.filter((i) => i.op === "mail.send").map((i) => i.payload.to)).toEqual([A]);
    const st = (await t.db.prepare("SELECT state, code FROM deliveries WHERE op = 'mail.send' AND state = 'superseded'").all<{ code: string }>()).results;
    expect(st).toEqual([{ state: "superseded", code: "parent_inactive" }]);
    void newStandinCalendar;
  });
});

describe("HC-47 accept with kidId null (all kids)", () => {
  it("clears the kid, resolves the item and satisfies needs kid for holidays", async () => {
    const t = mk();
    const c = await login(t);
    const s = createStore(t.db, t.clock);
    const d = (await s.createDate({ title: "Kerstvakantie", start: "2026-12-21", allDay: true, kind: "holiday", kidId: "loui" })).date;
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "unknown_group" });
    const [item] = ((await (await t.request("/api/app/review", { headers: { cookie: c } })).json()) as { items: { id: string }[] }).items;
    const res = await t.request(`/api/app/review/${item!.id}/accept`, { method: "POST", headers: hdr(c), body: JSON.stringify({ edit: { kidId: null } }) });
    expect(res.status).toBe(200);
    expect(await s.getDate(d.id)).toMatchObject({ kid_id: null, status: "confirmed" });
    expect((await s.getReviewItem(item!.id))!.state).toBe("edited");
  });

  it("rejects all kids for a non-holiday date and for a card, any reason", async () => {
    const t = mk();
    const c = await login(t);
    const s = createStore(t.db, t.clock);
    const d = (await s.createDate({ title: "Ouderavond", start: "2026-12-02", allDay: true, kind: "event", kidId: "loui" })).date;
    const card = (await s.createCard({ title: "Kaart", systemKey: "k9" })).card;
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence" });
    await s.createReviewItem({ targetType: "card", targetId: card.id, reason: "low_confidence" });
    const items = ((await (await t.request("/api/app/review", { headers: { cookie: c } })).json()) as { items: { id: string }[] }).items;
    for (const i of items) {
      const res = await t.request(`/api/app/review/${i.id}/accept`, { method: "POST", headers: hdr(c), body: JSON.stringify({ edit: { kidId: null } }) });
      expect(res.status).toBe(400);
    }
    expect(await s.getDate(d.id)).toMatchObject({ kid_id: "loui" });
  });
});
