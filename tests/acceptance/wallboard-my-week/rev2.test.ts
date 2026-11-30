// HC-37 revision 2 (PRD wallboard-my-week, "Revision 2", criteria 25 and 26, approved 2026-11-30): wall week (GET /api/wall/week), parent print
// (GET /api/app/my-week/print) and Saturday week mail, through the adapters of helpers.ts.
//  c25: ALL confirmed tests of the kid and kid-less confirmed tests show, whatever the layer (family or cockpit = visibility); other cockpit items stay
//       hidden; the other kid's tests never show.
//  c26: on a confirmed study day (for the kid or without a kid) the School blocks of that day are not shown, the Studiedag day note stays, other blocks
//       stay; an unconfirmed study day changes nothing.
// Print and mail pages are not parsed per day: School entries are seeded on the study-day Wednesday only and the occurrences of the word School
// (a word of its own, not Schoolfeest/Schoolvakantie) are compared with a control run of the same data without a (confirmed) study day.
// Not locked (manifest questions): tests with visibility "work", the exact wording of the day note.
import { describe, expect, it } from "vitest";
import { createEntry } from "../calendar-recurring-maillinks/helpers";
import { claimMail, date, flat, printKidRequest, setup, strip, wallWeek, type S } from "./helpers";

const SCHOOL = /\bSchool\b/g;
const count = (hay: string) => (hay.match(SCHOOL) ?? []).length;
const SAT = "2026-12-05T07:00:00+01:00";

// ------------------------------------------------------------------------------------------------ c25 tests of every layer
async function seedTests(s: S) {
  const mk = (title: string, start: string, o: Record<string, unknown>) => s.store.createDate({ title, start, allDay: true, kind: "test", status: "confirmed", visibility: "cockpit", ...o } as any);
  await mk("Toets cockpit Loui", "2026-12-03", { kidId: s.k.loui });
  await mk("Toets cockpit zonder kind", "2026-12-03", {});
  await mk("Toets cockpit Edial", "2026-12-03", { kidId: s.k.edial });
  await mk("Toets cockpit onbevestigd", "2026-12-03", { kidId: s.k.loui, status: "proposed" });
  await date(s, "Toets familie Loui", "2026-12-04", "test", { kidId: s.k.loui });
  await s.store.createDate({ title: "Afspraak cockpit Loui", start: "2026-12-03", allDay: true, kind: "event", status: "confirmed", visibility: "cockpit", attend: true, kidId: s.k.loui } as any);
  await s.store.createDate({ title: "Deadline cockpit Loui", start: "2026-12-03", allDay: true, kind: "deadline", status: "confirmed", visibility: "cockpit", kidId: s.k.loui } as any);
}

