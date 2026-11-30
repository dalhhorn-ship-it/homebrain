import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { signIn } from "../../../tests/acceptance/hc-phase1-foundation/helpers";

// "now" is Wednesday 2026-12-02 (week 49: Monday 2026-11-30 .. Sunday 2026-12-06).
async function setup() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const [edial, loui] = (await store.kids()).sort((a, b) => a.name.localeCompare(b.name));
  const d = (title: string, start: string, extra: object = {}) =>
    store.createDate({ title, start, allDay: true, kind: "event", visibility: "family", status: "confirmed", ...extra });
  const link = async (body: object = {}) => {
    const res = await t.request("/api/app/wall/link", { method: "POST", headers: hdr, body: JSON.stringify(body) });
    return { res, body: (await res.json()) as any };
  };
  const week = (token?: string, query = "", init: RequestInit = {}, ip?: string) =>
    t.request(`/api/wall/week${query}`, { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(ip ? { "cf-connecting-ip": ip } : {}) } });
  return { t, store, hdr, link, week, d, loui: loui!, edial: edial! };
}

describe("wall link and week", () => {
  it("creates a link and serves a kid's week with only titles, times and tags", async () => {
    const s = await setup();
    await s.d("Voorstelling Loui", "2026-12-03", { kidId: s.loui.id, attend: true });
    await s.d("Schoolreisje Edial", "2026-12-04", { kidId: s.edial.id });
    await s.d("Werk", "2026-12-05", { visibility: "work" });
    const { res, body } = await s.link();
    expect(res.status).toBe(201);
    expect(body.token.length).toBeGreaterThanOrEqual(24);
    expect(body.url).toBe(`/wall#t=${body.token}`);
    const out: any = await (await s.week(body.token, `?kid=${s.loui.id}`)).json();
    expect(out.kid).toEqual({ id: s.loui.id, name: "Loui" });
    expect(out.kids.map((k: any) => k.name)).toEqual(["Edial", "Loui"]);
    expect(out.week.monday).toBe("2026-11-30");
    expect(out.today).toBe("2026-12-02");
    expect(out.days).toHaveLength(7);
    const titles = out.days.flatMap((x: any) => x.blocks.map((b: any) => b.title));
    expect(titles).toContain("Voorstelling Loui");
    expect(titles).not.toContain("Schoolreisje Edial");
    expect(titles).not.toContain("Werk");
    // the seeded school hours show as blocks on the wall
    expect(out.days[0].blocks.some((b: any) => b.tag === "School")).toBe(true);
  });

  it("an unknown or missing kid is the first kid by name; week is Monday-normalised and bounded", async () => {
    const s = await setup();
    const { body } = await s.link();
    expect(((await (await s.week(body.token)).json()) as any).kid.name).toBe("Edial");
    expect(((await (await s.week(body.token, "?kid=nope")).json()) as any).kid.name).toBe("Edial");
    const w: any = await (await s.week(body.token, "?week=2026-12-09")).json();
    expect(w.week.monday).toBe("2026-12-07");
    expect(w.prev).toBe("2026-11-30");
    expect((await s.week(body.token, "?week=2026-12-9")).status).toBe(400);
    expect((await s.week(body.token, "?week=2026-02-30")).status).toBe(400);
    const lo: any = await (await s.week(body.token, "?week=2026-11-30")).json();
    const first: any = await (await s.week(body.token, "?week=2026-11-02")).json();
    expect(lo.prev).toBe("2026-11-23");
    expect(first.week.monday).toBe("2026-11-02");
    expect(first.prev).toBeNull();
    const last: any = await (await s.week(body.token, "?week=2027-01-25")).json();
    expect(last.week.monday).toBe("2027-01-25");
    expect(last.next).toBeNull();
    const r = await s.week(body.token, "?week=2026-10-26");
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "week_out_of_range" });
    expect((await s.week(body.token, "?week=2027-02-01")).status).toBe(400);
  });

  it("the old dates route is gone", async () => {
    const s = await setup();
    const { body } = await s.link();
    expect((await s.t.request("/api/wall/dates", { headers: { authorization: `Bearer ${body.token}` } })).status).toBe(404);
  });

  it("tasks carry card ids and titles, never notes or owners", async () => {
    const s = await setup();
    await s.store.createCard({ title: "Rekenen", type: "oefenen", kidId: s.loui.id, due: "2026-12-03", notes: "geheim", owner: "Dan" });
    await s.store.createCard({ title: "Zonder kind", type: "taak", due: "2026-12-03" });
    await s.store.createCard({ title: "Van Edial", type: "taak", kidId: s.edial.id, due: "2026-12-03" });
    const { body } = await s.link();
    const text = await (await s.week(body.token, `?kid=${s.loui.id}`)).text();
    const out = JSON.parse(text);
    expect(out.tasks.map((x: any) => x.title)).toEqual(["Rekenen"]);
    expect(Object.keys(out.tasks[0]).sort()).toEqual(["done", "due", "id", "late", "title"]);
    expect(text).not.toMatch(/geheim|Zonder kind|Van Edial|Dan/);
  });

  it("stores only a hash, and a new link revokes the old one; an old client's mode is ignored", async () => {
    const s = await setup();
    const a = (await s.link({ mode: "loui" })).body;
    expect(a.mode).toBeUndefined();
    const rows = await s.t.db.prepare("SELECT token_hash, mode FROM wall_tokens").all<{ token_hash: string; mode: string }>();
    expect(JSON.stringify(rows.results)).not.toContain(a.token);
    expect(rows.results[0]!.mode).toBe("family");
    const b = (await s.link()).body;
    expect((await s.week(a.token)).status).toBe(401);
    expect((await s.week(b.token)).status).toBe(200);
  });

  it("revoke, wrong, missing and malformed tokens get 401 and no data", async () => {
    const s = await setup();
    await s.d("Studiedag", "2026-12-04");
    const { body } = await s.link();
    const del = await s.t.request("/api/app/wall/link", { method: "DELETE", headers: s.hdr });
    expect(del.status).toBe(200);
    for (const tok of [body.token, "x".repeat(32), "short", undefined]) {
      const r = await s.week(tok);
      expect(r.status).toBe(401);
      expect(await r.text()).not.toContain("Studiedag");
    }
  });

  it("is GET only and the token does not open the app zone", async () => {
    const s = await setup();
    const { body } = await s.link();
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect((await s.week(body.token, "", { method })).status).toBe(403);
    }
    const app = await s.t.request("/api/app/wall/link", { method: "POST", headers: { authorization: `Bearer ${body.token}`, origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    expect(app.status).toBe(401);
    const anon = await s.t.request("/api/app/wall/link", { method: "POST", headers: { origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    expect(anon.status).toBe(401);
  });

  it("rejects junk in the link body and rate limits repeated bad tokens", async () => {
    const s = await setup();
    expect((await s.link({ mode: "everyone" })).res.status).toBe(400);
    expect((await s.link({ kid: "x" })).res.status).toBe(400);
    const { body } = await s.link();
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await s.week("x".repeat(32), "", {}, "1.2.3.4")).status;
    expect(last).toBe(429);
    expect((await s.week(body.token, "", {}, "1.2.3.4")).status).toBe(429);
    expect((await s.week(body.token, "", {}, "5.6.7.8")).status).toBe(200);
    s.t.clock.set("2026-12-02T10:05:00+01:00");
    expect((await s.week(body.token, "", {}, "1.2.3.4")).status).toBe(200);
  });

  it("without CF-Connecting-IP, failures never lock out a valid token at the per-IP cap", async () => {
    const s = await setup();
    const { body } = await s.link();
    for (let i = 0; i < 30; i++) await s.week("x".repeat(32));
    expect((await s.week(body.token)).status).toBe(200);
  });

  it("does not leak the token in log output", async () => {
    const lines: string[] = [];
    const orig = console.log;
    console.log = (l: unknown) => { lines.push(String(l)); };
    try {
      const s = await setup();
      const { body } = await s.link();
      await s.week(body.token);
      await s.week("y".repeat(32));
      expect(lines.join("\n")).not.toContain(body.token);
    } finally { console.log = orig; }
  });

  it("GET /wall/link tells whether a link is active, without a mode", async () => {
    const s = await setup();
    expect(await (await s.t.request("/api/app/wall/link", { headers: s.hdr })).json()).toEqual({ active: false, createdAt: null });
    await s.link();
    const out: any = await (await s.t.request("/api/app/wall/link", { headers: s.hdr })).json();
    expect(out.active).toBe(true);
    expect(out.mode).toBeUndefined();
  });
});

describe("wall week kid=both (HC-40, AC 10)", () => {
  it("is exactly the two single-kid reads, behind the same token guard", async () => {
    const s = await setup();
    await s.d("Voorstelling Loui", "2026-12-03", { kidId: s.loui.id });
    await s.d("Schoolreisje Edial", "2026-12-04", { kidId: s.edial.id });
    const { body } = await s.link();
    const both: any = await (await s.week(body.token, "?kid=both")).json();
    const one = async (id: string) => (await s.week(body.token, `?kid=${id}`)).json();
    expect(both.weeks).toEqual([await one(s.edial.id), await one(s.loui.id)]);
    expect(Object.keys(both)).toEqual(["weeks"]);
    expect((await s.week(body.token, "?kid=both&week=2027-02-01")).status).toBe(400);
    expect((await s.week(undefined, "?kid=both")).status).toBe(401);
  });
});
