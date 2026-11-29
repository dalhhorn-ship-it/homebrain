// HC-8b / HC-11 acceptance (PRD hc-phase1-review-runs, criterion 5, revised 2026-11-29): over the Family noise budget the invite is still
// delivered, one review item "ruisbudget overschreden" is raised, and the run report counts it as over budget.
// The publisher is the registered feature job whose name contains invite/publish/calendar; the calendar stand-in is read as opaque JSON.
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { findKey, num, runsOf } from "./helpers";
import { drainOutbox } from "../hc-connectors-delivery/fakes";

describe("HC-8b noise budget", () => {
  it("c5: an item over the Family noise budget is delivered anyway, one 'ruisbudget overschreden' review item is raised, and the run report counts it as over budget", async () => {
    const t = createTestApp({ now: "2026-11-29T10:00:00+01:00" });
    const { createStore } = await import("../../../src/core");
    const { features } = await import("../../../src/generated/features.server");
    const store = createStore(t.db, t.clock);
    const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
    const pub = jobs.filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`));
    expect(pub.length).toBeGreaterThan(0);
    const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
    const publish = async () => { for (const j of pub) await j.run(ctx as any); await drainOutbox(t); /* ADR 0007 */ };
    const events = (title: string) => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(title));
    for (let i = 1; i <= 9; i++) await store.createDate({ title: `Gezinsdag ${i}`, start: `2026-12-${String(i + 10).padStart(2, "0")}`, allDay: true, kind: "event", visibility: "family", status: "confirmed" });
    await publish();
    await store.createDate({ title: "Gezinsdag 10", start: "2026-12-28", allDay: true, kind: "event", visibility: "family", status: "confirmed" });
    await publish();
    // delivered anyway: no missed dates
    expect(events("Gezinsdag 10")).toHaveLength(1);
    expect((await store.listDates()).filter((d) => d.title === "Gezinsdag 10")).toHaveLength(1);
    const cookie = await signIn(t, "parent-a@example.test");
    const review = (await (await t.request("/api/app/review", { headers: { cookie } })).json()) as any;
    expect(JSON.stringify(review)).toMatch(/ruisbudget overschreden/i);
    expect((await store.listReviewItems("open")).filter((r) => JSON.stringify(r).match(/ruisbudget overschreden/i))).toHaveLength(1);
    const runs = runsOf(await (await t.request("/api/app/runs", { headers: { cookie } })).json());
    expect(num(findKey(runs, /over_?budget|overBudget|ruisbudget/i))).toBeGreaterThanOrEqual(1);
  });
});
