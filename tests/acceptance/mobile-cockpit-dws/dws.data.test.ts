// HC-59 (PRD mobile-cockpit-dws, slice 3, criteria 8, 10 (data side), 12, 13): Loui's Day a Week School dates, read through public surfaces only
// (store API, GET /api/app/* routes, registered jobs, the triage automation API). The PRD leaves open how the 2027 data is loaded (migration seed,
// registered job or route) and the kind name, so nothing here names either: a DWS date is a Date titled "Day a Week School". Registered jobs whose
// name matches dws / day-a-week are run first (a no-op when the data comes with the migrations).
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { item, setup as triageSetup } from "../hc-phase1-triage/helpers";
import { drainOutbox } from "../hc-connectors-delivery/fakes";

const TUESDAYS = [
  "2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02", "2027-02-09", "2027-02-16", "2027-03-02", "2027-03-09", "2027-03-16", "2027-03-30",
  "2027-04-06", "2027-04-20", "2027-05-11", "2027-05-18", "2027-05-25", "2027-06-01", "2027-06-15", "2027-06-22", "2027-06-29",
];
const THURSDAYS = ["2027-01-14", "2027-01-21", "2027-01-28", "2027-02-04", "2027-02-11", "2027-02-18", "2027-03-04", "2027-03-11", "2027-03-18", "2027-04-01", "2027-04-08", "2027-04-15", "2027-05-13", "2027-05-20", "2027-05-27", "2027-06-03", "2027-06-17", "2027-06-24", "2027-07-01"];
const TITLE = /day a week school/i;
const DWS = /day a week school|\bdws\b/i;

