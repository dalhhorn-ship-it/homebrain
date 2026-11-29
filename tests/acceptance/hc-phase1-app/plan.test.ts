// HC-10 acceptance (PRD hc-phase1-app, + Plan criteria c10, c12). Public surface only: app HTTP API, automation API, store API.
// Assumed routes (PRD unspecified, see manifest questions): POST /api/app/plan {type: "date"|"card"|"note", ...}, GET /api/app/plan/templates,
// GET /api/automation/v1/drafts. c11 (tap an empty day) is client-side and not locked.
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

const A = "parent-a@example.test";

async function session(t: ReturnType<typeof createTestApp>, email: string) {
  const cookie = await signIn(t, email);
  const get = async (path: string) => { const r = await t.request(`/api/app/${path}`, { headers: { cookie } }); return { status: r.status, body: (await r.json().catch(() => null)) as any }; };
  const post = async (path: string, body: unknown) => {
    const r = await t.request(`/api/app/${path}`, { method: "POST", headers: { cookie, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => null)) as any };
  };
  return { get, post };
}

describe("HC-10 + Plan", () => {
  it("c10: a saved Date appears in Kalender and a saved Card with owner appears in Taken, column To do", async () => {
    const t = createTestApp({ now: "2026-11-29T10:00:00+01:00" });
    const { createStore } = await import("../../../src/core");
    const [kid] = await createStore(t.db, t.clock).kids();
    const me = await session(t, A);
    const d = await me.post("plan", { type: "date", title: "Ouderavond", date: "2026-12-15", kidId: kid!.id });
    expect(d.status).toBeLessThan(300);
    const c = await me.post("plan", { type: "card", title: "Cadeautje kopen", owner: "Partner" });
    expect(c.status).toBeLessThan(300);
    const cal = (await me.get("views/calendar")).body;
    const date = cal.dates.find((x: any) => x.title === "Ouderavond");
    expect(date.day).toBe("2026-12-15");
    expect(date.kidId).toBe(kid!.id);
    const card = (await me.get("views/tasks")).body.cards.find((x: any) => x.title === "Cadeautje kopen");
    expect(card.owner).toBe("Partner");
    expect(card.column).toBe("todo");
  });

  it("c10: the verjaardag template offers prefilled prep cards, and saving them creates cards", async () => {
    const t = createTestApp({ now: "2026-11-29T10:00:00+01:00" });
    const me = await session(t, A);
    const tpl = await me.get("plan/templates");
    expect(tpl.status).toBe(200);
    const verjaardag = tpl.body.templates.find((x: any) => x.key === "verjaardag");
    expect(verjaardag.cards.length).toBeGreaterThanOrEqual(1);
    for (const k of ["toets", "uitje", "studiedag"]) expect(tpl.body.templates.some((x: any) => x.key === k), k).toBe(true);
    const res = await me.post("plan", { type: "date", title: "Verjaardag Loui", date: "2026-12-20", template: "verjaardag", cards: verjaardag.cards });
    expect(res.status).toBeLessThan(300);
    const titles = (await me.get("views/tasks")).body.cards.map((x: any) => x.title);
    for (const c of verjaardag.cards) expect(titles).toContain(c.title);
  });

  it("c12: free text with no date or owner is stored as a draft, offered to the next triage run, and is not a Date", async () => {
    const t = createTestApp({ now: "2026-11-29T10:00:00+01:00" });
    const { TEST_AUTOMATION_TOKEN } = await import("../../../src/platform/testing");
    const me = await session(t, A);
    const text = "iets over de schoolfoto misschien nog regelen";
    const res = await me.post("plan", { type: "note", text });
    expect(res.status).toBeLessThan(300);
    const drafts = await t.request("/api/automation/v1/drafts", { headers: { authorization: `Bearer ${TEST_AUTOMATION_TOKEN}` } });
    expect(drafts.status).toBe(200);
    expect(JSON.stringify(await drafts.json())).toContain(text);
    const { createStore } = await import("../../../src/core");
    expect((await createStore(t.db, t.clock).listDates()).some((d) => JSON.stringify(d).includes("schoolfoto"))).toBe(false);
    const cal = (await me.get("views/calendar")).body;
    expect(JSON.stringify(cal.dates)).not.toContain("schoolfoto");
    const tasks = JSON.stringify((await me.get("views/tasks")).body);
    expect(tasks).toContain("schoolfoto");
    expect(tasks).toMatch(/concept/i);
  });
});
