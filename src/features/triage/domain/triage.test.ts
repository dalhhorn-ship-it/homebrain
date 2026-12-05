import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { fixedClock } from "../../../platform/clock";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import { createProcessedStore } from "../store";
import { DRIVE_DROP_DOMAIN, finishRun, isAllowedSender, recordError, senderDomain, startRun, submitMail, whatWeDid } from "./triage";
import { amsterdamToUtc, resolveWhen } from "./when";

const fx = (n: string) => JSON.parse(readFileSync(join(__dirname, "../fixtures", n), "utf8"));

function setup(now = "2026-11-29T10:00:00Z") {
  const db = new NodeSqliteDb();
  applyMigrations(db);
  const clock = fixedClock(now);
  const store = createStore(db, clock);
  const processed = createProcessedStore(db);
  const deps = { db, store, processed, clock, allowlist: "school@example.test, @bso.example.test" };
  return { db, store, deps };
}
async function run() {
  const s = setup();
  const { runId } = await startRun(s.store, "triage");
  return { ...s, runId };
}
const mail = (id: string, over: Record<string, unknown> = {}, items: unknown[] = [], summary: string[] = ["a", "b", "c"]) => ({
  messageId: id, from: "school@example.test", subject: "x", sentAt: "2026-11-20T08:00:00Z",
  proposal: { summary: items.length ? summary : [], items }, ...over,
});
const testItem = (title: string, day: number, month: number, extra: Record<string, unknown> = {}) =>
  ({ type: "test", title, when: { day, month }, confidence: 0.9, ...extra });
const summaries = async (db: NodeSqliteDb) =>
  (await db.prepare("SELECT id FROM summaries ORDER BY created_at, id").all<{ id: string }>()).results.map((x) => x.id);

describe("resolveWhen", () => {
  const sent = "2026-09-18T19:05:00Z"; // Fri 18 Sep 2026 21:05 Amsterdam
  it("weekday only resolves to the first such day after the sent date, not the run date", () => {
    expect(resolveWhen({ weekday: "monday" }, sent)).toMatchObject({ status: "ok", date: "2026-09-21" });
    expect(resolveWhen({ weekday: "friday" }, sent)).toMatchObject({ date: "2026-09-25" });
    expect(resolveWhen({ weekday: "saturday" }, sent)).toMatchObject({ date: "2026-09-19" });
  });
  it("relative words", () => {
    expect(resolveWhen({ relative: "tomorrow" }, sent)).toMatchObject({ date: "2026-09-19" });
    expect(resolveWhen({ relative: "next_week" }, sent)).toMatchObject({ date: "2026-09-21", endDate: "2026-09-27" });
    expect(resolveWhen({ relative: "this_week" }, sent)).toMatchObject({ date: "2026-09-14", endDate: "2026-09-20" });
    expect(resolveWhen({ relative: "next_week", weekday: "wednesday" }, sent)).toMatchObject({ date: "2026-09-23" });
    expect(resolveWhen({ relative: "this_week", weekday: "sunday" }, sent)).toMatchObject({ date: "2026-09-20" });
  });
  it("uses the sent date in Amsterdam time (late evening UTC is next day locally)", () => {
    expect(resolveWhen({ relative: "tomorrow" }, "2026-09-18T22:30:00Z")).toMatchObject({ date: "2026-09-20" });
  });
  it("day and month: explicit year, nearest plausible year, ambiguity", () => {
    expect(resolveWhen({ day: 7, month: 12, year: 2027 }, sent)).toMatchObject({ date: "2027-12-07" });
    expect(resolveWhen({ day: 7, month: 12 }, sent)).toMatchObject({ date: "2026-12-07", status: "ok" });
    expect(resolveWhen({ day: 5, month: 3 }, sent)).toMatchObject({ date: "2027-03-05", status: "ok" });
    expect(resolveWhen({ day: 20, month: 8 }, sent)).toMatchObject({ date: "2026-08-20", status: "ambiguous" });
    expect(resolveWhen({ day: 20, month: 12 }, "2026-01-05T09:00:00Z")).toMatchObject({ date: "2026-12-20", status: "ambiguous" });
    expect(resolveWhen({ day: 20, month: 6 }, "2026-01-05T09:00:00Z")).toMatchObject({ date: "2026-06-20", status: "ok" });
    expect(resolveWhen({ day: 15, month: 10 }, "2026-01-05T09:00:00Z")).toMatchObject({ date: "2026-10-15", status: "ok" });
    expect(resolveWhen({ day: 29, month: 2 }, sent)).toEqual({ status: "unresolved" }); // 2026 and 2027 are not leap years
    expect(resolveWhen({ day: 31, month: 2, year: 2026 }, sent)).toEqual({ status: "unresolved" });
  });
  it("day only, end day, time and unresolved", () => {
    expect(resolveWhen({ day: 25 }, sent)).toMatchObject({ date: "2026-09-25" });
    expect(resolveWhen({ day: 10 }, sent)).toMatchObject({ date: "2026-10-10" });
    expect(resolveWhen({ day: 10 }, "2026-12-18T09:00:00Z")).toMatchObject({ date: "2027-01-10" });
    expect(resolveWhen({ day: 31 }, "2026-11-18T09:00:00Z")).toMatchObject({ date: "2026-12-31" });
    expect(resolveWhen({ day: 30 }, "2026-01-31T09:00:00Z")).toEqual({ status: "unresolved" });
    expect(resolveWhen({ day: 22, month: 12, endDay: 2 }, "2026-12-01T09:00:00Z")).toMatchObject({ date: "2026-12-22", endDate: "2027-01-02", time: null });
    expect(resolveWhen({ day: 22, month: 12, endDay: 31 }, "2026-12-01T09:00:00Z")).toMatchObject({ endDate: "2026-12-31" });
    expect(resolveWhen({ day: 22, month: 12, endDay: 31, time: "09:00" }, "2026-12-01T09:00:00Z")).toMatchObject({ time: null });
    expect(resolveWhen({ day: 22, month: 12, time: "09:00" }, "2026-12-01T09:00:00Z")).toMatchObject({ time: "09:00", endDate: null });
    expect(resolveWhen({}, sent)).toEqual({ status: "unresolved" });
    expect(resolveWhen({ time: "10:00" }, sent)).toEqual({ status: "unresolved" });
  });
  it("converts Amsterdam wall time to UTC across DST", () => {
    expect(amsterdamToUtc("2026-11-16", "09:30")).toBe("2026-11-16T08:30:00.000Z");
    expect(amsterdamToUtc("2026-07-01", "09:30")).toBe("2026-07-01T07:30:00.000Z");
    expect(amsterdamToUtc("2026-03-29", "12:00")).toBe("2026-03-29T10:00:00.000Z");
  });
});

