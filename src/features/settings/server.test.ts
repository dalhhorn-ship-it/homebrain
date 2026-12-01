import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { standinAuth } from "../auth/provider";
import { newStandinCalendar } from "../invites/domain/adapter";
import { fakeDelivery } from "../invites/domain/fake-delivery";
import { runPublisher } from "../invites/server";
import { familyTarget } from "../invites/domain/targets";

const OAUTH = "__Host-hc_oauth";
const SESSION = "__Host-hc_session";
const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? "";
type T = ReturnType<typeof createTestApp>;
async function login(t: T, email: string): Promise<string> {
  standinAuth.signedInAs = email;
  const l = await t.request("/auth/login");
  const loc = new URL(l.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(l, OAUTH) } });
  return cookieOf(cb, SESSION);
}
beforeEach(() => { standinAuth.signedInAs = null; });
const hdr = (cookie?: string) => ({ ...(cookie ? { cookie } : {}), origin: "http://localhost", "content-type": "application/json" });
const put = (t: T, cookie: string | undefined, body: unknown) => t.request("/api/app/settings/channels", { method: "PUT", headers: hdr(cookie), body: JSON.stringify(body) });
const get = async (t: T, cookie: string) => (await (await t.request("/api/app/settings/channels", { headers: hdr(cookie) })).json()) as any;
const cell = (m: any, row: string, ch: string) => m.rows.find((r: any) => r.id === row).cells[ch];

describe("settings channels API (HC-38)", () => {
  it("401 signed out; GET returns the default matrix with 11 rows and an empty log", async () => {
    const t = createTestApp();
    expect((await t.request("/api/app/settings/channels")).status).toBe(401);
    const m = await get(t, await login(t, "parent-a@example.test"));
    expect(m.rows).toHaveLength(11);
    expect(m.channels.map((c: any) => c.id)).toEqual(["agenda", "wandscherm", "weekmail", "kanban"]);
    expect(cell(m, "oefenen", "kanban")).toEqual({ applicable: true, value: true, default: true });
    expect(cell(m, "test", "kanban")).toMatchObject({ applicable: false });
    expect(cell(m, "test", "agenda")).toEqual({ applicable: true, value: false, default: false });
    expect(cell(m, "birthday", "wandscherm").value).toBe(false);
    expect(cell(m, "taak", "agenda")).toMatchObject({ applicable: false });
    expect(m.audit).toEqual([]);
  });
  it("HC-51: kanban accepts card rows only; restore clears the kanban rows", async () => {
    const t = createTestApp();
    const a = await login(t, "parent-a@example.test");
    expect((await put(t, a, { row: "test", channel: "kanban", enabled: false })).status).toBe(400);
    expect((await put(t, a, { row: "schedule", channel: "kanban", enabled: false })).status).toBe(400);
    expect((await put(t, a, { row: "oefenen", channel: "kanban", enabled: false })).status).toBe(200);
    expect(cell(await get(t, a), "oefenen", "kanban").value).toBe(false);
    await t.request("/api/app/settings/channels/restore", { method: "POST", headers: hdr(a) });
    expect(cell(await get(t, a), "oefenen", "kanban").value).toBe(true);
  });
  it("PUT: either parent edits, switch and audit entry are written together", async () => {
    const t = createTestApp();
    const b = await login(t, "parent-b@example.test");
    const res = await put(t, b, { row: "test", channel: "agenda", enabled: true });
    expect(res.status).toBe(200);
    const m = (await res.json()) as any;
    expect(cell(m, "test", "agenda").value).toBe(true);
    expect(m.audit).toEqual([{ at: "2026-09-21T10:00:00.000Z", by: "Partner", action: "set", row: "test", channel: "agenda", old: false, new: true }]);
  });
  it("PUT validation: 400 and nothing stored", async () => {
    const t = createTestApp();
    const a = await login(t, "parent-a@example.test");
    for (const body of [{ row: "nope", channel: "agenda", enabled: true }, { row: "test", channel: "nope", enabled: true }, { row: "taak", channel: "agenda", enabled: true }, { row: "test", channel: "agenda", enabled: "yes" }, null])
      expect((await put(t, a, body)).status).toBe(400);
    expect((await put(t, undefined, { row: "test", channel: "agenda", enabled: true })).status).toBe(401);
    expect((await get(t, a)).audit).toEqual([]);
  });
  it("restore resets to defaults with one log entry; the log keeps the last 20 newest first", async () => {
    const t = createTestApp();
    const a = await login(t, "parent-a@example.test");
    await put(t, a, { row: "test", channel: "wandscherm", enabled: false });
    const r = await t.request("/api/app/settings/channels/restore", { method: "POST", headers: hdr(a) });
    const m = (await r.json()) as any;
    expect(cell(m, "test", "wandscherm").value).toBe(true);
    expect(m.audit[0]).toMatchObject({ action: "restore", by: "Dan", row: null });
    for (let i = 0; i < 25; i++) await put(t, a, { row: "other", channel: "weekmail", enabled: i % 2 === 0 });
    expect((await get(t, a)).audit).toHaveLength(20);
  });
  it("PUT with the current value writes nothing (no log entry); a write prunes log rows older than a year", async () => {
    const t = createTestApp();
    const a = await login(t, "parent-a@example.test");
    expect((await (await put(t, a, { row: "test", channel: "weekmail", enabled: true })).json() as any).audit).toEqual([]);
    await t.db.prepare("INSERT INTO settings_audit (id, at, by, action, row, channel, old, new) VALUES ('old', '2025-01-01T00:00:00.000Z', 'Dan', 'set', 'test', 'agenda', 0, 1)").run();
    expect((await get(t, a)).audit).toHaveLength(1);
    const m = (await (await put(t, a, { row: "test", channel: "weekmail", enabled: false })).json()) as any;
    expect(m.audit).toHaveLength(1);
    expect(m.audit[0]).toMatchObject({ old: true, new: false });
  });
  it("without migration 0026: GET works, writing a change answers 503 and stores nothing", async () => {
    const t = createTestApp();
    const a = await login(t, "parent-a@example.test");
    await t.db.prepare("DROP TABLE settings_audit").run();
    expect((await get(t, a)).audit).toEqual([]);
    expect((await put(t, a, { row: "test", channel: "agenda", enabled: true })).status).toBe(503);
    expect(cell(await get(t, a), "test", "agenda").value).toBe(false);
  });
});

