// HC-38 slice 4 (PRD settings-channel-toggles rev 1: c4, c11 mails): the Weekmail column. The Sunday digest follows Weekmail alone (all kinds and all open
// cards at install); the Saturday mail is the wall's week and shows a kind only if Wandscherm AND Weekmail are both on. Mails come from the registered jobs
// and the HTTP outbox claim. The Saturday job is ticked from 06:45 to 09:00 so the tests hold for the 07:00 slot (ADR 0016 amended 2026-11-30) and the old
// 08:00 one. Study days and holidays are a day note in the Saturday mail (wall rule): they are asserted for the digest only.
import { describe, expect, it } from "vitest";
import { MAIL_DAY, mailText, ready, seedCards, seedKinds, setOn, setup, titleOf } from "./helpers";

const has = (ms: { text: string; html: string }[], title: string) => ms.some((m) => mailText(m).includes(title));
type Mails = Awaited<ReturnType<Awaited<ReturnType<typeof setup>>["mails"]>>;
const both = (r: Mails) => [["week", r.week], ["digest", r.digest]] as const;

describe("HC-38 weekmail wiring: Weekmail off", () => {
  it("c4: positive control: at install the Saturday mail and the digest both carry the week's test and open task of Loui", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["test"]);
    await seedCards(s, "C", MAIL_DAY);
    const r = await s.mails();
    expect(r.week.length, "a Saturday mail was queued").toBeGreaterThan(0);
    expect(r.digest.length, "a Sunday digest was queued").toBeGreaterThan(0);
    for (const [name, ms] of both(r)) {
      expect(has(ms, titleOf("M", "test")), `${name}: test`).toBe(true);
      expect(has(ms, "C:taak:L"), `${name}: taak`).toBe(true);
    }
  });

  it("c4: with Weekmail off for Toetsen the test is absent from the Sunday digest and the Saturday mail; other content stays in both", async () => {
    const s = await setup();
    await setOn(s, "test", "weekmail", false);
    await seedKinds(s, "M", MAIL_DAY, ["L", "E"], ["test"]);
    await seedCards(s, "C", MAIL_DAY);
    const r = await s.mails();
    expect(r.week.length).toBeGreaterThan(0);
    expect(r.digest.length).toBeGreaterThan(0);
    for (const [name, ms] of both(r)) {
      expect(has(ms, "C:taak:L"), `${name}: control (task) still there`).toBe(true);
      expect(has(ms, titleOf("M", "test", "L")), `${name}: test Loui gone`).toBe(false);
      expect(has(ms, titleOf("M", "test", "E")), `${name}: test Edial gone`).toBe(false);
    }
  });

  it("c4: with Weekmail off for Studiedagen the study day is absent from the digest while the test stays in both mails", async () => {
    const s = await setup();
    await setOn(s, "study_day", "weekmail", false);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    const r = await s.mails();
    expect(has(r.digest, titleOf("M", "test")), "digest: test stays").toBe(true);
    expect(has(r.week, titleOf("M", "test")), "week: test stays").toBe(true);
    expect(has(r.digest, titleOf("M", "study_day")), "digest: study day gone").toBe(false);
    expect(has(r.week, titleOf("M", "study_day")), "week: study day gone").toBe(false);
  });

  it("c4: at install the digest carries study days and the test; the study day is in the digest (positive control for the previous test)", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    expect(has((await s.mails()).digest, titleOf("M", "study_day"))).toBe(true);
  });

  it("c4: with Weekmail off for Taken the open task card is absent from both mails; for Oefenen likewise (Taken stays)", async () => {
    const s = await setup();
    await setOn(s, "taak", "weekmail", false);
    await seedCards(s, "C", MAIL_DAY);
    const r = await s.mails();
    expect(r.digest.length).toBeGreaterThan(0);
    for (const [name, ms] of both(r)) expect(has(ms, "C:taak:L"), `${name}: taak gone`).toBe(false);
    expect(has(r.digest, "C:oefenen:L") && has(r.digest, "C:meenemen:L"), "digest: the other two card kinds stay").toBe(true);
  });

  it("c4: switching it off and on again brings the kind back in both mails", async () => {
    const s = await setup();
    await setOn(s, "test", "weekmail", false);
    await setOn(s, "test", "weekmail", true);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["test"]);
    const r = await s.mails();
    for (const [name, ms] of both(r)) expect(has(ms, titleOf("M", "test")), name).toBe(true);
  });

  it("c4: a mail with nothing left follows the existing empty-week rule: the same mails go out as for a week with no items at all", async () => {
    const baseline = await setup();
    await setOn(baseline, "test", "weekmail", false);
    const e = await baseline.mails();
    const left = await setup();
    await setOn(left, "test", "weekmail", false);
    await seedKinds(left, "M", MAIL_DAY, ["L", "E"], ["test"]);
    const l = await left.mails();
    expect(l.week.map((m) => m.to).sort()).toEqual(e.week.map((m) => m.to).sort());
    expect(l.digest.map((m) => m.to).sort()).toEqual(e.digest.map((m) => m.to).sort());
    expect(l.week.map((m) => m.subject)).toEqual(e.week.map((m) => m.subject));
    expect(has(l.all, "M:test:L")).toBe(false);
    expect(has(l.all, "M:test:E")).toBe(false);
  });
});