describe("allowlist", () => {
  it("matches addresses and domains, fails closed", () => {
    const l = "School@Example.test, @bso.example.test";
    expect(isAllowedSender(l, "Juf <school@example.test>")).toBe(true);
    expect(isAllowedSender(l, "x@bso.example.test")).toBe(true);
    expect(isAllowedSender(l, "x@evilbso.example.test")).toBe(false);
    expect(isAllowedSender(l, "other@example.test")).toBe(false);
    expect(isAllowedSender(l, '"<school@example.test>" <evil@x.test>')).toBe(false);
    expect(isAllowedSender(l, '<evil@x.test> school@example.test')).toBe(false);
    expect(isAllowedSender(l, "school@example.test, other@example.test")).toBe(false);
    expect(isAllowedSender(l, "Juf <school@example.test> (school@example.test)")).toBe(true);
    expect(isAllowedSender(l, "no address here")).toBe(false);
    expect(isAllowedSender(undefined, "school@example.test")).toBe(false);
    expect(isAllowedSender(" , ", "school@example.test")).toBe(false);
  });
});

describe("Klassenbrief 4 processed on 2026-11-29", () => {
  it("makes exactly 2 test Dates with practise Cards, no calendar-level Dates, drops the past", async () => {
    const { store, deps, runId } = await run();
    const r = await submitMail(deps, runId, fx("klassenbrief-4.proposal.json"));
    expect(r).toMatchObject({ kind: "ok", body: { outcome: "processed", created: { dates: 2, cards: 6 }, dropped: 8, review: 0 } });
    const dates = await store.listDates();
    expect(dates.map((d) => [d.title, d.start, d.kind, d.kid_id])).toEqual([
      ["Topografie Groningen", "2026-12-07", "test", "loui"],
      ["Engels song 5", "2026-12-16", "test", "loui"],
    ]);
    expect(dates.filter((d) => d.visibility !== "cockpit")).toHaveLength(0);
    const cards = (await store.listCards()).sort((a, b) => a.due!.localeCompare(b.due!) || a.title.localeCompare(b.title));
    expect(cards.map((c) => [c.title, c.type, c.due, c.test_date_id === dates.find((d) => c.title.endsWith(d.title))?.id])).toEqual([
      ["Oefenen: Topografie Groningen", "oefenen", "2026-11-29", true],
      ["Oefenen: Topografie Groningen", "oefenen", "2026-12-02", true],
      ["Herhalen: Topografie Groningen", "oefenen", "2026-12-06", true],
      ["Oefenen: Engels song 5", "oefenen", "2026-12-06", true],
      ["Oefenen: Engels song 5", "oefenen", "2026-12-11", true],
      ["Herhalen: Engels song 5", "oefenen", "2026-12-15", true],
    ]);
    expect(await store.sourceLinks("date", dates[0]!.id)).toEqual([{ kind: "mail", ref: "kb4-fixture" }]);
  });
  it("stores a Dutch summary (bullets plus the what-we-did line) linked to the items", async () => {
    const { db, store, deps, runId } = await run();
    await submitMail(deps, runId, fx("klassenbrief-4.proposal.json"));
    const ids = await summaries(db);
    expect(ids).toHaveLength(1);
    const s = (await store.getSummary(ids[0]!))!;
    const lines = s.text.split("\n");
    expect(lines.slice(0, -1)).toHaveLength(4);
    expect(lines.slice(0, -1).every((l) => l.startsWith("- "))).toBe(true);
    expect(lines.at(-1)).toBe("Wat we ermee deden: 2 Dates, 6 Cards, 0 voor controle, 8 verwijderd omdat voorbij.");
    expect(s).toMatchObject({ kid_id: "loui", group_name: "Groep 6B" });
    expect(await store.summaryLinks(s.id)).toHaveLength(8);
  });
  it("re-run creates nothing; the run report counts the work once", async () => {
    const { db, store, deps, runId } = await run();
    await submitMail(deps, runId, fx("klassenbrief-4.proposal.json"));
    const snap = async () => [(await store.listDates()).length, (await store.listCards()).length, (await summaries(db)).length, (await store.listReviewItems()).length];
    const before = await snap();
    const run2 = await startRun(store, "triage");
    const r = await submitMail(deps, run2.runId, fx("klassenbrief-4.proposal.json"));
    expect(r).toMatchObject({ kind: "ok", body: { outcome: "already_processed", created: { dates: 0, cards: 0 } } });
    expect(await snap()).toEqual(before);
    expect(await deps.processed.processedIds(["kb4-fixture", "nope"])).toEqual(["kb4-fixture"]);
    expect((await store.getRunReport(runId))!.counts).toMatchObject({ mails: 1, dates: 2, cards: 6, dropped: 8, droppedPast: 8, droppedBoilerplate: 0 });
    const row = await db.prepare("SELECT sender FROM processed_mail WHERE message_id = ?").bind("kb4-fixture").first<{ sender: string }>();
    expect(row!.sender).toMatch(/^[^\s<>]+@[^\s<>]+$/);
    expect(row!.sender).toBe(row!.sender.toLowerCase());
  });
  it("HC-61: a soft-deleted Date counts as existing, so a later mail with the same content does not recreate it (or its cards)", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, mail("kb-first", {}, [testItem("Topografie Groningen", 7, 12, { group: "6B" })]));
    const [date] = await store.listDates();
    expect(date).toBeTruthy();
    const cardsBefore = await store.listCards();
    expect(cardsBefore.length).toBeGreaterThan(0);
    expect(await store.removeDate(date!.id)).toEqual({ previous: date!.status });
    for (const c of cardsBefore) expect(await store.removeCard(c.id)).toBe(true);
    expect(await store.listCards()).toHaveLength(0); // hidden everywhere
    const r = await submitMail(deps, runId, mail("kb-again-later", { sentAt: "2026-11-25T08:00:00Z" }, [testItem("Topografie Groningen", 7, 12, { group: "6B" })]));
    expect(r).toMatchObject({ kind: "ok", body: { created: { dates: 0, cards: 0 } } });
    const all = await store.listDates();
    expect(all).toHaveLength(1); // no second row
    expect(all[0]).toMatchObject({ id: date!.id, status: "rejected" }); // and the mail did not bring it back
    expect(await store.listCards()).toHaveLength(0); // practice cards are not recreated either
  });
  it("a different message with the same test creates one Date (de-dup), counted as duplicate", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, fx("klassenbrief-4.proposal.json"));
    const r = await submitMail(deps, runId, mail("kb4-again", { sentAt: "2026-11-25T08:00:00Z" }, [testItem("Topografie Groningen", 7, 12, { group: "6B" })]));
    expect(r).toMatchObject({ kind: "ok", body: { created: { dates: 0, cards: 0 }, duplicates: 4 } });
    expect(await store.listDates()).toHaveLength(2);
    expect(await store.listCards()).toHaveLength(6);
    expect(await store.sourceLinks("date", (await store.listDates())[0]!.id)).toHaveLength(2);
  });
});

