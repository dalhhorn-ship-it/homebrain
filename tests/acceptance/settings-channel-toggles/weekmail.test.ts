// HC-38 slice 3 (PRD settings-channel-toggles c4, c11 mails): the Weekmail column drives BOTH mails, the Sunday digest and the Saturday week mail
// (PRD Q1, recommended answer: one column). Mails come from the registered jobs and the HTTP outbox claim. The Saturday job is ticked
// from 06:45 to 09:00 so the tests hold for the 07:00 slot (ADR 0016 amended 2026-11-30) and for the old 08:00 one.
import { describe, expect, it } from "vitest";
import { MAIL_DAY, mailText, ready, seedCards, seedKinds, setOn, setup, titleOf } from "./helpers";

const has = (ms: { text: string; html: string }[], title: string) => ms.some((m) => mailText(m).includes(title));

describe("HC-38 weekmail wiring", () => {
  it("c4: positive control: at install the Saturday mail and the Sunday digest both carry the week's study day and test of Loui", async () => {
    const s = await setup();
    await ready(s);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    const { week, digest } = await s.mails();
    expect(week.length, "a Saturday mail was queued").toBeGreaterThan(0);
    expect(digest.length, "a Sunday digest was queued").toBeGreaterThan(0);
    for (const [name, ms] of [["week", week], ["digest", digest]] as const) {
      expect(has(ms, titleOf("M", "study_day")), `${name}: study day`).toBe(true);
      expect(has(ms, titleOf("M", "test")), `${name}: test`).toBe(true);
    }
  });

  it("c4: with Weekmail off for Toetsen the test is absent from the Sunday digest and the Saturday mail; the study day stays in both", async () => {
    const s = await setup();
    await setOn(s, "test", "weekmail", false);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    const { week, digest } = await s.mails();
    expect(week.length).toBeGreaterThan(0);
    expect(digest.length).toBeGreaterThan(0);
    for (const [name, ms] of [["week", week], ["digest", digest]] as const) {
      expect(has(ms, titleOf("M", "study_day")), `${name}: study day still there`).toBe(true);
      expect(has(ms, titleOf("M", "test")), `${name}: test gone`).toBe(false);
    }
  });

  it("c4: with Weekmail off for Studiedagen the study day is absent from both mails while the test stays", async () => {
    const s = await setup();
    await setOn(s, "study_day", "weekmail", false);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    const { week, digest } = await s.mails();
    for (const [name, ms] of [["week", week], ["digest", digest]] as const) {
      expect(has(ms, titleOf("M", "test")), `${name}: test still there`).toBe(true);
      expect(has(ms, titleOf("M", "study_day")), `${name}: study day gone`).toBe(false);
    }
  });

  it("c4: switching it back on brings the kind back (the switch is read at build time, not stored in a mail)", async () => {
    const s = await setup();
    await setOn(s, "test", "weekmail", false);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    expect(has((await s.mails()).all, titleOf("M", "test"))).toBe(false);
    const s2 = await setup();
    await setOn(s2, "test", "weekmail", false);
    await setOn(s2, "test", "weekmail", true);
    await seedKinds(s2, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    const { week, digest } = await s2.mails();
    expect(has(week, titleOf("M", "test"))).toBe(true);
    expect(has(digest, titleOf("M", "test"))).toBe(true);
  });

  it("c4: with Weekmail off for Taken the task card is absent from both mails (positive control: on, it is in the Saturday mail)", async () => {
    const on = await setup();
    await setOn(on, "taak", "weekmail", true);
    await seedCards(on, "C", MAIL_DAY);
    expect(has((await on.mails()).week, "C:taak:L"), "Saturday mail carries the task when the switch is on").toBe(true);
    const off = await setup();
    await setOn(off, "taak", "weekmail", false);
    await seedCards(off, "C", MAIL_DAY);
    const { week, digest } = await off.mails();
    expect(has(week, "C:taak:L")).toBe(false);
    expect(has(digest, "C:taak:L")).toBe(false);
  });

  it("c4: a mail with nothing left follows the existing empty-week rule: the same mails go out as for a week with no items at all", async () => {
    const empty = await setup();
    await empty.mails().then(() => undefined);
    await setOn(empty, "test", "weekmail", false); // keeps the adapter in the failing-first path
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

describe("HC-38 kill switches win", () => {
  it("c11: PAUSED=weekmail queues no Saturday mail and PAUSED=digest no digest, whatever the switches say; unpaused, both come", async () => {
    for (const [paused, which] of [["weekmail", "week"], ["digest", "digest"]] as const) {
      const s = await setup();
      await setOn(s, "test", "weekmail", true);
      await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
      s.t.env.PAUSED = paused;
      const r = await s.mails();
      expect(r[which], `PAUSED=${paused}: the ${which} mail`).toHaveLength(0);
    }
    const free = await setup();
    await setOn(free, "test", "weekmail", true);
    await seedKinds(free, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    const r = await free.mails();
    expect(r.week.length, "positive control: week mail").toBeGreaterThan(0);
    expect(r.digest.length, "positive control: digest").toBeGreaterThan(0);
  });

  it("c11: PAUSED=delivery leaves nothing sent (the outbox stand-in stays empty) even with every Weekmail switch on", async () => {
    const s = await setup();
    await setOn(s, "test", "weekmail", true);
    await seedKinds(s, "M", MAIL_DAY, ["L"], ["study_day", "test"]);
    s.t.env.PAUSED = "delivery";
    await s.mails();
    const { drainOutbox } = await import("../hc-connectors-delivery/fakes");
    await drainOutbox(s.t);
    expect(s.t.standins.outbox.sent).toHaveLength(0);
  });
});
