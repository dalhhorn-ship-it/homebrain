// HC-51 + HC-52 acceptance (PRD triage-near-duplicates, criteria 1-14). Triage via the automation API, decisions via the app API.
import { describe, expect, it } from "vitest";
import { DAY, SENT, cardsOf, decide, dup, findKey, klassenbrief4, mail, num, openDup, prop, queue, run, seedDate, setup, titled } from "./helpers";

const TOPO = "Topografie Groningen";
const D7 = { day: 7, month: 12 };
const topo = (id: string, group: string | undefined) => mail(id, [prop("test", TOPO, D7, group, undefined)], SENT);

describe("HC-51 near-duplicate detection", () => {
  it("c1: same test without a kid as an existing Loui test -> no Date, no Cards, one open possible_duplicate item linking both", async () => {
    const s = await setup();
    const ex = await seedDate(s, { title: TOPO, start: DAY, allDay: true, kind: "test", kidId: s.k.loui, notes: null });
    const before = await s.snapshot();
    await s.runTriage([topo("n1", undefined)]);
    const after = await s.snapshot();
    expect(after.dates).toHaveLength(before.dates.length);
    expect(after.cards).toHaveLength(before.cards.length);
    const open = await openDup(s);
    expect(open).toHaveLength(1);
    expect(open[0]!.target_id).toBe(ex.id);
    const entry = (await queue(s)).find((e) => e.id === open[0]!.id);
    expect(entry, "the item is in GET /review").toBeTruthy();
    expect(entry.reason).toBe("possible_duplicate");
    expect(entry.duplicate.existing.id).toBe(ex.id);
    expect(entry.duplicate.existing.title).toBe(TOPO);
    expect(entry.duplicate.proposed.title).toBe(TOPO);
    expect(Array.isArray(entry.duplicate.fill)).toBe(true);
  });

  it("c1: the 2026-12-01 near-duplicate case: 'Kerstviering' vs 'Kerstviering groep 6' on one day, one without kid -> one item, nothing created, re-run adds none", async () => {
    const s = await setup();
    await seedDate(s, { title: "Kerstviering", start: "2026-12-18", allDay: true, kind: "event", kidId: null, notes: null });
    const before = await s.snapshot();
    const m = (id: string) => mail(id, [prop("date", "Kerstviering groep 6", { day: 18, month: 12 }, "Groep 6B", "event")], SENT);
    await s.runTriage([m("k1")]);
    expect(await openDup(s)).toHaveLength(1);
    const mid = await s.snapshot();
    expect(mid.dates).toHaveLength(before.dates.length);
    expect(mid.cards).toHaveLength(before.cards.length);
    await s.runTriage([m("k2")]);
    expect(await openDup(s)).toHaveLength(1);
    expect((await s.snapshot()).dates).toHaveLength(before.dates.length);
  });

  it("c5: existing all-day item and a new item with a time, same day, kid and title -> possible_duplicate item, nothing created", async () => {
    const s = await setup();
    await seedDate(s, { title: TOPO, start: DAY, allDay: true, kind: "test", kidId: s.k.loui, notes: null });
    const n = (await s.snapshot()).dates.length;
    await s.runTriage([mail("t1", [prop("test", TOPO, { ...D7, time: "19:00" }, "Groep 6B", undefined)], SENT)]);
    expect(await openDup(s)).toHaveLength(1);
    expect((await s.snapshot()).dates).toHaveLength(n);
  });

  it("c6: overlap 2 of 3 tokens (0.67, no containment) is a near-duplicate", async () => {
    const s = await setup();
    await seedDate(s, { title: "Topografie Europa landen", start: DAY, allDay: true, kind: "test", kidId: s.k.loui, notes: null });
    await s.runTriage([mail("o2", [prop("test", "Topografie Europa hoofdsteden", D7, "Groep 6B", undefined)], SENT)]);
    expect(await openDup(s)).toHaveLength(1);
    expect(await s.store.listDates()).toHaveLength(1);
  });

  it("c7: a test vs an event of similar title on the same day gives an item; a test vs a deadline gives none", async () => {
    const s = await setup();
    await seedDate(s, { title: "Werkstuk presentatie", start: DAY, allDay: true, kind: "event", kidId: s.k.loui, notes: null });
    await s.runTriage([mail("x1", [prop("test", "Werkstuk presentatie", D7, "Groep 6B", undefined)], SENT)]);
    expect(await openDup(s)).toHaveLength(1);

    const s2 = await setup();
    await seedDate(s2, { title: "Werkstuk inleveren", start: DAY, allDay: true, kind: "test", kidId: s2.k.loui, notes: null });
    await s2.runTriage([mail("x2", [prop("date", "Werkstuk inleveren", D7, "Groep 6B", "deadline")], SENT)]);
    expect(dup(await s2.store.listReviewItems())).toHaveLength(0);
    expect(titled(await s2.store.listDates(), "Werkstuk inleveren").map((d: any) => d.kind).sort()).toEqual(["deadline", "test"]);
  });
});