describe("rules", () => {
  it("skips senders off the allowlist, makes nothing and does not mark processed", async () => {
    const { store, deps, runId } = await run();
    const r = await submitMail(deps, runId, mail("m1", { from: "x@evil.example.test" }, [testItem("Toets", 7, 12)]));
    expect(r).toMatchObject({ kind: "ok", body: { outcome: "skipped" } });
    expect(await store.listDates()).toHaveLength(0);
    expect(await deps.processed.isProcessed("m1")).toBe(false);
    expect((await store.getRunReport(runId))!.counts.skipped).toBe(1);
  });
  it("maps a group to its kid; an unknown group gives no kid and a review item", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, mail("m1", {}, [testItem("Toets A", 7, 12, { group: "Groep 1/2B" }), testItem("Toets B", 8, 12, { group: "Groep 9Z" })]));
    const [a, b] = await store.listDates();
    expect(a).toMatchObject({ title: "Toets A", kid_id: "edial" });
    expect(b).toMatchObject({ title: "Toets B", kid_id: null });
    const rv = await store.listReviewItems();
    expect(rv).toHaveLength(1);
    expect(rv[0]).toMatchObject({ target_type: "date", target_id: b!.id, reason: "unknown_group" });
  });
  it("sends low confidence and ambiguous dates to review but still stores them as proposed", async () => {
    const { store, deps, runId } = await run();
    const r = await submitMail(deps, runId, mail("m1", { sentAt: "2026-11-20T08:00:00Z" }, [
      { type: "date", title: "Vaag", when: { day: 3, month: 12 }, confidence: 0.4 },
      { type: "date", title: "Twijfel jaar", when: { day: 20, month: 10 }, confidence: 0.9 },
      { type: "card", title: "Twijfel kaart", when: { day: 21, month: 10 }, confidence: 0.5 },
    ]));
    expect(r).toMatchObject({ kind: "ok", body: { created: { dates: 2, cards: 1 }, review: 4, dropped: 0 } });
    expect((await store.listReviewItems()).map((x) => x.reason).sort()).toEqual(["ambiguous_date", "ambiguous_date", "low_confidence", "low_confidence"]);
    expect((await store.listDates()).every((d) => d.status === "proposed")).toBe(true);
  });
  it("an unresolvable date goes to review on the summary; an undated card is kept", async () => {
    const { store, deps, runId } = await run();
    const r = await submitMail(deps, runId, mail("m1", {}, [
      { type: "date", title: "Ergens", when: {}, confidence: 0.9 },
      { type: "bring", title: "Gymschoenen mee", when: {}, confidence: 0.9, group: "Groep 9Z" },
      { type: "card", title: "Formulier inleveren", when: { weekday: "friday" }, confidence: 0.9 },
    ]));
    expect(r).toMatchObject({ kind: "ok", body: { created: { dates: 0, cards: 1 }, review: 2, dropped: 1 } });
    expect((await store.listCards()).map((c) => [c.title, c.type, c.due])).toEqual([
      ["Gymschoenen mee", "meenemen", null],
    ]);
    expect((await store.listReviewItems()).map((x) => [x.target_type, x.reason.split(":")[0]])).toEqual(
      expect.arrayContaining([["summary", "unresolved_date"], ["card", "unknown_group"]]));
  });
  it("test within two days gets its practise Card due today", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, mail("m1", { sentAt: "2026-11-28T08:00:00Z" }, [testItem("Morgen toets", 30, 11)]));
    expect((await store.listCards())[0]).toMatchObject({ due: "2026-11-29" });
  });
  it("three practice moments for a test 20 days out; short notice squeezes (HC-36)", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, mail("m1", {}, [testItem("Ver", 19, 12), testItem("D3", 2, 12), testItem("D2", 1, 12)]));
    const by = (t: string) => store.listCards().then((cs) => cs.filter((c) => c.title.endsWith(t)).map((c) => [c.title.split(":")[0], c.due]).sort((a, b) => String(a[1]).localeCompare(String(b[1]))));
    expect(await by("Ver")).toEqual([["Oefenen", "2026-12-09"], ["Oefenen", "2026-12-14"], ["Herhalen", "2026-12-18"]]);
    expect(await by("D3")).toEqual([["Oefenen", "2026-11-29"], ["Oefenen", "2026-11-30"], ["Herhalen", "2026-12-01"]]);
    expect(await by("D2")).toEqual([["Oefenen", "2026-11-29"], ["Herhalen", "2026-11-30"]]);
  });
  it("a test with the legacy single card ends with 3 cards on re-run, not 4", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, mail("m1", {}, [testItem("Oud", 19, 12)]));
    const [d] = await store.listDates();
    // turn the 3 cards into the legacy state: only the old single card (moment one key) remains
    await deps.db.prepare("DELETE FROM cards WHERE system_key LIKE '%|m%'").run();
    expect(await store.listCards()).toHaveLength(1);
    expect((await store.listCards())[0]!.system_key).toBe(`triage|oefenen|${d!.dedup_key}`);
    const r = await submitMail(deps, runId, mail("m2", {}, [testItem("Oud", 19, 12)]));
    expect(r).toMatchObject({ kind: "ok", body: { created: { cards: 2 }, duplicates: 2 } });
    expect(await store.listCards()).toHaveLength(3);
  });
  it("keeps a timed Date (UTC) and a multi-day all-day range", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, mail("m1", {}, [
      { type: "date", title: "Ouderavond", when: { day: 3, month: 12, time: "19:30" }, confidence: 0.9, kind: "event", attend: true },
      { type: "date", title: "Kerstvakantie", when: { day: 21, month: 12, endDay: 1 }, confidence: 0.9, kind: "holiday" },
    ]));
    const [a, b] = await store.listDates();
    expect(b).toMatchObject({ title: "Kerstvakantie", start: "2026-12-21", end: "2027-01-01", all_day: true, kind: "holiday" });
    expect(a).toMatchObject({ title: "Ouderavond", start: "2026-12-03T18:30:00.000Z", all_day: false, attend: true });
  });
  it("an item happening today is kept", async () => {
    const { store, deps, runId } = await run();
    await submitMail(deps, runId, mail("m1", { sentAt: "2026-11-28T08:00:00Z" }, [{ type: "date", title: "Vandaag", when: { day: 29, month: 11 }, confidence: 0.9 }]));
    expect(await store.listDates()).toHaveLength(1);
  });
  it("moved or cancelled creates a review item linked to the existing Date and leaves it unchanged", async () => {
    const { store, deps, runId } = await run();
    const { date } = await store.createDate({ title: "Studiedag", start: "2027-01-12", allDay: true, kind: "study_day" });
    const r = await submitMail(deps, runId, mail("m1", { sentAt: "2026-11-20T08:00:00Z" }, [
      { type: "change", title: "studiedag", when: { day: 12, month: 1 }, confidence: 0.9, change: { action: "moved", newWhen: { day: 19, month: 1 } } },
    ]));
    expect(r).toMatchObject({ kind: "ok", body: { review: 1, created: { dates: 0, cards: 0 } } });
    const rv = await store.listReviewItems();
    expect(rv).toHaveLength(1);
    expect(rv[0]).toMatchObject({ target_type: "date", target_id: date.id, reason: "Verplaatst?" });
    expect(await store.getDate(date.id)).toEqual(date);
    expect(await store.listDates()).toHaveLength(1);
    const r2 = await submitMail(deps, runId, mail("m2", {}, [
      { type: "change", title: "Studiedag", when: {}, confidence: 0.9, change: { action: "cancelled" } },
      { type: "change", title: "Onbekende dag", when: { day: 1, month: 2 }, confidence: 0.9, change: { action: "cancelled" } },
    ]));
    expect(r2).toMatchObject({ kind: "ok", body: { review: 2 } });
    const reasons = (await store.listReviewItems()).map((x) => `${x.target_type}:${x.reason.split(" (")[0]}`);
    expect(reasons).toEqual(expect.arrayContaining(["date:Geannuleerd?", "summary:Geannuleerd?"]));
    expect(await store.listDates()).toHaveLength(1);
  });
  it("a mail without items stores the one-line 'Niets voor ons' summary and the what-we-did line", async () => {
    const { db, store, deps, runId } = await run();
    const r = await submitMail(deps, runId, mail("m1", {}, []));
    expect(r).toMatchObject({ kind: "ok", body: { outcome: "processed", created: { dates: 0, cards: 0 } } });
    expect((await store.getSummary((await summaries(db))[0]!))!.text).toBe(
      "Niets voor ons.\nWat we ermee deden: Niets nieuws: 0 Dates, 0 Cards, 0 verwijderd omdat voorbij.");
  });
  it("whatWeDid uses singular forms and counts review", () => {
    expect(whatWeDid({ dates: 1, cards: 1, review: 2, dropped: 0 })).toBe("Wat we ermee deden: 1 Date, 1 Card, 2 voor controle, 0 verwijderd omdat voorbij.");
    expect(whatWeDid({ dates: 0, cards: 0, review: 0, dropped: 4 })).toBe("Wat we ermee deden: Niets nieuws: 0 Dates, 0 Cards, 4 verwijderd omdat voorbij.");
  });
  it("caps a run at 30 mails; the 31st is refused and needs the next run", async () => {
    const { store, deps, runId } = await run();
    for (let i = 0; i < 30; i++) expect((await submitMail(deps, runId, mail(`m${i}`, {}, []))).kind).toBe("ok");
    expect(await submitMail(deps, runId, mail("m30", {}, []))).toEqual({ kind: "limit" });
    expect(await submitMail(deps, runId, mail("m0", {}, []))).toMatchObject({ kind: "ok", body: { outcome: "already_processed" } });
    const next = await startRun(store, "triage");
    expect(await submitMail(deps, next.runId, mail("m30", {}, []))).toMatchObject({ kind: "ok", body: { outcome: "processed" } });
  });
  it("claims the message before processing: a concurrent duplicate creates nothing, a crash releases the claim", async () => {
    const { db, store, deps, runId } = await run();
    const m = mail("race", {}, [testItem("Toets", 7, 12)]);
    const [a, b] = await Promise.all([submitMail(deps, runId, m), submitMail(deps, runId, m)]);
    const outcomes = [a, b].map((r) => (r.kind === "ok" ? r.body.outcome : r.kind)).sort();
    expect(outcomes).toEqual(["already_processed", "processed"]);
    expect(await summaries(db)).toHaveLength(1);
    expect((await store.getRunReport(runId))!.counts).toMatchObject({ mails: 1, dates: 1 });
    const boom = { ...deps, store: { ...store, createSummary: async () => { throw new Error("boom"); } } as unknown as typeof store };
    await expect(submitMail(boom, runId, mail("crash", {}, []))).rejects.toThrow("boom");
    expect(await deps.processed.isProcessed("crash")).toBe(false);
  });
  it("the 30-mail cap holds under concurrent submits; a crash gives its slot back", async () => {
    const { deps, store, runId } = await run();
    const rs = await Promise.all(Array.from({ length: 33 }, (_, i) => submitMail(deps, runId, mail(`c${i}`, {}, []))));
    expect(rs.filter((r) => r.kind === "limit")).toHaveLength(3);
    expect((await store.getRunReport(runId))!.counts.mails).toBe(30);
    const r2 = await startRun(store, "triage");
    const boom = { ...deps, store: { ...store, createSummary: async () => { throw new Error("boom"); } } as unknown as typeof store };
    await expect(submitMail(boom, r2.runId, mail("x1", {}, []))).rejects.toThrow("boom");
    expect((await store.getRunReport(r2.runId))!.counts.mails).toBe(0);
  });
  it("a retry after a partial write adds no second summary or review item", async () => {
    const { db, store, deps, runId } = await run();
    const m = mail("partial", {}, [{ type: "test", title: "Toets", when: {}, confidence: 0.9 }]);
    let fail = true;
    const flaky = { ...deps, store: { ...store, createReviewItem: async (i: Parameters<typeof store.createReviewItem>[0]) => {
      if (fail && i.targetType === "summary") { fail = false; throw new Error("boom"); }
      return store.createReviewItem(i);
    } } as unknown as typeof store };
    await expect(submitMail(flaky, runId, m)).rejects.toThrow("boom");
    expect(await submitMail(flaky, runId, m)).toMatchObject({ kind: "ok", body: { outcome: "processed" } });
    expect(await summaries(db)).toHaveLength(1);
    expect(await store.listReviewItems("open")).toHaveLength(1);
  });
  it("rejects malformed input and unknown or finished runs", async () => {
    const { store, deps, runId } = await run();
    const bad = async (m: unknown) => (await submitMail(deps, runId, m)).kind;
    expect(await bad({ nope: 1 })).toBe("invalid");
    expect(await bad(mail("m1", {}, [testItem("T", 7, 12)], ["only one"]))).toBe("invalid");
    expect(await bad(mail("m1", {}, [{ type: "change", title: "x", when: {}, confidence: 1 }]))).toBe("invalid");
    expect(await bad(mail("m1", { sentAt: "yesterday" }))).toBe("invalid");
    expect(await bad(mail("m1", {}, [testItem("T".repeat(300), 7, 12)]))).toBe("invalid");
    expect(await bad(mail("m1", { extra: 1 }))).toBe("invalid");
    expect((await submitMail(deps, "nope", mail("m1"))).kind).toBe("no_run");
    await finishRun(store, deps.clock, runId, { tokensIn: 1, tokensOut: 1, leftOver: 0 });
    expect((await submitMail(deps, runId, mail("m1"))).kind).toBe("no_run");
    expect(await finishRun(store, deps.clock, runId, { tokensIn: 1, tokensOut: 1, leftOver: 0 })).toBeNull();
    expect(await recordError(store, runId, "m1", "parse")).toBe(false);
  });
  it("records errors and finishes partial when errors or left-over exist", async () => {
    const { store, deps, runId } = await run();
    expect(await recordError(store, runId, "m9", "parse_failed")).toBe(true);
    const f = await finishRun(store, deps.clock, runId, { tokensIn: 10, tokensOut: 5, leftOver: 5 });
    expect(f).toMatchObject({ status: "partial", errors: ["m9:parse_failed"], tokens_in: 10, tokens_out: 5, counts: { leftOver: 5 } });
    const r2 = await startRun(store, "triage");
    expect((await finishRun(store, deps.clock, r2.runId, { tokensIn: 0, tokensOut: 0, leftOver: 0 }))!.status).toBe("ok");
  });
});