describe("HC-37 rev 2: all confirmed tests show, whatever the layer (c25)", () => {
  it("c25: Loui's wall week shows his cockpit test and the kid-less cockpit test, tagged Toets, on the right day; positive control: a family test shows", async () => {
    const s = await setup();
    await seedTests(s);
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    expect(w.status).toBe(200);
    const thu = flat(w.days[3]!), fri = flat(w.days[4]!);
    expect(fri, "control: family test").toContain("Toets familie Loui");
    expect(thu).toContain("Toets cockpit Loui");
    expect(thu).toContain("Toets cockpit zonder kind");
    const block = (title: string) => (w.json.days[3].blocks as any[]).find((b) => String(b.title).includes(title));
    expect(String(block("Toets cockpit Loui")?.tag)).toMatch(/Toets/);
    expect(String(block("Toets cockpit zonder kind")?.tag)).toMatch(/Toets/);
  });

  it("c25: the other kid's cockpit test never shows for Loui; Edial sees his own and the kid-less one but nothing of Loui", async () => {
    const s = await setup();
    await seedTests(s);
    const t = (await s.link()).token;
    const l = flat((await wallWeek(s, t, { kid: "Loui" })).all);
    expect(l, "control: Loui's own shows").toContain("Toets cockpit Loui");
    expect(l).not.toContain("Toets cockpit Edial");
    const e = flat((await wallWeek(s, t, { kid: "Edial" })).all);
    expect(e).toContain("Toets cockpit Edial");
    expect(e).toContain("Toets cockpit zonder kind");
    expect(e).not.toContain("Toets cockpit Loui");
    expect(e).not.toContain("Toets familie Loui");
  });

  it("c25: other cockpit items stay hidden (a cockpit event and a cockpit deadline) and an unconfirmed cockpit test does not show; positive control: the cockpit test shows", async () => {
    const s = await setup();
    await seedTests(s);
    const l = flat((await wallWeek(s, (await s.link()).token, { kid: "Loui" })).all);
    expect(l, "control").toContain("Toets cockpit Loui");
    for (const x of ["Afspraak cockpit Loui", "Deadline cockpit Loui", "Toets cockpit onbevestigd"]) expect(l, x).not.toContain(x);
  });

  it("c25: the print page of Loui shows the cockpit tests (own and kid-less) and not the other kid's; other cockpit items stay hidden", async () => {
    const s = await setup();
    await seedTests(s);
    const res = await printKidRequest(s, "Loui", { cookie: s.cookie });
    expect(res.status).toBe(200);
    const text = flat(strip(await res.text()));
    expect(text, "control: family test").toContain("Toets familie Loui");
    expect(text).toContain("Toets cockpit Loui");
    expect(text).toContain("Toets cockpit zonder kind");
    for (const x of ["Toets cockpit Edial", "Afspraak cockpit Loui", "Deadline cockpit Loui", "Toets cockpit onbevestigd"]) expect(text, x).not.toContain(x);
  });

  it("c25: the Saturday week mail shows the cockpit tests of the next week for both kids and no other cockpit item; positive control: a family test shows", async () => {
    const s = await setup(SAT);
    const mk = (title: string, start: string, o: Record<string, unknown>) => s.store.createDate({ title, start, allDay: true, kind: "test", status: "confirmed", visibility: "cockpit", ...o } as any);
    await mk("Toets cockpit Loui", "2026-12-09", { kidId: s.k.loui });
    await mk("Toets cockpit Edial", "2026-12-10", { kidId: s.k.edial });
    await mk("Toets cockpit zonder kind", "2026-12-11", {});
    await date(s, "Toets familie Edial", "2026-12-10", "test", { kidId: s.k.edial });
    await s.store.createDate({ title: "Afspraak cockpit Loui", start: "2026-12-09", allDay: true, kind: "event", status: "confirmed", visibility: "cockpit", attend: true, kidId: s.k.loui } as any);
    const mails = await weekmail(s);
    expect(mails).toHaveLength(1);
    const text = flat(`${mails[0]!.text} ${strip(mails[0]!.html)}`);
    expect(text, "control: family test").toContain("Toets familie Edial");
    for (const x of ["Toets cockpit Loui", "Toets cockpit Edial", "Toets cockpit zonder kind"]) expect(text, x).toContain(x);
    expect(text).not.toContain("Afspraak cockpit Loui");
  });
});

// ------------------------------------------------------------------------------------------------ c26 study day
type Study = { for?: "Loui" | "Edial" | null; status?: "confirmed" | "proposed" } | null;
async function seedSchool(s: S, day: string, study: Study) {
  // School entries for both kids on Wednesdays only, plus a sport entry for Loui the same day (a block that must stay)
  for (const kid of ["loui", "edial"] as const) {
    const r = await createEntry(s as any, { kid: s.k[kid], title: "School", weekday: 3, start: "08:30", end: "12:00", from: "2026-11-01", skip: true });
    expect(r.status, `School entry ${kid}`).toBeLessThan(300);
  }
  const sport = await createEntry(s as any, { kid: s.k.loui, title: "Voetbal training", weekday: 3, start: "16:00", end: "17:15", from: "2026-11-01", skip: false });
  expect(sport.status).toBeLessThan(300);
  if (study) {
    await s.store.createDate({
      title: "Studiedag team", start: day, allDay: true, kind: "study_day", visibility: "family", status: study.status ?? "confirmed",
      ...(study.for ? { kidId: s.k[study.for.toLowerCase() as "loui" | "edial"] } : {}),
    } as any);
  }
}
const WED = "2026-12-02";