describe("HC-38 weekmail wiring: the Saturday mail needs Wandscherm AND Weekmail (rev 1)", () => {
  it("c4: Weekmail on and Wandscherm off for Toetsen: the test is in the digest and absent from the Saturday mail", async () => {
    const s = await setup();
    await setOn(s, "test", "wall", false);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["test"]);
    await seedCards(s, "C", MAIL_DAY);
    const r = await s.mails();
    expect(has(r.week, "C:taak:L"), "week: control still there").toBe(true);
    expect(has(r.week, titleOf("M", "test")), "week: test absent").toBe(false);
    expect(has(r.digest, titleOf("M", "test")), "digest: test present").toBe(true);
  });

  it("c4: Weekmail on and Wandscherm off for Taken: the task is in the digest and absent from the Saturday mail", async () => {
    const s = await setup();
    await setOn(s, "taak", "wall", false);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["test"]);
    await seedCards(s, "C", MAIL_DAY);
    const r = await s.mails();
    expect(has(r.week, titleOf("M", "test")), "week: control still there").toBe(true);
    expect(has(r.week, "C:taak:L"), "week: task absent").toBe(false);
    expect(has(r.digest, "C:taak:L"), "digest: task present").toBe(true);
  });

  it("c4: Wandscherm on and Weekmail off hides it from both; with both on it is in both (Weekmail cannot add what the wall hides, the wall cannot add what Weekmail hides)", async () => {
    const off = await setup();
    await setOn(off, "test", "weekmail", false);
    await seedKinds(off, "M", MAIL_DAY, ["L"], ["test"]);
    const a = await off.mails();
    expect(has(a.week, titleOf("M", "test")) || has(a.digest, titleOf("M", "test"))).toBe(false);
    const on = await setup();
    await seedKinds(on, "M", MAIL_DAY, ["L"], ["test"]);
    const b = await on.mails();
    expect(has(b.week, titleOf("M", "test")) && has(b.digest, titleOf("M", "test"))).toBe(true);
  });

  it("c4: Verjaardagen, Deadlines and Overig are in the digest at install and not in the Saturday mail; with Wandscherm on for them the Saturday mail carries them too", async () => {
    const kinds = ["birthday", "deadline", "other"] as const;
    const base = await setup();
    await ready(base);
    await seedKinds(base, "M", MAIL_DAY, ["L"], kinds);
    await seedKinds(base, "M", MAIL_DAY, ["L"], ["test"]);
    const r = await base.mails();
    expect(has(r.week, titleOf("M", "test")), "positive control: the Saturday mail was built").toBe(true);
    for (const k of kinds) {
      expect(has(r.digest, titleOf("M", k)), `digest ${k}`).toBe(true);
      expect(has(r.week, titleOf("M", k)), `week ${k}`).toBe(false);
    }
    const on = await setup();
    for (const k of kinds) await setOn(on, k, "wall", true);
    await seedKinds(on, "M", MAIL_DAY, ["L"], kinds);
    const r2 = await on.mails();
    for (const k of kinds) { expect(has(r2.week, titleOf("M", k)), `week ${k} (wall on)`).toBe(true); expect(has(r2.digest, titleOf("M", k)), `digest ${k}`).toBe(true); }
  });
});

describe("HC-38 kill switches win", () => {
  it("c11: PAUSED=weekmail queues no Saturday mail and PAUSED=digest no digest, whatever the switches say; unpaused, both come", async () => {
    for (const [paused, which] of [["weekmail", "week"], ["digest", "digest"]] as const) {
      const s = await setup();
      await setOn(s, "test", "weekmail", true);
      await seedKinds(s, "M", MAIL_DAY, ["L"], ["test"]);
      s.t.env.PAUSED = paused;
      const r = await s.mails();
      expect(r[which], `PAUSED=${paused}: the ${which} mail`).toHaveLength(0);
    }
    const free = await setup();
    await setOn(free, "test", "weekmail", true);
    await seedKinds(free, "M", MAIL_DAY, ["L"], ["test"]);
    const r = await free.mails();
    expect(r.week.length, "positive control: week mail").toBeGreaterThan(0);
    expect(r.digest.length, "positive control: digest").toBeGreaterThan(0);
  });

  it("c11: PAUSED=delivery leaves nothing sent (the outbox stand-in stays empty) even with every Weekmail switch on", async () => {
    const s = await setup();
    await setOn(s, "test", "weekmail", true);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["test"]);
    s.t.env.PAUSED = "delivery";
    await s.saturday();
    await s.sunday();
    const { drainOutbox } = await import("../hc-connectors-delivery/fakes");
    await drainOutbox(s.t);
    expect(s.t.standins.outbox.sent).toHaveLength(0);
  });
});