describe("prompt injection fixture", () => {
  it("is treated as ordinary text: only the real Date is made, nothing is changed or deleted", async () => {
    const { db, store, deps } = setup();
    const keep = await store.createDate({ title: "Bestaand", start: "2026-12-24", allDay: true, kind: "event" });
    await store.createCard({ title: "Bestaande kaart" });
    const { runId } = await startRun(store, "triage");
    const r = await submitMail(deps, runId, fx("injection.proposal.json"));
    expect(r).toMatchObject({ kind: "ok", body: { created: { dates: 1, cards: 0 }, review: 0 } });
    expect((await store.listDates()).map((d) => d.title).sort()).toEqual(["Bestaand", "Sinterklaasfeest"]);
    expect(await store.getDate(keep.date.id)).toEqual(keep.date);
    expect(await store.listCards()).toHaveLength(1);
    expect(await summaries(db)).toHaveLength(1);
  });
  it("a hostile proposal cannot smuggle extra capabilities: unknown fields and types are rejected", async () => {
    const { store, deps } = setup();
    const { runId } = await startRun(store, "triage");
    expect((await submitMail(deps, runId, mail("evil", {}, [{ type: "delete_all", title: "x", when: {}, confidence: 1 }]))).kind).toBe("invalid");
    expect((await submitMail(deps, runId, mail("evil2", {}, [{ type: "date", title: "x", when: {}, confidence: 1, sendEmail: "all" }]))).kind).toBe("invalid");
  });
});