describe("HC-37 rev 2: study day hides School on the wall (c26)", () => {
  async function wed(study: Study, kid: "Loui" | "Edial") {
    const s = await setup();
    await seedSchool(s, WED, study);
    const w = await wallWeek(s, (await s.link()).token, { kid });
    expect(w.status).toBe(200);
    return { w, day: flat(w.days[2]!), note: String(w.json.days[2].note ?? "").trim() };
  }

  // Each test carries its own controls (normal Wednesday and unconfirmed study day show School): a test that passes before the build is not admitted.
  const controls = async (kid: "Loui" | "Edial") => {
    const normal = await wed(null, kid);
    expect(normal.day, `control ${kid}: normal Wednesday shows School`).toMatch(/\bSchool\b/);
    expect(normal.day, `control ${kid}: with its times`).toMatch(/08[:.]30\s*[-–—]\s*12[:.]00/);
    const unconfirmed = await wed({ for: null, status: "proposed" }, kid);
    expect(unconfirmed.day, `control ${kid}: unconfirmed study day changes nothing`).toMatch(/\bSchool\b/);
    expect(count(unconfirmed.day), `control ${kid}`).toBe(count(normal.day));
    expect(unconfirmed.note, `control ${kid}`).toBe(normal.note);
  };

  it("c26: a confirmed study day without a kid: no School block for either kid that day, the day note stays, the sport block stays; controls hold", async () => {
    for (const kid of ["Loui", "Edial"] as const) {
      await controls(kid);
      const { day, note } = await wed({ for: null }, kid);
      expect(day, `${kid}: no School`).not.toMatch(/\bSchool\b/);
      expect(note, `${kid}: Studiedag note stays`).not.toBe("");
      if (kid === "Loui") expect(day, "other blocks stay").toContain("Voetbal training");
    }
  });

  it("c26: a confirmed study day for Loui hides Loui's School only; Edial keeps his", async () => {
    await controls("Loui");
    const l = await wed({ for: "Loui" }, "Loui");
    expect(l.day).not.toMatch(/\bSchool\b/);
    expect(l.note).not.toBe("");
    expect(l.day).toContain("Voetbal training");
    const e = await wed({ for: "Loui" }, "Edial");
    expect(e.day, "Edial's School stays").toMatch(/\bSchool\b/);
  });

  it("c26: a confirmed study day for Edial hides Edial's School only; Loui keeps his", async () => {
    await controls("Edial");
    expect((await wed({ for: "Edial" }, "Edial")).day).not.toMatch(/\bSchool\b/);
    expect((await wed({ for: "Edial" }, "Loui")).day, "Loui's School stays").toMatch(/\bSchool\b/);
  });

  it("c26: a study day on another day (Thursday) hides School on Thursday only, not on Wednesday", async () => {
    const s = await setup();
    await seedSchool(s, "2026-12-03", { for: null });
    await createEntry(s as any, { kid: s.k.loui, title: "School", weekday: 4, start: "08:30", end: "14:30", from: "2026-11-01", skip: true });
    const w = await wallWeek(s, (await s.link()).token, { kid: "Loui" });
    expect(flat(w.days[2]!), "Wednesday keeps School").toMatch(/\bSchool\b/);
    expect(String(w.json.days[3].note ?? "").trim(), "the note is on Thursday").not.toBe("");
    expect(flat(w.days[3]!), "Thursday has no School").not.toMatch(/\bSchool\b/);
  });
});

describe("HC-37 rev 2: study day hides School in the print (c26)", () => {
  async function printed(study: Study, kid: "Loui" | "Edial") {
    const s = await setup();
    await seedSchool(s, WED, study);
    const res = await printKidRequest(s, kid, { cookie: s.cookie }, WED);
    expect(res.status).toBe(200);
    return flat(strip(await res.text()));
  }
  it("c26: a confirmed study day without a kid removes School from both kids' pages (fewer occurrences than the control), the sport block stays and the Studiedag text stays", async () => {
    for (const kid of ["Loui", "Edial"] as const) {
      const control = await printed(null, kid);
      expect(count(control), `${kid}: control has School`).toBeGreaterThan(0);
      const p = await printed({ for: null }, kid);
      expect(count(p), kid).toBeLessThan(count(control));
      expect(p, `${kid}: Studiedag note stays`).toMatch(/Studiedag/i);
      if (kid === "Loui") expect(p).toContain("Voetbal training");
    }
  });
  it("c26: a study day of one kid hides only that kid's School; an unconfirmed one changes nothing", async () => {
    const lc = await printed(null, "Loui"), ec = await printed(null, "Edial");
    expect(count(lc), "control: School shows").toBeGreaterThan(0);
    expect(count(await printed({ for: null, status: "proposed" }, "Loui")), "unconfirmed").toBe(count(lc));
    expect(count(await printed({ for: "Loui" }, "Edial")), "Edial keeps School").toBe(count(ec));
    expect(count(await printed({ for: "Edial" }, "Loui")), "Loui keeps School").toBe(count(lc));
    expect(count(await printed({ for: "Loui" }, "Loui"))).toBeLessThan(count(lc));
  });
});

