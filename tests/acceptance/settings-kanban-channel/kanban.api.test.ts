// HC-51 acceptance (PRD settings-kanban-channel c1-c10, c12): the Kanban channel in the settings matrix and its gating of mail triage and practice top-up.
// Public surface: settings API (ADR 0017 + channel id `kanban`), automation triage API (replayed proposals), practice-topup, /api/app/plan, feature jobs, store API.
// Clock frozen at 2026-11-30 10:00 Amsterdam. Cards are matched by type and by unique title; counts are per title so fixtures cannot interfere.
import { describe, expect, it } from "vitest";
import { A, B, CARD_KINDS, ENV, NON_CARD_ROWS, NOW, TITLE, auditEntries, bareTest, byType, cardsNow, cells, fullMail, item, kanbanCell, matrixJson, oldColumns, practiceOf, practise, putSwitch, ready, restoreDefaults, runSurface, setKanban, setup, snapshot, squash, testDateOf, topUp, type S } from "./helpers";

const FORM = "Formulier inleveren", SHOES = "Gymschoenen";
const titled = (cards: any[], t: string) => cards.filter((c) => squash(c.title).includes(t));

describe("HC-51 c1: defaults and unchanged behaviour", () => {
  it("c1: on a fresh install Kanban shows Taken, Oefenen, Meenemen on and every other row not applicable", async () => {
    const s = await setup();
    const m = cells(await matrixJson(s));
    for (const k of CARD_KINDS) expect(m.get(`${k}|kanban`), `${k} in kanban`).toEqual({ applicable: true, value: true });
    for (const r of NON_CARD_ROWS) expect(m.get(`${r}|kanban`)?.applicable, `${r} in kanban`).toBe(false);
    const json = await matrixJson(s);
    expect((json.channels ?? []).map((c: any) => c.id), "kanban is a fourth channel after Weekmail").toEqual(["agenda", "wandscherm", "weekmail", "kanban"]);
  });

  it("c1: a mail with a test, a card and a bring item creates a test date, 3 practice cards, one taak and one meenemen", async () => {
    const s = await setup();
    await ready(s);
    await s.runTriage([fullMail("m-all")]);
    expect(await testDateOf(s), "test date").toBeTruthy();
    const cards = await cardsNow(s);
    expect(practiceOf(cards)).toHaveLength(3);
    expect(titled(byType(cards, "taak"), FORM)).toHaveLength(1);
    expect(titled(byType(cards, "meenemen"), SHOES)).toHaveLength(1);
  });
});

describe("HC-51 c2: Oefenen off", () => {
  it("c2: the test date is created, no practice card is created, and the run result counts the skipped practice cards", async () => {
    const s = await setup();
    await setKanban(s, "oefenen", false);
    const r = await s.runTriage([testMail("m-off", "2026-12-20")]);
    expect(await testDateOf(s), "test date still created").toBeTruthy();
    expect(practiceOf(await cardsNow(s))).toHaveLength(0);
    expect((await cardsNow(s)).filter(practise)).toHaveLength(0);
    expect(await runSurface(s, r)).toMatch(/overgeslagen door instelling\D{0,40}3\b|\b3\b\D{0,40}overgeslagen door instelling/i);
  });

  it("c2: with every switch on the run result reports no skipped items", async () => {
    const s = await setup();
    await ready(s);
    const r = await s.runTriage([testMail("m-on", "2026-12-20")]);
    expect(practiceOf(await cardsNow(s))).toHaveLength(3);
    expect(await runSurface(s, r)).not.toMatch(/overgeslagen door instelling\D{0,40}[1-9]/i);
  });

  it("c2: the other card types of the same mail are unaffected", async () => {
    const s = await setup();
    await setKanban(s, "oefenen", false);
    await s.runTriage([fullMail("m-mix")]);
    const cards = await cardsNow(s);
    expect(practiceOf(cards)).toHaveLength(0);
    expect(titled(byType(cards, "taak"), FORM)).toHaveLength(1);
    expect(titled(byType(cards, "meenemen"), SHOES)).toHaveLength(1);
  });
});