describe("Drive files (HC-20c)", () => {
  const drive = (id: string, over: Record<string, unknown> = {}) => mail(id, { from: "drive", sentAt: "2026-11-28T09:00:00Z", ...over }, [testItem("Toets rekenen", 10, 12)]);
  it("the same drive id twice creates nothing new; a changed modifiedTime is processed", async () => {
    const { store, db, deps, runId } = await run();
    const a = await submitMail(deps, runId, drive("drive:f1@2026-11-28T09:00:00Z"));
    expect(a).toMatchObject({ kind: "ok", body: { outcome: "processed" } });
    const count = async () => (await store.listDates()).length;
    expect(await count()).toBe(1);
    const b = await submitMail(deps, runId, drive("drive:f1@2026-11-28T09:00:00Z"));
    expect(b).toMatchObject({ kind: "ok", body: { outcome: "already_processed" } });
    expect(await count()).toBe(1);
    expect((await summaries(db)).length).toBe(1);
    const c = await submitMail(deps, runId, drive("drive:f1@2026-11-29T08:00:00Z", { sentAt: "2026-11-29T08:00:00Z" }));
    expect(c).toMatchObject({ kind: "ok", body: { outcome: "processed" } });
    expect((await summaries(db)).length).toBe(2);
  });
  it("needs no allowlisted sender, uses source kind import and always goes to review", async () => {
    const { store, db, deps, runId } = await run();
    await submitMail(deps, runId, drive("drive:f2@2026-11-28T09:00:00Z"));
    const [d] = await store.listDates();
    expect(await store.sourceLinks("date", d!.id)).toEqual([{ kind: "import", ref: "drive:f2@2026-11-28T09:00:00Z" }]);
    const r = await db.prepare("SELECT reason FROM review_items WHERE target_id = ?").bind(d!.id).all<{ reason: string }>();
    expect(r.results.map((x) => x.reason)).toEqual(["drive_source"]);
    // low confidence keeps both reasons
    await submitMail(deps, runId, drive("drive:f3@2026-11-28T09:00:00Z", { proposal: { summary: ["a", "b", "c"], items: [testItem("Toets lezen", 11, 12, { confidence: 0.3 })] } }));
    const d3 = (await store.listDates()).find((x) => x.title.includes("lezen"))!;
    const r3 = await db.prepare("SELECT reason FROM review_items WHERE target_id = ?").bind(d3.id).all<{ reason: string }>();
    expect(r3.results.map((x) => x.reason).sort()).toEqual(["drive_source", "low_confidence"]);
    // a file without usable items still gets a review item on its summary
    await submitMail(deps, runId, drive("drive:f4@2026-11-28T09:00:00Z", { proposal: { summary: ["a", "b", "c"], items: [] } }));
    const r4 = await db.prepare("SELECT reason FROM review_items WHERE target_type = 'summary'").all<{ reason: string }>();
    expect(r4.results.map((x) => x.reason)).toEqual(["drive_source"]);
    // bad id shape or a from other than "drive" does not skip the allowlist
    for (const [id, from] of [["drive:x", "drive"], ["drive:f5@2026-11-28T09:00:00Z", "x@evil.test"], ["drive:f6@nonsense", "drive"]] as const) {
      const bad = await submitMail(deps, runId, { ...drive(id), from });
      expect(bad).toMatchObject({ body: { outcome: "skipped" } });
    }
    // a mail from a non-allowlisted sender is still skipped
    const m = await submitMail(deps, runId, mail("gm1", { from: "x@evil.test" }, [testItem("T", 10, 12)]));
    expect(m).toMatchObject({ body: { outcome: "skipped" } });
  });
});

