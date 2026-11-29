// HC-12 acceptance (PRD hc-phase1-invites, criteria 4-7 and the work half of 10). Public surface only: createTestApp({env}), the calendar
// stand-in (t.standins.calendar.events, opaque JSON), registered feature jobs, store API, GET /api/app/review.
// Not locked (see manifest questions): c11, c12, c13 (no interface to configure or break the stand-in).
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

const WORK = "dan-work@example.test";
const FORBIDDEN = ["Loui", "Edial", "6B", "Regenboog"];

async function setup() {
  const t = createTestApp({ now: "2026-11-29T10:00:00+01:00", env: { WORK_EMAIL_DAN: WORK } });
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  const pub = jobs.filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`));
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  const publish = async () => {
    if (pub.length === 0) throw new Error("no registered feature job whose name contains invite/publish/calendar");
    for (const j of pub) await j.run(ctx as any);
  };
  const work = () => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(WORK));
  return { t, store: createStore(t.db, t.clock), publish, work };
}
const free = (e: unknown) => /free|transparent/i.test(JSON.stringify(e)) && !/busy|"opaque"/i.test(JSON.stringify(e));
const busy = (e: unknown) => /busy|opaque/i.test(JSON.stringify(e));
const noChildDetails = (e: unknown) => {
  const s = JSON.stringify(e);
  for (const w of FORBIDDEN) expect(s).not.toContain(w);
};

describe("HC-12 work calendar (stand-in adapter)", () => {
  it("c4: a study day gives one free event for Dan's work address with a neutral title", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Studiedag Loui Groep 6B Basisschool De Regenboog", start: "2026-12-04", allDay: true, kind: "study_day", kidId: "loui", visibility: "work", status: "confirmed" });
    await s.publish();
    const ev = s.work();
    expect(ev).toHaveLength(1);
    expect(free(ev[0])).toBe(true);
    noChildDetails(ev[0]);
  });

  it("c5: a school holiday period gives one free all-day event for the period, not one per day", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Kerstvakantie", start: "2026-12-19", end: "2027-01-03", allDay: true, kind: "holiday", visibility: "work", status: "confirmed" });
    await s.publish();
    const ev = s.work();
    expect(ev).toHaveLength(1);
    expect(free(ev[0])).toBe(true);
  });

  async function attended(owner: "Dan" | "Partner", start: string) {
    const s = await setup();
    const { date } = await s.store.createDate({ title: "Open dag Loui Groep 6B De Regenboog", start, kind: "event", attend: true, kidId: "loui", visibility: "work", status: "confirmed" } as any);
    await s.store.createCard({ title: "Wie gaat er mee?", owner, testDateId: date.id, kidId: "loui" });
    await s.publish();
    return s;
  }

  it("c6: an attended weekday 10:00 event owned by Dan gives a busy neutral event for Dan's work address", async () => {
    const s = await attended("Dan", "2026-12-09T09:00:00Z"); // 10:00 Amsterdam, Wednesday
    const ev = s.work();
    expect(ev).toHaveLength(1);
    expect(busy(ev[0])).toBe(true);
    noChildDetails(ev[0]);
  });

  it("c6: when the Who's going card is owned by the partner, Dan's work address gets nothing", async () => {
    const s = await attended("Partner", "2026-12-09T09:00:00Z");
    expect(s.work()).toHaveLength(0);
  });

  it("c7: attended events at 19:00 on a weekday or on a weekend create no work invite", async () => {
    const evening = await attended("Dan", "2026-12-09T18:00:00Z"); // 19:00 Amsterdam
    expect(evening.work()).toHaveLength(0);
    const weekend = await attended("Dan", "2026-12-12T09:00:00Z"); // Saturday 10:00
    expect(weekend.work()).toHaveLength(0);
  });

  it("c10: with 3 work invites already sent a fourth is still delivered and a work 'ruisbudget overschreden' review item is raised", async () => {
    const s = await setup();
    for (let i = 1; i <= 3; i++) await s.store.createDate({ title: `Studiedag ${i}`, start: `2026-12-0${i}`, allDay: true, kind: "study_day", visibility: "work", status: "confirmed" });
    await s.publish();
    expect(s.work()).toHaveLength(3);
    await s.store.createDate({ title: "Studiedag 4", start: "2026-12-07", allDay: true, kind: "study_day", visibility: "work", status: "confirmed" });
    await s.publish();
    expect(s.work()).toHaveLength(4);
    const cookie = await signIn(s.t, "parent-a@example.test");
    const review = JSON.stringify(await (await s.t.request("/api/app/review", { headers: { cookie } })).json());
    expect(review).toMatch(/ruisbudget overschreden/i);
    expect(review).toMatch(/work|werk/i);
  });
});