describe("HC-51 c3: Taken and Meenemen off", () => {
  it("c3: Taken off: no taak card from a 'card' item; practice and meenemen are unaffected", async () => {
    const s = await setup();
    await setKanban(s, "taak", false);
    await s.runTriage([fullMail("m-notaak")]);
    const cards = await cardsNow(s);
    expect(titled(cards, FORM)).toHaveLength(0);
    expect(titled(byType(cards, "meenemen"), SHOES)).toHaveLength(1);
    expect(practiceOf(cards)).toHaveLength(3);
  });

  it("c3: Meenemen off: no meenemen card from a 'bring' item; taak and practice are unaffected", async () => {
    const s = await setup();
    await setKanban(s, "meenemen", false);
    await s.runTriage([fullMail("m-nobring")]);
    const cards = await cardsNow(s);
    expect(titled(cards, SHOES)).toHaveLength(0);
    expect(titled(byType(cards, "taak"), FORM)).toHaveLength(1);
    expect(practiceOf(cards)).toHaveLength(3);
  });
});

describe("HC-51 c4: existing cards stay", () => {
  it("c4: switching all three off leaves the existing cards of every type in the store, unchanged", async () => {
    const s = await setup();
    await ready(s);
    await s.runTriage([fullMail("m-before")]);
    const before = (await cardsNow(s)).map((c: any) => JSON.stringify(c)).sort();
    expect(before.length, "positive control: cards exist").toBeGreaterThanOrEqual(5);
    for (const k of CARD_KINDS) await setKanban(s, k, false);
    expect((await cardsNow(s)).map((c: any) => JSON.stringify(c)).sort()).toEqual(before);
    await s.runTriage([fullMail("m-after", "2026-12-21", "B:")]); // a new mail changes nothing about the old cards
    const after = await cardsNow(s);
    for (const j of before) expect(after.map((c: any) => JSON.stringify(c))).toContain(j);
  });
});

describe("HC-51 c5: practice top-up", () => {
  it("c5: with Oefenen on the top-up fills a test without cards (positive control)", async () => {
    const s = await setup();
    await ready(s);
    const { title } = await bareTest(s);
    const r = await topUp(s);
    expect(r.status).toBeLessThan(300);
    expect(practiceOf(await cardsNow(s), title).length).toBeGreaterThan(0);
  });

  it("c5: with Oefenen off the top-up creates no cards", async () => {
    const s = await setup();
    await setKanban(s, "oefenen", false);
    const { title } = await bareTest(s);
    const r = await topUp(s);
    expect(r.status).toBeLessThan(300);
    expect((await cardsNow(s)).filter(practise)).toHaveLength(0);
    expect(practiceOf(await cardsNow(s), title)).toHaveLength(0);
  });
});

describe("HC-51 c6: not gated", () => {
  async function allOff(s: S) { for (const k of CARD_KINDS) await setKanban(s, k, false); }

  it("c6: with every switch off a + Plan save still creates the ticked practice cards", async () => {
    const s = await setup();
    await allOff(s);
    const kid = (await s.store.kids())[0]!;
    const tpl = await s.send(s.cookieA, "GET", `/api/app/plan/template?type=toets&date=2026-12-20&title=${encodeURIComponent(TITLE)}`);
    expect(tpl.status).toBe(200);
    const cards = ((await tpl.json()) as any).cards;
    expect(cards).toHaveLength(3);
    const res = await s.send(s.cookieA, "POST", "/api/app/plan", { type: "toets", who: "child", kidId: kid.id, title: TITLE, date: "2026-12-20", cards });
    expect(res.status).toBeLessThan(300);
    expect(practiceOf(await cardsNow(s))).toHaveLength(3);
  });

  it("c6: with every switch off a card created by hand (store) is still created", async () => {
    const s = await setup();
    await allOff(s);
    for (const type of CARD_KINDS) await s.store.createCard({ title: `Handmatig ${type}`, type } as any);
    const cards = await cardsNow(s);
    for (const type of CARD_KINDS) expect(titled(byType(cards, type), `Handmatig ${type}`)).toHaveLength(1);
  });

  it("c6: with every switch off the 1 Aug rollover reminder is still created", async () => {
    const s = await setup("2026-08-01T08:00:00+02:00");
    await allOff(s);
    const { features } = await import("../../../src/generated/features.server");
    const jobs = Object.values(features).flatMap((f: any) => f.jobs ?? []);
    const ctx = { env: s.t.env, db: s.t.db, clock: s.t.clock, log: { info() {}, error() {} } };
    for (const j of jobs) await (j as any).run(ctx as any);
    expect((await cardsNow(s)).filter((c: any) => c.title === "Bevestig nieuwe groepen" && c.status === "open")).toHaveLength(1);
  });

  it("c6: with every switch off the Drive-drop task from a marked Social Schools mail is still created", async () => {
    const s = await setup(NOW, ENV);
    await allOff(s);
    const { runId } = await s.startRun();
    const res = await s.call("POST", `/runs/${runId}/mails`, {
      messageId: "ss-1", from: "noreply@socialschools.eu", subject: "Er is een nieuwe klassenbrief", sentAt: "2026-11-29T09:00:00Z",
      proposal: { summary: ["Er is een nieuwe klassenbrief voor groep 6B.", "De brief staat in Social Schools.", "Lees hem in de portal."], items: [{ type: "card", title: "Klassenbrief lezen in Social Schools", group: "6B", confidence: 0.9, action: "drive_drop" }] },
    });
    await s.finish(runId);
    expect(res.status).toBeLessThan(300);
    expect((await cardsNow(s)).filter((c: any) => /^Klassenbrief .*in Drive-map 'Key docs' zetten$/.test(c.title))).toHaveLength(1);
  });
});

