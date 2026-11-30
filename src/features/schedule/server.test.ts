import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { standinAuth } from "../auth/provider";

const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? null;
beforeEach(() => { standinAuth.signedInAs = null; });

async function app() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
  standinAuth.signedInAs = "parent-a@example.test";
  const login = await t.request("/auth/login");
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, "__Host-hc_oauth")! } });
  const cookie = cookieOf(cb, "__Host-hc_session")!;
  return { t, get: () => t.request("/api/app/schedule", { headers: { Cookie: cookie } }), store: createStore(t.db, t.clock) };
}

describe("GET /api/app/schedule (HC-35)", () => {
  it("serves entries, school-holiday spans, today and the kids from one fetch; the seeded School hours are there", async () => {
    const { get, store } = await app();
    await store.createDate({ title: "Kerstvakantie", start: "2026-12-19", end: "2027-01-03", allDay: true, kind: "holiday", kidId: null, visibility: "family" } as never);
    await store.createDate({ title: "Studiedag", start: "2026-12-07", allDay: true, kind: "study_day", kidId: null, visibility: "family", status: "confirmed" } as never);
    await store.createDate({ title: "Studiedag open", start: "2026-12-08", allDay: true, kind: "study_day", kidId: null, visibility: "family", status: "proposed" } as never);
    const body = await (await get()).json() as { entries: { title: string }[]; holidays: unknown[]; studyDays: unknown[]; today: string; kids: { name: string }[] };
    expect(body.today).toBe("2026-12-02");
    expect(body.kids.map((k) => k.name).sort()).toEqual(["Edial", "Loui"]);
    expect(body.holidays).toEqual([{ from: "2026-12-19", until: "2027-01-03" }]);
    expect(body.studyDays).toEqual([{ day: "2026-12-07", kidId: null }]); // confirmed only
    expect(body.entries.filter((e) => e.title === "School")).toHaveLength(10);
  });
});
