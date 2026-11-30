// HC-31 criteria 6, 7, 8, 11 (PRD uitjes-ideas): storage endpoint, replace/no-op, auth and cap, no leakage into calendars/tasks/digest.
import { describe, expect, it } from "vitest";
import { BRIEF, MARK, count, setup } from "./helpers";

describe("HC-31 uitjes endpoint", () => {
  it("c6: an authenticated POST stores the brief, GET returns it; a second POST replaces it, says replaced and keeps the previous", async () => {
    const s = await setup();
    const a = await s.post(BRIEF);
    expect(a.status).toBeGreaterThanOrEqual(200); expect(a.status).toBeLessThan(300);
    const g1 = await s.get();
    expect(g1.status).toBe(200); expect(g1.raw).toContain(MARK);
    const next = BRIEF.replace(MARK.slice(0, 3) + "o Example", "Aquarium Other").replace("Zoo Example", "NEWBRIEFMARK Aquarium");
    const b = await s.post(next);
    expect(b.status).toBeGreaterThanOrEqual(200); expect(b.status).toBeLessThan(300);
    expect(b.raw).toMatch(/replaced/i);
    const g2 = await s.get();
    expect(g2.raw).toContain("NEWBRIEFMARK");
    const d = await s.dump();
    expect(count(d, "NEWBRIEFMARK"), "new brief stored").toBeGreaterThanOrEqual(1);
    expect(d, "previous brief retained somewhere in the database").toContain("Zoo Example");
  });

  it("c7: a POST with the same content hash changes nothing and says unchanged", async () => {
    const s = await setup();
    await s.post(BRIEF);
    const before = await s.dump();
    const again = await s.post(BRIEF);
    expect(again.status).toBeGreaterThanOrEqual(200); expect(again.status).toBeLessThan(300);
    expect(again.raw).toMatch(/unchanged/i);
    const after = await s.dump();
    expect(count(after, "Zoo Example")).toBe(count(before, "Zoo Example"));
    expect(after.length).toBe(before.length);
  });

  it("c8: no token or a wrong token gives 401 and nothing is stored", async () => {
    const s = await setup();
    const ok = await s.post("# Weekend family plans\n\nBASELINEMARK\n");
    expect(ok.status, "an authorised POST works").toBeLessThan(300);
    expect((await s.post(BRIEF, null)).status).toBe(401);
    expect((await s.post(BRIEF, "wrong-token")).status).toBe(401);
    expect(await s.dump()).not.toContain("Zoo Example");
    const g = await s.get();
    expect(g.raw).not.toContain("Zoo Example"); expect(g.raw).toContain("BASELINEMARK");
  });

  it("c8: a body over 64 KB is rejected (413, or 400) and nothing is stored", async () => {
    const s = await setup();
    const big = `# Weekend family plans\n\nZoo Example BIGMARK\n\n` + "- filler line for the size cap test\n".repeat(2400);
    expect(new TextEncoder().encode(big).length).toBeGreaterThan(65536);
    const r = await s.post(big);
    expect([400, 413]).toContain(r.status);
    expect(await s.dump()).not.toContain("BIGMARK");
    expect((await s.get()).raw).not.toContain("BIGMARK");
  });

  it("c11: a stored brief creates nothing in dates or cards and appears in no view, week print, calendar stand-in or digest", async () => {
    const s = await setup("2026-12-06T07:00:00+01:00");
    const count0 = async () => ({
      dates: (await s.t.db.prepare("SELECT COUNT(*) AS n FROM dates").first<{ n: number }>())!.n,
      cards: (await s.t.db.prepare("SELECT COUNT(*) AS n FROM cards").first<{ n: number }>())!.n,
    });
    const before = await count0();
    expect((await s.post(BRIEF)).status).toBeLessThan(300);
    expect((await s.get()).raw).toContain("Zoo Example");
    expect(await count0()).toEqual(before);
    const headers = { cookie: s.cookie, accept: "application/json" };
    for (const p of ["/views/overview", "/views/tasks", "/views/calendar", "/views/tests", "/views/news", "/loui-week?format=json&week=2026-12-07", "/loui-week/print?week=2026-12-07"]) {
      expect(await (await s.t.request(`/api/app${p}`, { headers })).text(), p).not.toContain("Zoo Example");
    }
    expect(JSON.stringify(s.t.standins.calendar.events)).not.toContain("Zoo Example");
    const { features } = await import("../../../src/generated/features.server");
    s.t.standins.outbox.sent.length = 0;
    const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
    const ctx = { env: s.t.env, db: s.t.db, clock: s.t.clock, log: { info() {}, error() {} } };
    for (const j of jobs.filter((j) => /digest/i.test(`${j.feature} ${j.name}`))) await j.run(ctx as any);
    await new Promise((r) => setTimeout(r, 10));
    expect(JSON.stringify(s.t.standins.outbox.sent)).not.toContain("Zoo Example");
  });
});