/** Wall-clock "YYYY-MM-DD HH:MM" in Europe/Amsterdam of a stored timestamp (instants are converted, local strings taken as is). */
function local(ts: string): string {
  if (/^\d{4}-\d\d-\d\d$/.test(ts)) return `${ts} (all-day)`;
  if (!/(Z|[+-]\d\d:?\d\d)$/.test(ts)) return ts.slice(0, 16).replace("T", " ");
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

async function world(now = "2026-12-05T10:00:00+01:00", env: Record<string, string> = {}) {
  const t = createTestApp({ now, env: env as any });
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const store = createStore(t.db, t.clock);
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  for (const j of jobs.filter((j) => /dws|day.?a.?week/i.test(`${j.feature} ${j.name}`))) await j.run(ctx as any);
  const kids = await store.kids();
  const loui = kids.find((k: any) => k.name === "Loui")!.id as string;
  const edial = kids.find((k: any) => k.name === "Edial")!.id as string;
  const dws = async () => (await store.listDates()).filter((d: any) => DWS.test(d.title));
  const cookie = await signIn(t, "parent-a@example.test");
  const get = async (path: string) => { const r = await t.request(`/api/app/${path}`, { headers: { cookie, accept: "application/json" } }); let body: any = null; try { body = await r.clone().json(); } catch { /* html */ } return { status: r.status, body, text: await r.text() }; };
  return { t, store, ctx, jobs, loui, edial, dws, get };
}
const day = (s: string) => s.slice(0, 10);

describe("HC-59 c8: the 2027 data", () => {
  it("c8: Loui has exactly the 19 Tuesday dates of the slide, once each, nothing for Edial or outside the slide", async () => {
    const w = await world();
    const rows = await w.dws();
    expect(rows.map((d: any) => day(d.start)).sort()).toEqual([...TUESDAYS].sort());
    for (const d of rows) expect(d.kid_id, d.start).toBe(w.loui);
  });

  it("c8: every DWS date runs 08:45-14:45 local time (Europe/Amsterdam, summer and winter time) and is timed, not all-day", async () => {
    const w = await world();
    const rows = await w.dws();
    expect(rows).toHaveLength(19);
    for (const d of rows as any[]) {
      expect(d.all_day, d.start).toBe(false);
      expect(local(d.start), "start").toBe(`${day(local(d.start))} 08:45`);
      expect(d.end, `end of ${d.start}`).toBeTruthy();
      expect(local(d.end), "end").toBe(`${day(local(d.start))} 14:45`);
    }
  });

  it("c8: no Thursday date exists (the Thursday list is reference only)", async () => {
    const w = await world();
    const days = (await w.dws()).map((d: any) => day(local(d.start)));
    expect(days).toHaveLength(19);
    for (const th of THURSDAYS) expect(days).not.toContain(th);
  });

  it("c8: the dates reach the parent app: GET /views/calendar lists all 19 for Loui and none for Edial", async () => {
    const w = await world();
    const cal = await w.get("views/calendar");
    expect(cal.status).toBe(200);
    const rows = (cal.body?.dates ?? []).filter((d: any) => DWS.test(d.title));
    expect(rows.map((d: any) => day(d.start)).sort()).toEqual([...TUESDAYS].sort());
    expect(rows.every((d: any) => JSON.stringify(d).includes("loui") || JSON.stringify(d).includes("Loui") || JSON.stringify(d).includes(w.loui))).toBe(true);
  });
});

describe("HC-59 c10 (data side): Loui's School row is replaced on a DWS day, Edial's is not", () => {
  const week = async (w: Awaited<ReturnType<typeof world>>, kid: string, date: string) => {
    const r = await w.get(`loui-week?format=json&kid=${kid}&week=${date}`);
    expect(r.status).toBe(200);
    return (r.body.days as any[]).find((d) => d.date === date)!;
  };
  it("c10: Loui's week on a DWS Tuesday shows DWS and no School row; the other weekdays of that week keep School", async () => {
    const w = await world("2027-01-11T10:00:00+01:00");
    expect((await w.dws()).length, "DWS data present").toBe(19);
    const dws = await week(w, "Loui", "2027-01-12");
    expect(dws.school ?? null, "School row on the DWS day").toBeNull();
    expect(JSON.stringify(dws)).toMatch(DWS);
    const wed = await week(w, "Loui", "2027-01-13");
    expect(String(wed.school)).toContain("School");
    expect(JSON.stringify(wed)).not.toMatch(DWS);
  });
  it("c10: Edial's week on the same Tuesday is unchanged: School stays, no DWS", async () => {
    const w = await world("2027-01-11T10:00:00+01:00");
    expect((await w.dws()).length, "DWS data present").toBe(19);
    const d = await week(w, "Edial", "2027-01-12");
    expect(d.school).toBe("School");
    expect(JSON.stringify(d)).not.toMatch(DWS);
  });
  it("c10: the A4 print of Loui's week reads DWS on that day", async () => {
    const w = await world("2027-01-11T10:00:00+01:00");
    const r = await w.t.request("/api/app/loui-week/print?week=2027-01-12&kid=Loui", { headers: { cookie: await signIn(w.t, "parent-a@example.test") } });
    expect(r.status).toBe(200);
    expect(await r.text()).toMatch(/DWS/);
  });
  it("c10: Mijn week (parent app read) for Loui on a DWS day has the DWS item and no School row on that day, Edial keeps School", async () => {
    const w = await world("2027-01-11T10:00:00+01:00");
    expect((await w.dws()).length, "DWS data present").toBe(19);
    const loui = (await w.get(`my-week/week?kid=${w.loui}&week=2027-01-12`)).body;
    const edial = (await w.get(`my-week/week?kid=${w.edial}&week=2027-01-12`)).body;
    const pick = (b: any) => (b?.days ?? []).find((d: any) => d.date === "2027-01-12");
    expect(pick(loui), "Loui day").toBeTruthy();
    expect(JSON.stringify(pick(loui))).toMatch(DWS);
    expect(JSON.stringify(pick(loui))).not.toMatch(/"(?:title|label|type|school)":"School"/i);
    expect(JSON.stringify(pick(edial))).not.toMatch(DWS);
  });
});

describe("HC-59 c12: DWS is quiet", () => {
  it("c12: DWS dates carry no attendee flag and no invite or mail is produced for them", async () => {
    const w = await world("2026-12-05T10:00:00+01:00", { WORK_EMAIL_DAN: "dan-work@example.test" });
    const rows = await w.dws();
    expect(rows, "DWS data present").toHaveLength(19);
    for (const d of rows as any[]) expect(d.attend, d.start).toBe(false);
    w.t.standins.calendar.events.length = 0;
    for (const j of w.jobs.filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`))) await j.run(w.ctx as any);
    await drainOutbox(w.t);
    const seen = JSON.stringify([w.t.standins.calendar.events, w.t.standins.outbox.sent]);
    expect(seen).not.toMatch(/day a week school|\bdws\b|parent-a@example|parent-b@example/i);
  });
});

describe("HC-59 c13: imports and mail do not overwrite or duplicate DWS", () => {
  const snap = async (w: Awaited<ReturnType<typeof world>>) => JSON.stringify((await w.dws()).map((d: any) => [d.id, d.title, d.start, d.end, d.all_day, d.kid_id, d.kind, d.status]).sort());
  it("c13: the school-calendar import (Tuesday 30 March 2027 is also a study day) leaves the 19 DWS dates as they were, even when run twice", async () => {
    const w = await world();
    const before = await snap(w);
    expect(JSON.parse(before)).toHaveLength(19);
    const imports = w.jobs.filter((j) => /holiday/i.test(`${j.feature} ${j.name}`));
    expect(imports.length, "holiday import job registered").toBeGreaterThan(0);
    for (let i = 0; i < 2; i++) for (const j of imports) await j.run(w.ctx as any);
    expect(await snap(w)).toBe(before);
    const study = (await w.store.listDates()).filter((d: any) => day(d.start) === "2027-03-30" && d.kind === "study_day");
    expect(study.length, "positive control: the import did run and made the 30 March study day").toBeGreaterThan(0);
  });
  it("c13: a triage mail with the same title and day, and one with another title on a DWS day, create no duplicate and change no DWS date", async () => {
    const s = await triageSetup("2026-12-05T10:00:00+01:00");
    const { features } = await import("../../../src/generated/features.server");
    const sctx = { env: s.t.env, db: s.t.db, clock: s.t.clock, log: { info() {}, error() {} } };
    for (const [name, f] of Object.entries(features) as [string, any][]) for (const j of f.jobs ?? []) if (/dws|day.?a.?week/i.test(`${name} ${j.name}`)) await j.run(sctx as any);
    const before = (await s.store.listDates()).filter((d: any) => DWS.test(d.title));
    expect(before, "DWS data present").toHaveLength(19);
    const snapOf = (rows: any[]) => JSON.stringify(rows.map((d) => [d.id, d.title, d.start, d.end, d.all_day, d.kid_id, d.kind, d.status]).sort());
    const mail = (id: string, title: string) => ({ messageId: id, sentAt: "2026-12-04T08:00:00Z", subject: "Nieuws", proposal: { summary: ["Een bericht.", "Over een dag.", "Geen actie."], items: [item("date", title, { day: 12, month: 1, year: 2027 }, { kind: "event", group: "1/2B", confidence: 0.9 })] } });
    await s.runTriage([mail("dws-mail-1", "Day a Week School"), mail("dws-mail-2", "Day a Week School Loui 08:45")]);
    const after = (await s.store.listDates()).filter((d: any) => DWS.test(d.title) && day(d.start) === "2027-01-12");
    expect(after.filter((d: any) => d.title === "Day a Week School"), "no duplicate of the same title").toHaveLength(1);
    expect(snapOf(before.filter((d: any) => day(d.start) !== "2027-01-12"))).toBe(snapOf((await s.store.listDates()).filter((d: any) => DWS.test(d.title) && day(d.start) !== "2027-01-12")));
    const orig = before.find((d: any) => day(d.start) === "2027-01-12")!;
    const now = (await s.store.listDates()).find((d: any) => d.id === orig.id)!;
    expect([now.title, now.start, now.end, now.kid_id, now.status]).toEqual([orig.title, orig.start, orig.end, orig.kid_id, orig.status]);
  });
});