describe("HC-51 deciding a possible duplicate", () => {
  /** Existing test made by triage (with practice cards), then the same test without a kid and with a time. */
  async function triageThenDup() {
    const s = await setup();
    await s.runTriage([topo("a1", "Groep 6B")]);
    const ex = titled(await s.store.listDates(), TOPO)[0]!;
    const cards = cardsOf(await s.store.listCards(), ex.id);
    expect(cards.length, "triage made practice cards").toBeGreaterThan(0);
    await s.runTriage([mail("a2", [prop("test", TOPO, { ...D7, time: "19:00" }, undefined, undefined)], SENT)]);
    const [item] = await openDup(s);
    expect(item, "a possible_duplicate item exists").toBeTruthy();
    return { s, ex, cards, item: item! };
  }

  it("c8: Samenvoegen fills the missing time and source link, keeps non-empty values, no second Date, practice cards exactly once", async () => {
    const { s, ex, cards, item } = await triageThenDup();
    const links = (await s.store.sourceLinks("date", ex.id)).length;
    const res = await decide(s, item.id, "merge");
    expect(res.status).toBeLessThan(300);
    const dates = titled(await s.store.listDates(), TOPO);
    expect(dates).toHaveLength(1);
    expect(dates[0]!.id).toBe(ex.id);
    expect(dates[0]!.kid_id).toBe(s.k.loui);
    expect(dates[0]!.all_day).toBe(false);
    expect(Date.parse(dates[0]!.start)).toBe(Date.parse("2026-12-07T18:00:00Z"));
    expect((await s.store.sourceLinks("date", ex.id)).length).toBeGreaterThan(links);
    expect(cardsOf(await s.store.listCards(), ex.id)).toHaveLength(cards.length);
    expect(await openDup(s)).toHaveLength(0);
    const again = await decide(s, item.id, "merge");
    expect(again.status).toBeGreaterThanOrEqual(400); // a decided item cannot be decided twice
    expect(titled(await s.store.listDates(), TOPO)).toHaveLength(1);
  });

  it("c8: Samenvoegen fills an empty kid and keeps existing notes and an existing time", async () => {
    const s = await setup();
    const ex = await seedDate(s, { title: "Kerstviering", start: "2026-12-18T15:00:00Z", allDay: false, kind: "event", kidId: null, notes: "Neem een bord mee" });
    await s.runTriage([mail("f1", [prop("date", "Kerstviering groep 6", { day: 18, month: 12 }, "Groep 6B", "event")], SENT)]);
    const [item] = await openDup(s);
    expect(item).toBeTruthy();
    const entry = (await queue(s)).find((e) => e.id === item!.id);
    expect(entry.duplicate.fill).toContain("kind");
    expect((await decide(s, item!.id, "merge")).status).toBeLessThan(300);
    const dates = await s.store.listDates();
    expect(dates).toHaveLength(1);
    const d: any = dates[0]!;
    expect(d.id).toBe(ex.id);
    expect(d.kid_id).toBe(s.k.loui);
    expect(d.title).toBe("Kerstviering");
    expect(Date.parse(d.start)).toBe(Date.parse("2026-12-18T15:00:00Z"));
    expect(d.notes).toBe("Neem een bord mee");
  });

  it("c9: Apart houden creates the new item with its practice cards; re-running the same mail makes no further item", async () => {
    const { s, ex, item } = await triageThenDup();
    const res = await decide(s, item.id, "apart");
    expect(res.status).toBeLessThan(300);
    const dates = titled(await s.store.listDates(), TOPO);
    expect(dates).toHaveLength(2);
    const created = dates.find((d: any) => d.id !== ex.id)!;
    expect(created.kid_id).toBeNull();
    expect(cardsOf(await s.store.listCards(), created.id).length).toBeGreaterThan(0);
    const cards = (await s.store.listCards()).length;
    await s.runTriage([mail("a3", [prop("test", TOPO, { ...D7, time: "19:00" }, undefined, undefined)], SENT)]);
    expect(await openDup(s)).toHaveLength(0);
    expect(dup(await s.store.listReviewItems("open"))).toHaveLength(0);
    expect(titled(await s.store.listDates(), TOPO)).toHaveLength(2);
    expect((await s.store.listCards()).length).toBe(cards);
  });

  it("c10: re-running triage while the item is open makes no second item and no second proposal; ignoring does not decide", async () => {
    const { s, ex, item } = await triageThenDup();
    const all = (await s.store.listReviewItems()).length;
    await s.runTriage([mail("a4", [prop("test", TOPO, { ...D7, time: "19:00" }, undefined, undefined)], SENT)]);
    expect((await s.store.listReviewItems()).length).toBe(all);
    expect(await openDup(s)).toHaveLength(1);
    const discard = await s.me.post(`review/${item.id}/discard`, {});
    expect(discard.status).toBeGreaterThanOrEqual(400);
    expect(await openDup(s)).toHaveLength(1);
    expect(titled(await s.store.listDates(), TOPO)).toHaveLength(1);
    // after the decision, Samenvoegen then still has nothing to create
    expect((await decide(s, item.id, "merge")).status).toBeLessThan(300);
    expect(titled(await s.store.listDates(), TOPO)[0]!.id).toBe(ex.id);
  });

  it("c11: the run report counts possible duplicates separately from duplicates", async () => {
    const s = await setup();
    await s.runTriage([topo("r0", "Groep 6B")]);
    await s.runTriage([topo("r1", "Groep 6B")]); // exact duplicate
    const exact = await run(s);
    expect(num(findKey(exact, /^duplicates$/))).toBeGreaterThanOrEqual(1);
    expect(num(findKey(exact, /^possibleDuplicates$/))).toBe(0);
    await s.runTriage([mail("r2", [prop("test", TOPO, { ...D7, time: "19:00" }, undefined, undefined)], SENT)]);
    const near = await run(s);
    expect(num(findKey(near, /^possibleDuplicates$/))).toBe(1);
    expect(num(findKey(near, /^duplicates$/))).toBe(0);
    await s.runTriage([mail("r3", [prop("test", TOPO, { ...D7, time: "19:00" }, undefined, undefined)], SENT)]);
    expect(num(findKey(await run(s), /^possibleDuplicates$/))).toBe(0); // no second item, so nothing new to count
  });

  it("c12: Samenvoegen creates the missing practice cards of a test that has none, and adds none when they exist", async () => {
    const s = await setup();
    const ex = await seedDate(s, { title: TOPO, start: DAY, allDay: true, kind: "test", kidId: s.k.loui, notes: null });
    expect(cardsOf(await s.store.listCards(), ex.id)).toHaveLength(0);
    await s.runTriage([topo("p1", undefined)]);
    const [item] = await openDup(s);
    expect(item).toBeTruthy();
    const entry = (await queue(s)).find((e) => e.id === item!.id);
    expect(entry.duplicate.existing.hasPracticeCards).toBe(false);
    expect(entry.duplicate.fill).toContain("oefenkaarten");
    expect((await decide(s, item!.id, "merge")).status).toBeLessThan(300);
    const made = cardsOf(await s.store.listCards(), ex.id);
    expect(made.length).toBeGreaterThan(0);
    for (const c of made) expect(c.due! < DAY).toBe(true);
    expect(titled(await s.store.listDates(), TOPO)).toHaveLength(1);
  });

  it("c12: with practice cards already present, Samenvoegen adds none and the card does not offer them", async () => {
    const { s, ex, cards, item } = await triageThenDup();
    const entry = (await queue(s)).find((e) => e.id === item.id);
    expect(entry.duplicate.existing.hasPracticeCards).toBe(true);
    expect(entry.duplicate.fill).not.toContain("oefenkaarten");
    await decide(s, item.id, "merge");
    expect(cardsOf(await s.store.listCards(), ex.id)).toHaveLength(cards.length);
  });
});

