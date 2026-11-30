// HC-36 acceptance (PRD toets-three-practice, criteria 1-9). Public surface only: the automation triage API (replayed proposals),
// the app HTTP API (/api/app/plan, /plan/template, /plan/undo, /review/:id/accept) and the src/core store API. Clock frozen at 2026-11-30 10:00 Amsterdam.
// Cards are matched by title prefix ("Oefenen: " / "Herhalen: ") and test_date_id; counts are per test title so other fixtures cannot interfere.
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { item, setup } from "../hc-phase1-triage/helpers";

const NOW = "2026-11-30T10:00:00+01:00";
const TITLE = "Topografie Groningen";
const ymd = (iso: string) => { const [year, month, day] = iso.split("-").map(Number); return { year, month, day }; };
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const practise = (c: { title: string }) => /^(Oefenen|Herhalen):\s/.test(squash(c.title));

const mailFor = (id: string, testDay: string, title = TITLE, sentAt = "2026-11-30T06:00:00Z") => ({
  messageId: id, subject: "Klassenbrief", sentAt,
  proposal: { summary: ["Er komt een toets.", "Oefen op tijd.", "Zie de agenda."], items: [item("test", title, ymd(testDay))] },
});
const movedMail = (id: string, from: string, to: string, title = TITLE) => ({
  messageId: id, subject: "Toets verplaatst", sentAt: "2026-12-01T06:00:00Z",
  proposal: { summary: ["Toets verplaatst.", "Nieuwe datum bekend.", "Zie agenda."], items: [item("change", title, ymd(from), { kind: "test", change: { action: "moved", newWhen: ymd(to) } })] },
});

type S = Awaited<ReturnType<typeof setup>>;
const testDate = async (s: S, title = TITLE) => (await s.store.listDates()).find((d) => d.kind === "test" && d.title === title);
/** Practice cards of a test (linked via test_date_id), sorted by due then title; each as [title, due]. */
async function cardsOf(s: S, dateId: string) {
  return (await s.store.listCards()).filter((c) => c.test_date_id === dateId && practise(c)).sort((a, b) => String(a.due).localeCompare(String(b.due)) || a.title.localeCompare(b.title));
}
const pairs = (cs: { title: string; due: string | null }[]) => cs.map((c) => [squash(c.title), c.due]);
/** Triage a test on `day` and return its practice cards as [title, due] pairs (empty when no test date exists). */
async function viaTriage(day: string, title = TITLE) {
  const s = await setup(NOW);
  await s.runTriage([mailFor("m-" + day, day, title)]);
  const d = await testDate(s, title);
  return { s, d, cards: d ? await cardsOf(s, d.id) : [] };
}
const dues = (cs: { due: string | null }[]) => cs.map((c) => c.due);

async function planSession(t: ReturnType<typeof createTestApp>) {
  const cookie = await signIn(t, "parent-a@example.test");
  const get = async (p: string) => { const r = await t.request(`/api/app/${p}`, { headers: { cookie } }); return { status: r.status, body: (await r.json().catch(() => null)) as any }; };
  const post = async (p: string, body: unknown) => {
    const r = await t.request(`/api/app/${p}`, { method: "POST", headers: { cookie, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => null)) as any };
  };
  return { get, post };
}
async function planSetup() {
  const t = createTestApp({ now: NOW });
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const kid = (await store.kids())[0]!;
  const me = await planSession(t);
  const template = async (date: string) => {
    const r = await me.get(`plan/template?type=toets&date=${date}&title=${encodeURIComponent(TITLE)}`);
    expect(r.status).toBe(200);
    return r.body.cards as { title: string; due: string; owner?: string; type?: string }[];
  };
  const save = (date: string, cards: unknown[]) => me.post("plan", { type: "toets", who: "child", kidId: kid.id, title: TITLE, date, cards });
  const linked = async () => {
    const d = (await store.listDates()).find((x) => x.title === TITLE);
    return { date: d, cards: d ? (await store.listCards()).filter((c) => c.test_date_id === d.id) : [] };
  };
  return { t, store, me, template, save, linked };
}