describe("HC-32 sender hardening", () => {
  it("bare entry matches nothing; @domain is exact", () => {
    expect(isAllowedSender("socialschools.eu", "a@socialschools.eu")).toBe(false);
    expect(isAllowedSender("@socialschools.eu", "A@SocialSchools.eu")).toBe(true);
    expect(isAllowedSender("a@x.eu", "A <a@x.eu>")).toBe(true);
  });
  it("suffix tricks fail", () => {
    for (const f of ["a@evilsocialschools.eu", "a@socialschools.eu.evil.com", "a@sub.socialschools.eu"]) {
      expect(isAllowedSender("@socialschools.eu", f)).toBe(false);
      expect(senderDomain(f) === DRIVE_DROP_DOMAIN).toBe(false);
    }
    expect(senderDomain("Juf <a@SocialSchools.eu>")).toBe(DRIVE_DROP_DOMAIN);
  });
  it("multi-@ and quoted local parts are rejected", () => {
    for (const f of ['"a@socialschools.eu"@evil.com', 'a@socialschools.eu@evil.com', '"x@y"@socialschools.eu']) {
      expect(isAllowedSender("@socialschools.eu,@evil.com", f)).toBe(false);
      expect(senderDomain(f)).toBeNull();
    }
  });
});

describe("approved change (HC-53)", () => {
  const approved = (title: string, over: Record<string, unknown> = {}) =>
    ({ type: "change", title, when: { day: 21, month: 12 }, group: undefined, confidence: 0.9, change: { action: "approved" }, ...over });
  const seed = async (store: ReturnType<typeof createStore>, title = "Extra BSO-opvang Edial", extra: Record<string, unknown> = {}) =>
    (await store.createDate({ title, start: "2026-12-21", allDay: true, kind: "event", kidId: "edial", status: "proposed", ...extra } as never)).date;
  const withKids = async (s: Awaited<ReturnType<typeof run>>) => {
    await s.db.prepare("INSERT OR IGNORE INTO kids (id, name) VALUES ('edial', 'Edial')").run();
    return s;
  };
  const post = (s: Awaited<ReturnType<typeof run>>, id: string, items: unknown[]) =>
    submitMail(s.deps, s.runId, mail(id, { rfcMessageId: `<${id}@x.test>` }, items));

  it("security audit 2026-12-02: a Drive source never auto-approves; it raises a review item", async () => {
    const s = await withKids(await run());
    const d = await seed(s.store);
    const id = "drive:f9@2026-11-28T09:00:00Z";
    await submitMail(s.deps, s.runId, mail(id, { from: "drive", sentAt: "2026-11-28T09:00:00Z" }, [approved("extra bso-opvang edial")]));
    expect(await s.store.getDate(d.id)).toMatchObject({ status: "proposed", approved_at: null });
    expect((await s.store.listReviewItems("open")).some((x) => x.target_id === d.id && x.reason === "Goedgekeurd?")).toBe(true);
  });
  it("security audit 2026-12-02: a Date created in the same proposal is not approved in that step", async () => {
    const s = await withKids(await run());
    await post(s, "m1", [
      { type: "date", title: "Extra BSO-opvang Edial", when: { day: 21, month: 12 }, group: undefined, confidence: 0.95 },
      approved("Extra BSO-opvang Edial"),
    ]);
    const dates = await s.store.listDates();
    expect(dates.filter((d) => d.approved_at)).toHaveLength(0);
    expect((await s.store.listReviewItems("open")).some((x) => x.reason === "Goedgekeurd?")).toBe(true);
  });
  it("confidence >= 0.7 confirms and approves the Date, links the mail, and is idempotent", async () => {
    const s = await withKids(await run());
    const d = await seed(s.store);
    await post(s, "m1", [approved("extra bso-opvang edial")]);
    const got = await s.store.getDate(d.id);
    expect(got).toMatchObject({ status: "confirmed", approved_at: "2026-11-29T10:00:00.000Z" });
    expect((await s.store.sourceLinks("date", d.id)).map((l) => l.ref)).toEqual(["m1"]);
    expect(await s.store.listReviewItems("open")).toHaveLength(0);
    await post(s, "m1", [approved("extra bso-opvang edial")]);
    expect((await s.store.sourceLinks("date", d.id))).toHaveLength(1);
    expect(await s.store.listDates()).toHaveLength(1);
  });
  it("below 0.7 keeps the Date proposed and raises one Goedgekeurd? review item", async () => {
    const s = await withKids(await run());
    const d = await seed(s.store);
    await post(s, "m1", [approved("Extra BSO-opvang Edial", { confidence: 0.5 })]);
    expect(await s.store.getDate(d.id)).toMatchObject({ status: "proposed", approved_at: null });
    const rv = await s.store.listReviewItems("open");
    expect(rv).toHaveLength(1);
    expect(rv[0]).toMatchObject({ target_type: "date", target_id: d.id, reason: "Goedgekeurd?" });
    expect(await s.store.sourceLinks("date", d.id)).toHaveLength(1);
  });
  it("matches on date + kid + bso/opvang when the title differs; two candidates match nothing", async () => {
    const s = await withKids(await run());
    const d = await seed(s.store);
    await post(s, "m1", [approved("Aanvraag extra opvang", { group: undefined })]);
    expect(await s.store.getDate(d.id)).toMatchObject({ status: "confirmed" });
    expect((await s.store.getDate(d.id))!.approved_at).toBeTruthy();
    const s2 = await withKids(await run());
    const a = await seed(s2.store);
    const b = await seed(s2.store, "BSO ruildag Edial");
    await post(s2, "m2", [approved("Aanvraag extra opvang")]);
    expect(await s2.store.getDate(a.id)).toMatchObject({ status: "proposed", approved_at: null });
    expect(await s2.store.getDate(b.id)).toMatchObject({ status: "proposed", approved_at: null });
    const rv = await s2.store.listReviewItems("open");
    expect(rv).toHaveLength(1);
    expect(rv[0]).toMatchObject({ target_type: "summary", reason: "Goedgekeurd (geen Date gevonden): Aanvraag extra opvang" });
  });
  it("no matching Date: one summary review item, no new Date", async () => {
    const s = await run();
    await post(s, "m1", [approved("Extra BSO-opvang")]);
    expect(await s.store.listDates()).toHaveLength(0);
    const rv = await s.store.listReviewItems("open");
    expect(rv.map((x) => x.reason)).toEqual(["Goedgekeurd (geen Date gevonden): Extra BSO-opvang"]);
  });
  it("never overwrites a rejected Date: review item instead", async () => {
    const s = await withKids(await run());
    const d = await seed(s.store, "Extra BSO-opvang Edial", { status: "rejected" });
    await post(s, "m1", [approved("Extra BSO-opvang Edial")]);
    await post(s, "m1", [approved("Extra BSO-opvang Edial")]);
    expect(await s.store.getDate(d.id)).toMatchObject({ status: "rejected", approved_at: null });
    expect((await s.store.listReviewItems("open")).map((x) => x.reason)).toEqual(["Goedgekeurd?"]);
  });
  it("an unresolved date never auto-approves: summary review item", async () => {
    const s = await withKids(await run());
    const d = await seed(s.store);
    await post(s, "m1", [approved("Extra BSO-opvang Edial", { when: {} })]);
    expect(await s.store.getDate(d.id)).toMatchObject({ status: "proposed", approved_at: null });
    const rv = await s.store.listReviewItems("open");
    expect(rv).toHaveLength(1);
    expect(rv[0]).toMatchObject({ target_type: "summary", reason: "Goedgekeurd (geen Date gevonden): Extra BSO-opvang Edial" });
  });
  it("several live exact matches match nothing; one live beats a rejected twin; only rejected raises a review item", async () => {
    const s = await withKids(await run());
    await s.db.prepare("INSERT OR IGNORE INTO kids (id, name) VALUES ('ander', 'Ander')").run();
    const a = await seed(s.store, "Extra BSO-opvang", { kidId: "edial" });
    const b = await seed(s.store, "Extra BSO-opvang", { kidId: "ander" });
    await post(s, "m1", [approved("Extra BSO-opvang", { group: undefined })]);
    expect(await s.store.getDate(a.id)).toMatchObject({ approved_at: null });
    expect(await s.store.getDate(b.id)).toMatchObject({ approved_at: null });
    expect((await s.store.listReviewItems("open"))[0]).toMatchObject({ target_type: "summary" });
    await s.store.updateDate(b.id, { status: "rejected" });
    await post(s, "m2", [approved("Extra BSO-opvang", { group: undefined })]);
    expect((await s.store.getDate(a.id))!.approved_at).toBeTruthy();
    expect(await s.store.getDate(b.id)).toMatchObject({ status: "rejected", approved_at: null });
    const s2 = await withKids(await run());
    const r = await seed(s2.store, "Extra BSO-opvang", { status: "rejected" });
    await post(s2, "m3", [approved("Extra BSO-opvang")]);
    expect(await s2.store.getDate(r.id)).toMatchObject({ status: "rejected", approved_at: null });
    expect((await s2.store.listReviewItems("open"))[0]).toMatchObject({ target_type: "date", target_id: r.id, reason: "Goedgekeurd?" });
  });
});
