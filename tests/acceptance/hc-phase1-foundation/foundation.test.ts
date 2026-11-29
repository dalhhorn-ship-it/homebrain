import { describe, expect, it } from "vitest";
import { OUTSIDER, PARENT_A, PARENT_B, createTestApp, probeApp, signIn } from "./helpers";

describe("HC-3 data foundation (public store API of src/core)", () => {
  async function setup(opts: Parameters<typeof createTestApp>[0] = {}) {
    const t = createTestApp(opts);
    const { createStore } = await import("../../../src/core");
    return { t, store: createStore(t.db, t.clock) };
  }

  it("c4: a Card without owner is Unassigned; owner Mum or two owners is rejected", async () => {
    const { store } = await setup();
    const { card } = await store.createCard({ title: "Boodschappen" });
    expect(card.owner).toBe("Unassigned");
    expect((await store.getCard(card.id))!.owner).toBe("Unassigned");
    await expect(store.createCard({ title: "Fout", owner: "Mum" as any })).rejects.toThrow();
    await expect(store.createCard({ title: "Fout2", owner: "Dan,Partner" as any })).rejects.toThrow();
    await expect(store.createCard({ title: "Fout3", owner: ["Dan", "Partner"] as any })).rejects.toThrow();
    for (const o of ["Dan", "Partner", "Unassigned"] as const) {
      expect((await store.createCard({ title: `ok-${o}`, owner: o })).card.owner).toBe(o);
    }
  });

  it("c5: a Date with an invalid visibility is rejected; default is cockpit", async () => {
    const { store } = await setup();
    const base = { start: "2026-10-01", allDay: true, kind: "event" as const };
    const { date } = await store.createDate({ ...base, title: "zonder" });
    expect(date.visibility).toBe("cockpit");
    expect((await store.getDate(date.id))!.visibility).toBe("cockpit");
    await expect(store.createDate({ ...base, title: "fout", visibility: "public" as any })).rejects.toThrow();
    for (const v of ["cockpit", "family", "work"] as const) {
      expect((await store.createDate({ ...base, title: `ok-${v}`, visibility: v })).date.visibility).toBe(v);
    }
  });

  it("c6: equal kind, normalised title, start date and child merge into one row holding both source links", async () => {
    const { store } = await setup();
    const a = await store.createDate({ title: "Studiedag", start: "2026-10-01", allDay: true, kind: "study_day", source: { kind: "mail", ref: "mail-1" } });
    const b = await store.createDate({ title: "  studiedag! ", start: "2026-10-01", allDay: true, kind: "study_day", source: { kind: "import", ref: "import-1" } });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.date.id).toBe(a.date.id);
    expect(await store.listDates()).toHaveLength(1);
    const links = (await store.sourceLinks("date", a.date.id)).map((l) => `${l.kind}:${l.ref}`).sort();
    expect(links).toEqual(["import:import-1", "mail:mail-1"]);
    // another day is a different date
    await store.createDate({ title: "Studiedag", start: "2026-10-02", allDay: true, kind: "study_day" });
    expect(await store.listDates()).toHaveLength(2);
  });

  it("c7: group tags resolve to Loui and Edial; an unknown group resolves to no child and raises a review item", async () => {
    const { store } = await setup();
    expect((await store.resolveGroup("6B"))?.name).toBe("Loui");
    expect((await store.resolveGroup("Groep 6B"))?.name).toBe("Loui");
    expect((await store.resolveGroup("groep 1/2B"))?.name).toBe("Edial");
    expect((await store.resolveGroup("1/2B"))?.name).toBe("Edial");
    expect(await store.listReviewItems("open")).toHaveLength(0);
    const { date } = await store.createDate({ title: "Onbekend", start: "2026-10-05", allDay: true, kind: "event" });
    expect(await store.resolveGroup("Groep 9Z", { type: "date", id: date.id })).toBeNull();
    const open = await store.listReviewItems("open");
    expect(open).toHaveLength(1);
    expect(open[0]!.target_id).toBe(date.id);
  });

  it("c8: the 1 Aug rollover job creates exactly one open 'Bevestig nieuwe groepen' card for Dan, once per year", async () => {
    const { t, store } = await setup({ now: "2026-08-01T08:00:00+02:00" });
    const { features } = await import("../../../src/generated/features.server");
    const jobs = Object.values(features).flatMap((f: any) => f.jobs ?? []);
    const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
    const runAll = async () => { for (const j of jobs) await j.run(ctx as any); };
    const open = async () => (await store.listCards()).filter((c) => c.title === "Bevestig nieuwe groepen" && c.status === "open");
    await runAll();
    const first = await open();
    expect(first).toHaveLength(1);
    expect(first[0]!.owner).toBe("Dan");
    await runAll();
    expect(await open()).toHaveLength(1);
  });

  it("c9: Summary, Review item and Run report round-trip, error list is kept", async () => {
    const { store } = await setup();
    const kid = (await store.kids())[0]!;
    const s = await store.createSummary({ text: "Nieuwsbrief: schoolreisje op 3 juni", kidId: kid.id, groupName: "Groep 6B" });
    expect(await store.getSummary(s.id)).toMatchObject({ text: "Nieuwsbrief: schoolreisje op 3 juni", kid_id: kid.id, group_name: "Groep 6B" });

    const ri = await store.createReviewItem({ targetType: "summary", targetId: s.id, reason: "onduidelijk jaar", confidence: 0.5 });
    expect(await store.getReviewItem(ri.id)).toMatchObject({ target_type: "summary", target_id: s.id, reason: "onduidelijk jaar", confidence: 0.5, state: "open" });
    expect(await store.setReviewState(ri.id, "approved")).toBe(true);
    expect((await store.getReviewItem(ri.id))!.state).toBe("approved");

    const rr = await store.createRunReport({ automation: "triage" });
    await store.updateRunReport(rr.id, { status: "partial", counts: { mails: 3 }, errors: ["m1: bad_json", "m2: timeout"], tokensIn: 10, tokensOut: 4 });
    const back = await store.getRunReport(rr.id);
    expect(back).toMatchObject({ automation: "triage", status: "partial", counts: { mails: 3 }, errors: ["m1: bad_json", "m2: timeout"], tokens_in: 10, tokens_out: 4 });
  });
});