describe("HC-51 c7: switching back on", () => {
  it("c7: new mails create cards again after switch-on and nothing is created retroactively", async () => {
    const s = await setup();
    await setKanban(s, "oefenen", false);
    await s.runTriage([testMail("m-first", "2026-12-20", "Eerste toets")]);
    expect(practiceOf(await cardsNow(s), "Eerste toets")).toHaveLength(0);
    await setKanban(s, "oefenen", true);
    expect((await kanbanCell(s, "oefenen"))?.value).toBe(true);
    expect(practiceOf(await cardsNow(s), "Eerste toets"), "no backfill on switch-on").toHaveLength(0);
    await s.runTriage([testMail("m-first", "2026-12-20", "Eerste toets"), testMail("m-second", "2026-12-22", "Tweede toets")]);
    expect(practiceOf(await cardsNow(s), "Tweede toets")).toHaveLength(3);
    expect(practiceOf(await cardsNow(s), "Eerste toets"), "the earlier test stays without cards").toHaveLength(0);
  });
});

describe("HC-51 c8: validation and access", () => {
  it("c8: kanban with a date row or Schema answers 400 and stores nothing", async () => {
    const s = await setup();
    await ready(s);
    const before = await snapshot(s);
    for (const r of NON_CARD_ROWS) for (const on of [true, false]) expect((await putSwitch(s, s.cookieA, r, "kanban", on)).status, `${r} in kanban = ${on}`).toBe(400);
    expect(await snapshot(s)).toBe(before);
    expect((await auditEntries(s)).filter((e) => e.channel === "kanban")).toHaveLength(0);
  });

  it("c8: kanban with Taken, Oefenen or Meenemen and a boolean answers 200 and the value persists", async () => {
    const s = await setup();
    for (const k of CARD_KINDS) {
      expect((await putSwitch(s, s.cookieA, k, "kanban", false)).status, `${k} off`).toBe(200);
      expect((await kanbanCell(s, k))?.value).toBe(false);
      expect((await putSwitch(s, s.cookieA, k, "kanban", true)).status, `${k} on`).toBe(200);
      expect((await kanbanCell(s, k))?.value).toBe(true);
    }
  });

  it("c8: unauthenticated PUT answers 401 and stores nothing", async () => {
    const s = await setup();
    await ready(s);
    expect((await putSwitch(s, undefined, "oefenen", "kanban", false)).status).toBe(401);
    expect((await kanbanCell(s, "oefenen"))?.value).toBe(true);
  });

  it("c8: either signed-in parent may change a Kanban switch and both see it", async () => {
    const s = await setup();
    await setKanban(s, "meenemen", false, s.cookieB);
    for (const c of [s.cookieA, s.cookieB]) expect(cells(await matrixJson(s, c)).get("meenemen|kanban")?.value).toBe(false);
  });
});