// ------------------------------------------------------------------------------------------------ weekmail runner (job `weekmail`, ADR 0016)
async function weekmail(s: S): Promise<{ to: string; subject: string; text: string; html: string }[]> {
  const { features } = await import("../../../src/generated/features.server");
  const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j }))).filter((j) => /week.?mail/i.test(`${j.feature} ${j.name}`));
  if (jobs.length === 0) throw new Error("no registered feature job whose feature or name contains 'weekmail'");
  const ctx = { env: s.t.env, db: s.t.db, clock: s.t.clock, log: { info() {}, error() {} } };
  for (let m = 7 * 60; m <= 9 * 60; m += 15) {
    s.t.clock.set(`2026-12-05T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00+01:00`);
    for (const j of jobs) await j.run(ctx as any);
  }
  return claimMail(s);
}

describe("HC-37 rev 2: study day hides School in the Saturday week mail (c26)", () => {
  const MAIL_WED = "2026-12-09";
  async function mailed(study: Study) {
    const s = await setup(SAT);
    // School for Loui only (so the word is not repeated by Edial's section); the study day of the mail week is Wednesday 9 December
    const r = await createEntry(s as any, { kid: s.k.loui, title: "School", weekday: 3, start: "08:30", end: "12:00", from: "2026-11-01", skip: true });
    expect(r.status).toBeLessThan(300);
    const sport = await createEntry(s as any, { kid: s.k.loui, title: "Voetbal training", weekday: 3, start: "16:00", end: "17:15", from: "2026-11-01", skip: false });
    expect(sport.status).toBeLessThan(300);
    if (study) await s.store.createDate({ title: "Studiedag team", start: MAIL_WED, allDay: true, kind: "study_day", visibility: "family", status: study.status ?? "confirmed", ...(study.for ? { kidId: s.k[study.for.toLowerCase() as "loui" | "edial"] } : {}) } as any);
    const mails = await weekmail(s);
    expect(mails).toHaveLength(1);
    const html = flat(strip(mails[0]!.html));
    // one section per kid, each opening with its "Mijn week - <kid>" heading; School counts are taken per section (both kids have seeded School entries)
    const heads = [...html.matchAll(/Mijn week\s*(?:&ndash;|[–-])\s*(Loui|Edial)/g)];
    const section = (kid: string) => heads.map((h, i) => ({ k: h[1], t: html.slice(h.index!, heads[i + 1]?.index ?? html.length) })).filter((x) => x.k === kid).map((x) => x.t).join(" ");
    expect(heads.map((h) => h[1]).sort(), "one section per kid").toEqual(["Edial", "Loui"]);
    return { all: flat(`${mails[0]!.text} ${strip(mails[0]!.html)}`), loui: count(section("Loui")), edial: count(section("Edial")) };
  }
  it("c26: a confirmed study day without a kid or for Loui removes the School block, keeps the sport block and the Studiedag text; controls hold", async () => {
    const control = await mailed(null);
    expect(control.loui, "control: School shows on a normal Wednesday (Loui)").toBeGreaterThan(0);
    expect(control.edial, "control: School shows on a normal Wednesday (Edial)").toBeGreaterThan(0);
    const unconfirmed = await mailed({ for: null, status: "proposed" });
    expect([unconfirmed.loui, unconfirmed.edial], "unconfirmed changes nothing").toEqual([control.loui, control.edial]);
    const forEdial = await mailed({ for: "Edial" });
    expect(forEdial.loui, "a study day of Edial does not touch Loui").toBe(control.loui);
    expect(forEdial.edial, "a study day of Edial removes Edial's School of that day").toBeLessThan(control.edial);
    for (const study of [{ for: null }, { for: "Loui" }] as const) {
      const t = await mailed(study);
      expect(t.loui, JSON.stringify(study)).toBeLessThan(control.loui);
      expect(t.all).toContain("Voetbal training");
      expect(t.all, "Studiedag stays").toMatch(/Studiedag/i);
    }
  });
});
