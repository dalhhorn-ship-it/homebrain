// HC-12 acceptance (PRD hc-phase1b-invites), ported from hc-phase1-invites/work-calendar.test.ts and extended to the 1b criteria.
// Public surface only: createTestApp({env}), calendar stand-in (t.standins.calendar.events, opaque JSON), registered feature jobs, store API.
// Not locked (see manifest questions): c7 second half (failure of one invite), c9 'no address in repo or logs'.
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { drainOutbox } from "../hc-connectors-delivery/fakes";

const WORK = "dan-work@example.test";
const PARENTS = ["parent-a@example.test", "parent-b@example.test"];
const FORBIDDEN = ["Loui", "Edial", "6B", "Regenboog"];

async function setup() {
  const t = createTestApp({ now: "2026-11-29T10:00:00+01:00", env: { WORK_EMAIL_DAN: WORK } });
  t.standins.calendar.events.length = 0;
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  const pub = jobs.filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`));
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  const publish = async () => {
    if (pub.length === 0) throw new Error("no registered feature job whose name contains invite/publish/calendar");
    for (const j of pub) await j.run(ctx as any);
    await drainOutbox(t); // delivery is asynchronous (ADR 0007)
  };
  const work = () => (t.standins.calendar.events as any[]).filter((e) => JSON.stringify(e).includes(WORK));
  return { t, store: createStore(t.db, t.clock), publish, work };
}
const flag = (e: any) => (e && typeof e === "object" && typeof e.busy === "boolean" ? e.busy : undefined);
const busy = (e: unknown) => flag(e) ?? (/busy|opaque/i.test(JSON.stringify(e)));
const free = (e: unknown) => (flag(e) !== undefined ? flag(e) === false : /free|transparent/i.test(JSON.stringify(e)) && !/busy|"opaque"/i.test(JSON.stringify(e)));
const noChildDetails = (e: unknown) => {
  const s = JSON.stringify(e);
  for (const w of FORBIDDEN) expect(s).not.toContain(w);
};

describe("HC-12 work calendar (stand-in adapter)", () => {
  it("c1: a study day gives one free event for the work address with a neutral title", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Studiedag Loui Groep 6B Basisschool De Regenboog", start: "2026-12-04", allDay: true, kind: "study_day", kidId: "loui", visibility: "work", status: "confirmed" });
    await s.publish();
    const ev = s.work();
    expect(ev).toHaveLength(1);
    expect(free(ev[0])).toBe(true);
    noChildDetails(ev[0]);
  });

  it("c2: a school holiday period gives exactly one free all-day event covering the period, not one per day", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Kerstvakantie", start: "2026-12-19", end: "2027-01-03", allDay: true, kind: "holiday", visibility: "work", status: "confirmed" });
    await s.publish();
    const ev = s.work();
    expect(ev).toHaveLength(1);
    expect(free(ev[0])).toBe(true);
    const j = JSON.stringify(ev[0]);
    expect(j).toContain("2026-12-19");
    expect(/2027-01-03|2027-01-04/.test(j)).toBe(true);
  });

  // positive control: a study day that must still reach the work address, so "nothing" below means the publisher ran and chose not to invite
  async function control(s: Awaited<ReturnType<typeof setup>>) {
    await s.store.createDate({ title: "Studiedag", start: "2026-12-04", allDay: true, kind: "study_day", visibility: "work", status: "confirmed" });
  }
  const onlyControl = (s: Awaited<ReturnType<typeof setup>>) => {
    const ev = s.work();
    expect(ev).toHaveLength(1);
    expect(free(ev[0])).toBe(true);
  };

  async function attended(owner: "Dan" | "Partner" | null, start: string, withControl = true) {
    const s = await setup();
    if (withControl) await control(s);
    const { date } = await s.store.createDate({ title: "Open dag Loui Groep 6B De Regenboog", start, kind: "event", attend: true, kidId: "loui", visibility: "work", status: "confirmed" } as any);
    if (owner) await s.store.createCard({ title: "Wie gaat er?", owner, systemKey: `attend|${date.id}`, testDateId: date.id, kidId: "loui" });
    await s.publish();
    return { s, date };
  }

  it("c3: an attended weekday 10:00 event whose attend card is owned by Dan gives a busy neutral event for the work address", async () => {
    const { s } = await attended("Dan", "2026-12-09T09:00:00Z", false); // 10:00 Amsterdam, Wednesday
    const ev = s.work();
    expect(ev).toHaveLength(1);
    expect(busy(ev[0])).toBe(true);
    noChildDetails(ev[0]);
  });

  it("c4: when the attend card is owned by the partner, or there is no owner or card, the work address gets nothing", async () => {
    onlyControl((await attended("Partner", "2026-12-09T09:00:00Z")).s);
    onlyControl((await attended(null, "2026-12-09T09:00:00Z")).s);
    const s = await setup();
    await control(s);
    const { date } = await s.store.createDate({ title: "Open dag", start: "2026-12-09T09:00:00Z", kind: "event", attend: true, visibility: "work", status: "confirmed" } as any);
    await s.store.createCard({ title: "Wie gaat er?", systemKey: `attend|${date.id}`, testDateId: date.id });
    await s.publish();
    onlyControl(s);
  });

  it("c4: a Dan-owned practise card linked to a test Date with no attend key creates no busy work event", async () => {
    const s = await setup();
    await control(s);
    const { date } = await s.store.createDate({ title: "Topografie", start: "2026-12-09T09:00:00Z", kind: "test", kidId: "loui", visibility: "work", status: "confirmed" } as any);
    await s.store.createCard({ title: "Oefenen Topo", type: "oefenen", owner: "Dan", testDateId: date.id, kidId: "loui" });
    await s.publish();
    onlyControl(s);
  });

  it("c5: attended events at 19:00 on a weekday or on a weekend create no work invite", async () => {
    onlyControl((await attended("Dan", "2026-12-09T18:00:00Z")).s); // 19:00 Amsterdam
    onlyControl((await attended("Dan", "2026-12-12T09:00:00Z")).s); // Saturday 10:00
  });

  it("c6: moving a Date updates the same work event, cancelling it cancels the work event, never a duplicate", async () => {
    const s = await setup();
    const { date } = await s.store.createDate({ title: "Studiedag", start: "2026-12-04", allDay: true, kind: "study_day", visibility: "work", status: "confirmed" });
    await s.publish();
    expect(s.work()).toHaveLength(1);
    await s.store.updateDate(date.id, { start: "2026-12-11" });
    await s.publish();
    expect(s.work()).toHaveLength(1);
    expect(JSON.stringify(s.work()[0])).toContain("2026-12-11");
    await s.store.updateDate(date.id, { status: "rejected" });
    await s.publish();
    const ev = s.work();
    expect(ev.length === 0 || ev.every((e) => /cancel/i.test(JSON.stringify(e)))).toBe(true);
  });

  it("c7: a repeated run creates no new work event", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Studiedag", start: "2026-12-04", allDay: true, kind: "study_day", visibility: "work", status: "confirmed" });
    await s.store.createDate({ title: "Kerstvakantie", start: "2026-12-19", end: "2027-01-03", allDay: true, kind: "holiday", visibility: "work", status: "confirmed" });
    await s.publish();
    const first = JSON.stringify(s.work());
    expect(s.work()).toHaveLength(2);
    await s.publish();
    await s.publish();
    expect(s.work()).toHaveLength(2);
    expect(JSON.stringify(s.work())).toBe(first);
  });

  it("c8: a to-do or a test creates no work event", async () => {
    const s = await setup();
    await control(s);
    await s.store.createCard({ title: "Facturen betalen", owner: "Dan", due: "2026-12-03" });
    await s.store.createDate({ title: "Topografie", start: "2026-12-03", allDay: true, kind: "test", kidId: "loui", visibility: "work", status: "confirmed" });
    await s.publish();
    onlyControl(s);
  });

  it("c9: a work event goes to the configured work address only, never to a parent address", async () => {
    const s = await setup();
    await s.store.createDate({ title: "Studiedag", start: "2026-12-04", allDay: true, kind: "study_day", visibility: "work", status: "confirmed" });
    await s.publish();
    const ev = s.work();
    expect(ev).toHaveLength(1);
    const j = JSON.stringify(ev[0]);
    for (const p of PARENTS) expect(j).not.toContain(p);
    expect(j.match(/[\w.+-]+@[\w-]+\.[\w.]+/g)!.every((a) => a === WORK)).toBe(true);
  });
});