describe("HC-36 three practice moments per test: triage", () => {
  it("c1: a test on 2026-12-20 gets Oefenen 12-10, Oefenen 12-15 and Herhalen 12-19, all linked to the test", async () => {
    const { d, cards } = await viaTriage("2026-12-20");
    expect(d, "test date created").toBeTruthy();
    expect(pairs(cards)).toEqual([[`Oefenen: ${TITLE}`, "2026-12-10"], [`Oefenen: ${TITLE}`, "2026-12-15"], [`Herhalen: ${TITLE}`, "2026-12-19"]]);
  });

  it("c2: D=7 (test 2026-12-07) gives cards on 11-30, 12-03 and 12-06; none before today, none on the test day", async () => {
    const { cards } = await viaTriage("2026-12-07");
    expect(dues(cards)).toEqual(["2026-11-30", "2026-12-03", "2026-12-06"]);
  });

  it("c3: D=3 (test 2026-12-03) gives one card per day on 11-30, 12-01 and 12-02", async () => {
    const { cards } = await viaTriage("2026-12-03");
    expect(dues(cards)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
  });

  it("c4: D=2 gives exactly 2 cards (11-30, 12-01)", async () => {
    const { cards } = await viaTriage("2026-12-02");
    expect(dues(cards)).toEqual(["2026-11-30", "2026-12-01"]);
  });

  it("c4: a test today (D=0) gets no practice cards at all", async () => {
    const s = await setup(NOW);
    await s.runTriage([mailFor("m-today", "2026-11-30")]);
    const cards = (await s.store.listCards()).filter((c) => practise(c) && squash(c.title).endsWith(TITLE));
    expect(cards).toHaveLength(0);
    // control in the same app: a test further out in the same mail path does get cards, so "none" is not just a dead pipeline
    await s.runTriage([mailFor("m-control", "2026-12-20", "Engels song 5")]);
    const d = await testDate(s, "Engels song 5");
    expect((await cardsOf(s, d!.id)).length).toBe(3);
  });

  it("c5: the same mail processed twice keeps 3 cards for the test (runner path and direct re-post)", async () => {
    const s = await setup(NOW);
    const m = mailFor("m-twice", "2026-12-20");
    await s.runTriage([m]);
    const d = (await testDate(s))!;
    expect((await cardsOf(s, d.id)).length).toBe(3);
    await s.runTriage([m]);
    const direct = await s.startRun();
    await s.postMail(direct.runId, m);
    await s.finish(direct.runId);
    expect((await cardsOf(s, d.id)).length).toBe(3);
    expect((await s.store.listCards()).filter((c) => practise(c) && squash(c.title).endsWith(TITLE))).toHaveLength(3);
  });

  it("c6: a test that has only the legacy single triage card ends with 3 cards in total after its mail is re-run, not 4", async () => {
    const s = await setup(NOW);
    const loui = (await s.store.resolveGroup("6B"))!;
    const { date } = await s.store.createDate({ title: TITLE, start: "2026-12-20", allDay: true, kind: "test", kidId: loui.id, visibility: "cockpit", status: "confirmed" });
    // the old single card: "Oefenen: <title>", due 2 days before, key triage|oefenen|<dedup_key> (named in the PRD)
    await s.store.createCard({ title: `Oefenen: ${TITLE}`, type: "oefenen", testDateId: date.id, kidId: loui.id, due: "2026-12-18", systemKey: `triage|oefenen|${date.dedup_key}` });
    expect((await cardsOf(s, date.id)).length).toBe(1);
    await s.runTriage([mailFor("m-legacy", "2026-12-20")]);
    expect((await s.store.listDates()).filter((d) => d.kind === "test" && d.title === TITLE)).toHaveLength(1);
    expect((await cardsOf(s, date.id)).length).toBe(3);
  });
});

describe("HC-36 three practice moments per test: + Plan", () => {
  it("c7: the toets template for 2026-12-20 offers the same 3 cards and dates as triage", async () => {
    const p = await planSetup();
    const cards = (await p.template("2026-12-20")).slice().sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
    expect(cards.map((c) => [squash(c.title), c.due])).toEqual([[`Oefenen: ${TITLE}`, "2026-12-10"], [`Oefenen: ${TITLE}`, "2026-12-15"], [`Herhalen: ${TITLE}`, "2026-12-19"]]);
  });

  it("c7: the template follows the short-notice rule too (D=7: 11-30, 12-03, 12-06)", async () => {
    const p = await planSetup();
    expect((await p.template("2026-12-07")).map((c) => c.due).sort()).toEqual(["2026-11-30", "2026-12-03", "2026-12-06"]);
  });

  it("c4: through the template, D=1 offers exactly 1 card (11-30) and D=2 exactly 2 (11-30, 12-01); D=1 via triage also has just that one card", async () => {
    const p = await planSetup();
    expect((await p.template("2026-12-01")).map((c) => c.due)).toEqual(["2026-11-30"]);
    expect((await p.template("2026-12-02")).map((c) => c.due).sort()).toEqual(["2026-11-30", "2026-12-01"]);
    expect(dues((await viaTriage("2026-12-01")).cards)).toEqual(["2026-11-30"]);
  });

  it("c7: saving the prefilled 3 cards saves 3; removing one before saving saves only two", async () => {
    const a = await planSetup();
    const tpl = await a.template("2026-12-20");
    expect(tpl).toHaveLength(3);
    expect((await a.save("2026-12-20", tpl)).status).toBeLessThan(300);
    expect((await a.linked()).cards.filter(practise)).toHaveLength(3);

    const b = await planSetup();
    const tpl2 = await b.template("2026-12-20");
    expect(tpl2).toHaveLength(3);
    const kept = tpl2.filter((_, i) => i !== 1);
    expect((await b.save("2026-12-20", kept)).status).toBeLessThan(300);
    const saved = (await b.linked()).cards.filter(practise);
    expect(saved).toHaveLength(2);
    expect(saved.map((c) => c.due).sort()).toEqual(kept.map((c) => c.due).sort());
  });
});

describe("HC-36 moved tests", () => {
  /** A triaged test on 12-20 with its three cards, then a "moved to 12-27" mail whose Verplaatst? item is accepted. */
  async function moved(tweak?: (cards: any[], s: S) => Promise<void>) {
    const s = await setup(NOW);
    await s.runTriage([mailFor("m-orig", "2026-12-20")]);
    const d = (await testDate(s))!;
    const before = await cardsOf(s, d.id);
    expect(before).toHaveLength(3);
    if (tweak) await tweak(before, s);
    await s.runTriage([movedMail("m-move", "2026-12-20", "2026-12-27")]);
    const review = (await s.store.listReviewItems("open")).filter((r) => r.target_id === d.id);
    expect(review, "Verplaatst? item linked to the test").toHaveLength(1);
    const cookie = await signIn(s.t, "parent-a@example.test");
    const res = await s.t.request(`/api/app/review/${review[0]!.id}/accept`, { method: "POST", headers: { cookie, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify({ edit: { start: "2026-12-27" } }) });
    expect(res.status).toBeLessThan(300);
    expect((await s.store.getDate(d.id))!.start.slice(0, 10)).toBe("2026-12-27");
    const byId = async (id: string) => (await s.store.getCard(id))!;
    return { s, d, before, byId };
  }

  it("c8: after accepting the move, the open untouched cards are due 12-17, 12-22 and 12-26", async () => {
    const { s, d } = await moved();
    expect(dues(await cardsOf(s, d.id))).toEqual(["2026-12-17", "2026-12-22", "2026-12-26"]);
  });

  it("c8: a done card keeps its date; the other open cards move", async () => {
    const { before, byId } = await moved(async (cs, s) => { await s.store.updateCard(cs[1].id, { column: "done" }); });
    expect((await byId(before[1]!.id)).due).toBe("2026-12-15");
    expect((await byId(before[0]!.id)).due).toBe("2026-12-17");
    expect((await byId(before[2]!.id)).due).toBe("2026-12-26");
  });

  it("c8: a card whose date Dan changed keeps it; the other open cards move", async () => {
    const { before, byId } = await moved(async (cs, s) => { await s.store.updateCard(cs[2].id, { due: "2026-12-18" }); });
    expect((await byId(before[2]!.id)).due).toBe("2026-12-18");
    expect((await byId(before[0]!.id)).due).toBe("2026-12-17");
    expect((await byId(before[1]!.id)).due).toBe("2026-12-22");
  });
});

describe("HC-36 undo", () => {
  it("c9: undo of a saved toets from the template removes the test and all three cards", async () => {
    const p = await planSetup();
    const tpl = await p.template("2026-12-20");
    expect(tpl).toHaveLength(3);
    const res = await p.save("2026-12-20", tpl);
    expect(res.status).toBeLessThan(300);
    const { date, cards } = await p.linked();
    expect(cards.filter(practise)).toHaveLength(3);
    const dateId = res.body?.dateId ?? res.body?.date?.id ?? date!.id;
    const undo = await p.me.post("plan/undo", { dateId });
    expect(undo.status).toBeLessThan(300);
    const after = await p.linked();
    expect(after.cards).toHaveLength(0);
    expect(after.date).toBeUndefined();
    expect((await p.store.listCards()).filter(practise)).toHaveLength(0);
  });
});