describe("HC-51 c9: change log", () => {
  it("c9: a flip logs who, when, row, kanban, old and new", async () => {
    const s = await setup("2026-11-30T10:00:00+01:00");
    await setKanban(s, "oefenen", false, s.cookieA);
    s.t.clock.set("2026-11-30T11:30:00+01:00");
    await setKanban(s, "taak", false, s.cookieB);
    const log = await auditEntries(s);
    const one = log.find((e) => e.row === "oefenen" && e.channel === "kanban");
    const two = log.find((e) => e.row === "taak" && e.channel === "kanban");
    expect(one, "entry for oefenen/kanban").toBeTruthy();
    expect(two, "entry for taak/kanban").toBeTruthy();
    expect([one!.old, one!.new]).toEqual([true, false]);
    expect(one!.who).toMatch(/dan|parent-a/i);
    expect(Math.abs(Date.parse(one!.at) - Date.parse("2026-11-30T10:00:00+01:00"))).toBeLessThan(5 * 60_000);
    expect([two!.old, two!.new]).toEqual([true, false]);
    expect(two!.who).toMatch(/partner|parent-b/i);
    expect(Math.abs(Date.parse(two!.at) - Date.parse("2026-11-30T11:30:00+01:00"))).toBeLessThan(5 * 60_000);
  });
});

describe("HC-51 c10: Standaard herstellen", () => {
  it("c10: restoring returns the Kanban cells to on, deletes the kanban rows, and records exactly one log entry", async () => {
    const s = await setup();
    for (const k of CARD_KINDS) await setKanban(s, k, false);
    await setKanban(s, "oefenen", true);
    await setKanban(s, "oefenen", false);
    const before = (await auditEntries(s)).length;
    expect((await restoreDefaults(s, s.cookieA)).status).toBe(200);
    for (const k of CARD_KINDS) expect((await kanbanCell(s, k))?.value, `${k} back on`).toBe(true);
    expect((await auditEntries(s)).length - before).toBe(1);
    const left = await s.t.db.prepare("SELECT COUNT(*) AS n FROM calendar_settings WHERE calendar = 'kanban'").first();
    expect((left as any).n).toBe(0);
  });

  it("c10: after the restore, the next test mail creates practice cards again", async () => {
    const s = await setup();
    await setKanban(s, "oefenen", false);
    await restoreDefaults(s, s.cookieA);
    await s.runTriage([testMail("m-restored", "2026-12-20")]);
    expect(practiceOf(await cardsNow(s))).toHaveLength(3);
  });

  it("c10: restoring needs a signed-in parent (401 otherwise) and changes nothing", async () => {
    const s = await setup();
    await setKanban(s, "oefenen", false);
    expect((await restoreDefaults(s, undefined)).status).toBe(401);
    expect((await kanbanCell(s, "oefenen"))?.value).toBe(false);
  });
});

describe("HC-51 c12: the other channels are unchanged", () => {
  it("c12: Kanban flips and a restore leave the Agenda, Wandscherm and Weekmail cells and their stored rows alone", async () => {
    const s = await setup();
    await ready(s);
    const before = await oldColumns(s);
    const rows = async () => JSON.stringify((await s.t.db.prepare("SELECT calendar, kind, enabled FROM calendar_settings WHERE calendar != 'kanban' ORDER BY calendar, kind").all()).results);
    const stored = await rows();
    for (const k of CARD_KINDS) await setKanban(s, k, false);
    expect(await oldColumns(s)).toBe(before);
    expect(await rows()).toBe(stored);
    await restoreDefaults(s, s.cookieA);
    expect(await oldColumns(s)).toBe(before);
  });

  it("c12: a flip in an old channel does not touch the Kanban cells", async () => {
    const s = await setup();
    await ready(s);
    await setKanban(s, "oefenen", false);
    const res = await putSwitch(s, s.cookieA, "test", "agenda", true);
    expect(res.status).toBe(200);
    expect((await kanbanCell(s, "oefenen"))?.value).toBe(false);
    expect((await kanbanCell(s, "taak"))?.value).toBe(true);
  });
});

function testMail(id: string, day: string, title = TITLE) {
  return { messageId: id, subject: "Klassenbrief", sentAt: "2026-11-30T06:00:00Z", proposal: { summary: ["Er komt een toets.", "Oefen op tijd.", "Zie de agenda."], items: [item("test", title, { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)), day: Number(day.slice(8, 10)) })] } };
}
void A; void B; void NOW; void bareTest;