describe("HC-4 sign-in", () => {
  it("c10: an allowlisted parent signs in and protected routes return 200", async () => {
    for (const email of [PARENT_A, PARENT_B]) {
      const t = await probeApp();
      const cookie = await signIn(t, email);
      expect(cookie).not.toBe("");
      const res = await t.request("/api/app/probe", { headers: { cookie } });
      expect(res.status).toBe(200);
    }
  });

  it("c10: sign-in is case-insensitive and trims whitespace on the address", async () => {
    const t = await probeApp();
    const cookie = await signIn(t, `  ${PARENT_A.toUpperCase()} `);
    expect((await t.request("/api/app/probe", { headers: { cookie } })).status).toBe(200);
  });

  it("c11: an address outside the allowlist gets no session and a generic denied page", async () => {
    const t = await probeApp();
    const cookie = await signIn(t, OUTSIDER);
    const res = await t.request("/api/app/probe", { headers: { cookie }, redirect: "manual" });
    expect([401, 302, 303]).toContain(res.status);
    const denied = await t.request("/auth/denied");
    const text = await denied.text();
    expect(text).toContain("Geen toegang");
    expect(text).not.toContain(PARENT_A);
    expect(text).not.toContain(PARENT_B);
    expect(text).not.toMatch(/stack|at .*\(.*:\d+:\d+\)/i);
  });

  it("c10: sign-out ends the session", async () => {
    const t = await probeApp();
    const cookie = await signIn(t, PARENT_A);
    expect((await t.request("/api/app/probe", { headers: { cookie } })).status).toBe(200);
    const out = await t.request("/auth/logout", {
      method: "POST",
      headers: { cookie, origin: "http://localhost", "content-type": "application/json" },
      body: "{}",
      redirect: "manual",
    });
    expect(out.status).toBeLessThan(400);
    const after = await t.request("/api/app/probe", { headers: { cookie }, redirect: "manual" });
    expect([401, 302, 303]).toContain(after.status);
  });
});