describe("planner reads the Agenda column (HC-38)", () => {
  async function plan(flip?: (t: T) => Promise<void>) {
    const t = createTestApp({ now: "2026-11-29T10:00:00+01:00" });
    const store = createStore(t.db, t.clock);
    const cal = newStandinCalendar();
    for (const k of ["study_day", "holiday", "birthday", "event", "deadline", "test", "other"] as const)
      await store.createDate({ title: `K-${k}`, start: "2026-12-10", allDay: true, kind: k, visibility: "family", status: "confirmed", kidId: "loui" } as never);
    await flip?.(t);
    await runPublisher({ env: t.env, db: t.db, clock: t.clock, targets: [familyTarget] }, store);
    await fakeDelivery(t, cal);
    return { t, titles: cal.events.map((e) => e.title).sort() };
  }
  it("defaults plan the four default kinds (regression)", async () => {
    expect((await plan()).titles).toEqual(["Loui: K-birthday", "Loui: K-event", "Loui: K-holiday", "Loui: K-study_day"]);
  });
  it("Agenda on for Toetsen plans the test", async () => {
    const { titles } = await plan(async (t) => { await t.db.prepare("UPDATE calendar_settings SET enabled = 1 WHERE calendar='family' AND kind='test'").run(); });
    expect(titles).toContain("Loui: K-test");
  });
  it("Wandscherm and Weekmail rows never affect the planner", async () => {
    const { titles } = await plan(async (t) => { await t.db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_at) VALUES ('wall','event',0,'x'), ('weekmail','event',0,'x')").run(); });
    expect(titles).toContain("Loui: K-event");
  });
});