describe("HC-52 group prefix", () => {
  const letter = (id: string, group: string) => mail(id, [prop("test", "Aardrijkskunde toets", { day: 10, month: 12 }, group, undefined)], SENT);

  it("c13: 'groep 6' with exactly one known 6x group resolves to it: kid Loui, cards for Loui, no unknown_group item", async () => {
    const s = await setup();
    await s.runTriage([letter("g1", "groep 6")]);
    const d = titled(await s.store.listDates(), "Aardrijkskunde toets");
    expect(d).toHaveLength(1);
    expect(d[0]!.kid_id).toBe(s.k.loui);
    for (const c of cardsOf(await s.store.listCards(), d[0]!.id)) expect(c.kid_id).toBe(s.k.loui);
    expect((await s.store.listReviewItems()).filter((r: any) => r.reason === "unknown_group")).toHaveLength(0);
  });

});

describe("HC-51/52 the 2026-12-01 incident", () => {
  it("c14: existing Topografie 'Groningen' for Loui, forwarded again with group 'groep 6' -> resolves to Loui and is silently de-duplicated", async () => {
    const s = await setup();
    const ex = await seedDate(s, { title: TOPO, start: DAY, allDay: true, kind: "test", kidId: s.k.loui, notes: null });
    const before = await s.snapshot();
    await s.runTriage([topo("i1", "groep 6")]);
    const after = await s.snapshot();
    expect(titled(after.dates, TOPO)).toHaveLength(1);
    expect(titled(after.dates, TOPO)[0]!.id).toBe(ex.id);
    expect(after.cards).toHaveLength(before.cards.length);
    expect(after.review).toHaveLength(before.review.length);
  });

  it("c14: the letter forwarded twice (copy 2 with group 'groep 6') creates no second Topografie or Engels item and no review item", async () => {
    const s = await setup();
    await s.runTriage([klassenbrief4()]);
    const before = await s.snapshot();
    const copy = klassenbrief4();
    copy.messageId = "klassenbrief-4-fwd";
    for (const it of copy.proposal.items) it.group = "groep 6";
    await s.runTriage([copy]);
    const after = await s.snapshot();
    expect(after.dates).toHaveLength(before.dates.length);
    expect(after.cards).toHaveLength(before.cards.length);
    expect(after.review).toHaveLength(before.review.length);
  });

  it("c14: copy 2 without any group -> no second item; one possible_duplicate item per near-match (Topografie and Engels)", async () => {
    const s = await setup();
    await s.runTriage([klassenbrief4()]);
    const before = await s.snapshot();
    const copy = klassenbrief4();
    copy.messageId = "klassenbrief-4-nogroup";
    for (const it of copy.proposal.items) delete (it as any).group;
    await s.runTriage([copy]);
    const after = await s.snapshot();
    expect(after.dates).toHaveLength(before.dates.length);
    expect(after.cards).toHaveLength(before.cards.length);
    const open = await openDup(s);
    expect(open.length).toBeGreaterThanOrEqual(2);
    const texts = JSON.stringify(await queue(s));
    expect(texts).toContain("Topografie Groningen");
    expect(texts).toContain("Engels song 5");
    expect(num(findKey(await run(s), /^possibleDuplicates$/))).toBe(open.length);
  });
});
