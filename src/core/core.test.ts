import { mkdtempSync, copyFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { fixedClock } from "../platform/clock";
import { applyMigrations } from "../platform/migrate";
import { NodeSqliteDb } from "../platform/node-sqlite";
import {
  canReachFamilyCalendar, canReachWorkCalendar, createStore, dedupKey, normaliseGroup, nearMatch, normaliseTitle, prefixGroup, titleTokens,
  startDateOf, ValidationError, type Store,
} from "./index";

let db: NodeSqliteDb;
let store: Store;
beforeEach(() => {
  db = new NodeSqliteDb();
  applyMigrations(db);
  store = createStore(db, fixedClock("2026-11-29T10:00:00Z"));
});

describe("cards", () => {
  it("defaults owner to Unassigned and rejects bad owners", async () => {
    expect((await store.createCard({ title: "Zwemspullen" })).card.owner).toBe("Unassigned");
    await expect(store.createCard({ title: "x", owner: "Mum" as never })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createCard({ title: "x", owner: ["Dan", "Partner"] as never })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createCard({ title: "x", kidId: "nobody" })).rejects.toThrow("unknown kid");
  });
  it("the database itself rejects a bad owner", async () => {
    await expect(db.prepare("INSERT INTO cards (id, title, owner, created_at) VALUES ('1','t','Mum','x')").run()).rejects.toThrow();
  });
  it("stores source links and system keys", async () => {
    const { card } = await store.createCard({ title: "Oefenen", type: "oefenen", kidId: "loui", systemKey: "k", source: { kind: "mail", ref: "m1" } });
    expect(await store.sourceLinks("card", card.id)).toEqual([{ kind: "mail", ref: "m1" }]);
    expect((await store.getCardByKey("k"))?.id).toBe(card.id);
    expect((await store.getCard(card.id))?.type).toBe("oefenen");
    expect(await store.listCards()).toHaveLength(1);
  });
});

describe("dates", () => {
  const base = { title: "Studiedag", start: "2026-12-04", allDay: true, kind: "study_day" } as const;
  describe("updateDate", () => {
    it("patches, recomputes the key, and validates", async () => {
      const { date } = await store.createDate(base);
      const u = await store.updateDate(date.id, { kidId: "loui", status: "confirmed", title: "Studiedag nieuw" });
      expect(u.kid_id).toBe("loui");
      expect(u.status).toBe("confirmed");
      expect(u.dedup_key).toBe(dedupKey({ kind: "study_day", title: "Studiedag nieuw", start: "2026-12-04", kidId: "loui" }));
      await expect(store.updateDate(date.id, { start: "2026-02-30" })).rejects.toBeInstanceOf(ValidationError);
      await expect(store.updateDate(date.id, { title: "x".repeat(501) })).rejects.toBeInstanceOf(ValidationError);
      await expect(store.updateDate("nope", { title: "a" })).rejects.toThrow("unknown date");
    });
    it("raises dedup clash", async () => {
      const a = (await store.createDate(base)).date;
      await store.createDate({ ...base, kidId: "loui" });
      await expect(store.updateDate(a.id, { kidId: "loui" })).rejects.toThrow("dedup clash");
    });
  });
  it("defaults visibility to cockpit and rejects unknown levels", async () => {
    expect((await store.createDate(base)).date.visibility).toBe("cockpit");
    await expect(store.createDate({ ...base, visibility: "public" as never })).rejects.toBeInstanceOf(ValidationError);
  });
  it("validates all-day vs datetime shape", async () => {
    await expect(store.createDate({ ...base, start: "2026-12-04T10:00:00Z" })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createDate({ ...base, allDay: false })).rejects.toBeInstanceOf(ValidationError);
    const r = await store.createDate({ title: "Oudergesprek", start: "2026-12-04T13:30:00Z", end: "2026-12-04T14:00:00Z", kind: "event", attend: true, confidence: 0.9 });
    expect(r.date).toMatchObject({ all_day: false, attend: true, confidence: 0.9 });
  });
  it("merges a duplicate from another source into one row with both links", async () => {
    const a = await store.createDate({ ...base, source: { kind: "mail", ref: "m1" } });
    const b = await store.createDate({ ...base, title: "  STUDIE-dag! ", source: { kind: "import", ref: "ics1" } });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.date.id).toBe(a.date.id);
    expect(await store.listDates()).toHaveLength(1);
    expect(await store.sourceLinks("date", a.date.id)).toEqual([{ kind: "mail", ref: "m1" }, { kind: "import", ref: "ics1" }]);
    await store.createDate({ ...base, source: { kind: "mail", ref: "m1" } });
    expect(await store.sourceLinks("date", a.date.id)).toHaveLength(2);
  });
  it("keeps dates apart by child and by kind", async () => {
    await store.createDate({ ...base, kidId: "loui" });
    await store.createDate({ ...base, kidId: "edial" });
    await store.createDate({ ...base, kind: "holiday" });
    expect(await store.listDates()).toHaveLength(3);
    expect(await store.getDate("nope")).toBeNull();
  });
});

describe("dedup key and visibility", () => {
  it("normalises titles and uses Amsterdam start date", () => {
    expect(normaliseTitle("  Café-Dag!!  Ünî ")).toBe("cafedaguni");
    expect(startDateOf("2026-12-04T23:30:00Z")).toBe("2026-12-05");
    expect(dedupKey({ kind: "event", title: "A b", start: "2026-12-04" })).toBe("event|ab|2026-12-04|");
  });
  it("cockpit never reaches a calendar; only work reaches work", () => {
    expect(canReachFamilyCalendar("cockpit")).toBe(false);
    expect(canReachFamilyCalendar("family")).toBe(true);
    expect(canReachWorkCalendar("family")).toBe(false);
    expect(canReachWorkCalendar("work")).toBe(true);
  });
});

describe("kids and groups", () => {
  it("maps group tags to kids", async () => {
    expect(normaliseGroup(" Groep 1/2B ")).toBe("1/2b");
    expect((await store.resolveGroup("6B"))?.name).toBe("Loui");
    expect((await store.resolveGroup("groep 1/2B"))?.name).toBe("Edial");
    expect((await store.resolveGroup("Groep 6B"))?.id).toBe("loui");
    expect((await store.kids()).map((k) => k.name)).toEqual(["Edial", "Loui"]);
    expect(await store.groups()).toHaveLength(2);
  });
  it("prefixGroup returns the one known group that starts with the tag (HC-54)", () => {
    expect(prefixGroup("groep 6", ["Groep 6B", "Groep 1/2B"])).toBe("Groep 6B");
    expect(prefixGroup("6", ["Groep 6B", "Groep 6A"])).toBeNull();
    expect(prefixGroup("7", ["Groep 6B"])).toBeNull();
    expect(prefixGroup("  ", ["Groep 6B"])).toBeNull();
  });
  it("an unknown 'groep 6' resolves to the single known 6x group, not to two (HC-54)", async () => {
    expect((await store.resolveGroup("groep 6"))?.id).toBe("loui");
    await db.prepare("INSERT INTO groups (name, kid_id) VALUES ('Groep 6A', 'edial')").run();
    expect(await store.resolveGroup("groep 6")).toBeNull();
    expect((await store.resolveGroup("groep 6a"))?.id).toBe("edial");
  });
  it("unknown group resolves to null and raises a review item", async () => {
    expect(await store.resolveGroup("7C")).toBeNull();
    expect(await store.listReviewItems()).toHaveLength(0);
    expect(await store.resolveGroup("7C", { type: "summary", id: "s1" })).toBeNull();
    const items = await store.listReviewItems("open");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ reason: "unknown_group", target_id: "s1", state: "open" });
  });
});

describe("summaries, review items, run reports round-trip", () => {
  it("summary with tags and links", async () => {
    const d = (await store.createDate({ title: "Schoolreis", start: "2026-12-10", allDay: true, kind: "event" })).date;
    const s = await store.createSummary({ text: "Nieuwsbrief: schoolreis op 10 dec.", kidId: "loui", groupName: "Groep 6B", source: { kind: "mail", ref: "m9" }, links: [{ type: "date", id: d.id }] });
    expect(await store.getSummary(s.id)).toMatchObject({ text: "Nieuwsbrief: schoolreis op 10 dec.", kid_id: "loui", group_name: "Groep 6B" });
    expect(await store.sourceLinks("summary", s.id)).toEqual([{ kind: "mail", ref: "m9" }]);
    expect(await store.summaryLinks(s.id)).toEqual([{ item_type: "date", item_id: d.id }]);
    await expect(store.createSummary({ text: "  " })).rejects.toBeInstanceOf(ValidationError);
  });
  it("review item state changes", async () => {
    const r = await store.createReviewItem({ targetType: "date", targetId: "d1", reason: "low_confidence", confidence: 0.4 });
    expect(await store.getReviewItem(r.id)).toMatchObject({ reason: "low_confidence", confidence: 0.4, state: "open" });
    expect(await store.setReviewState(r.id, "approved")).toBe(true);
    expect(await store.setReviewState("zzz", "approved")).toBe(false);
    expect((await store.getReviewItem(r.id))?.state).toBe("approved");
    expect(await store.listReviewItems("open")).toHaveLength(0);
    await expect(store.createReviewItem({ targetType: "date", targetId: "d", reason: " " })).rejects.toBeInstanceOf(ValidationError);
  });
  it("run report keeps counts and the error list", async () => {
    const r = await store.createRunReport({ automation: "triage" });
    expect(r).toMatchObject({ status: "running", counts: {}, errors: [], finished_at: null });
    const u = await store.updateRunReport(r.id, { finishedAt: "2026-11-29T10:05:00.000Z", status: "partial", counts: { read: 5, made: 3, skipped: 1, sent: 0 }, errors: ["m3:parse"], tokensIn: 100, tokensOut: 20 });
    expect(u).toMatchObject({ status: "partial", counts: { read: 5, made: 3, skipped: 1, sent: 0 }, errors: ["m3:parse"], tokens_in: 100, tokens_out: 20 });
    expect(await store.updateRunReport("nope", {})).toBeNull();
    expect(await store.listRunReports()).toHaveLength(1);
  });
});

describe("hardening", () => {
  const base = { title: "T", kind: "event" } as const;
  it("rejects impossible calendar values and end before start", async () => {
    await expect(store.createDate({ ...base, start: "2026-12-04T25:00:00Z" })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createDate({ ...base, start: "2026-13-45", allDay: true })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createDate({ ...base, start: "2026-02-30", allDay: true })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createDate({ ...base, start: "2026-12-04T10:00:00Z", end: "2026-12-04T09:00:00Z" })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createDate({ ...base, start: "2026-12-04", end: "2026-12-03", allDay: true })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createCard({ title: "x", due: "2026-02-31" })).rejects.toBeInstanceOf(ValidationError);
    expect((await store.createDate({ ...base, start: "2026-12-04", end: "2026-12-04", allDay: true })).created).toBe(true);
  });
  it("enforces max lengths", async () => {
    const long = "x".repeat(5000);
    await expect(store.createSummary({ text: long })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createSummary({ text: "ok", groupName: "g".repeat(101) })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createReviewItem({ targetType: "date", targetId: "d", reason: long })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.createCard({ title: "x" }).then((r) => store.addSourceLink("card", r.card.id, { kind: "mail", ref: long }))).rejects.toBeInstanceOf(ValidationError);
  });
  it("bad test date id is a ValidationError; punctuation-only titles do not collide", async () => {
    await expect(store.createCard({ title: "x", testDateId: "nope" })).rejects.toThrow("unknown test date");
    const a = await store.createDate({ ...base, title: "!!!", start: "2026-12-04", allDay: true });
    const b = await store.createDate({ ...base, title: "???", start: "2026-12-04", allDay: true });
    expect(b.created).toBe(true);
    expect(a.date.id).not.toBe(b.date.id);
  });

describe("updateCard", () => {
  it("patches validated fields and rejects bad input", async () => {
    const { card } = await store.createCard({ title: "Oud", kidId: "loui" });
    const u = await store.updateCard(card.id, { title: "Nieuw", due: "2026-12-01", owner: "Dan", column: "doing", kidId: null });
    expect(u).toMatchObject({ title: "Nieuw", due: "2026-12-01", owner: "Dan", column: "doing", kid_id: null });
    expect((await store.updateCard(card.id, { due: null })).due).toBeNull();
    expect((await store.updateCard(card.id, {})).title).toBe("Nieuw");
    await expect(store.updateCard(card.id, { title: " " })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.updateCard(card.id, { title: "x".repeat(501) })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.updateCard(card.id, { due: "2026-02-30" })).rejects.toBeInstanceOf(ValidationError);
    await expect(store.updateCard(card.id, { kidId: "nobody" })).rejects.toThrow("unknown kid");
    await expect(store.updateCard("nope", { title: "x" })).rejects.toBeInstanceOf(ValidationError);
    expect((await store.getCard(card.id))!.title).toBe("Nieuw");
  });
});
});

describe("dates before migration 0024 (notes column)", () => {
  it("creates, reads and updates a date without notes when the column does not exist; notes need the migration", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mig-"));
    for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql") && !x.startsWith("0024") && !x.startsWith("0031"))) copyFileSync(join("migrations", f), join(dir, f));
    const old = new NodeSqliteDb();
    applyMigrations(old, dir);
    const s = createStore(old, fixedClock("2026-11-29T10:00:00Z"));
    const { date, created } = await s.createDate({ title: "Schoolfeest", start: "2026-12-08", allDay: true, kind: "event" });
    expect(created).toBe(true);
    expect((await s.getDate(date.id))!.title).toBe("Schoolfeest");
    expect((await s.updateDate(date.id, { title: "Schoolfeest groep 5" })).title).toBe("Schoolfeest groep 5");
    expect(await s.listDates()).toHaveLength(1);
    await expect(s.createDate({ title: "Met notitie", start: "2026-12-09", allDay: true, kind: "event", notes: "x" })).rejects.toThrow();
  });
});

describe("migration 0031 (HC-59) with cards linked to dates", () => {
  it("rebuilds dates without breaking foreign keys and keeps every card link (live D1 run failed on this)", () => {
    const dir = mkdtempSync(join(tmpdir(), "mig31-"));
    for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql") && !x.startsWith("0031"))) copyFileSync(join("migrations", f), join(dir, f));
    const db = new NodeSqliteDb();
    applyMigrations(db, dir);
    const kid = String(db.raw.prepare("SELECT id FROM kids LIMIT 1").get()!.id);
    for (let i = 0; i < 3; i++) {
      db.raw.prepare("INSERT INTO dates (id, title, start, kind, kid_id, dedup_key, created_at) VALUES (?, 'Toets', '2026-12-10', 'test', ?, ?, 'x')").run(`d${i}`, kid, `k${i}`);
      db.raw.prepare("INSERT INTO cards (id, title, test_date_id, created_at) VALUES (?, 'Oefenen', ?, 'x')").run(`c${i}`, `d${i}`);
    }
    copyFileSync(join("migrations", "0031_dws.sql"), join(dir, "0031_dws.sql"));
    expect(applyMigrations(db, dir)).toEqual(["0031_dws.sql"]);
    expect(db.raw.prepare("SELECT count(*) AS n FROM cards WHERE test_date_id IS NOT NULL").get()!.n).toBe(3);
    expect(db.raw.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    db.raw.prepare("INSERT INTO dates (id, title, start, kind, dedup_key, created_at) VALUES ('w', 'Day a Week School', '2027-01-12T08:45', 'dws', 'dws1', 'x')").run();
  });
});

describe("nearMatch (HC-55)", () => {
  const t = (title: string, over: Record<string, unknown> = {}) => ({ kind: "test" as const, title, start: "2026-12-07", kidId: null as string | null, ...over });
  it("tokens drop accents, stopwords and group words", () => {
    expect(titleTokens("Topografie 'Groningen' groep 6B")).toEqual(["topografie", "groningen"]);
    expect(titleTokens("De Café-toets van Groep 6")).toEqual(["cafe", "toets"]);
  });
  it.each([
    ["same title, kid on one side only", t("Topografie 'Groningen'", { kidId: "loui" }), t("Topografie Groningen"), true],
    ["wording with a group word", t("Topografie Groningen"), t("Toets topografie Groningen groep 6"), true],
    ["containment", t("Kerstviering"), t("Kerstviering groep 6"), true],
    ["all-day vs timed, same day", t("Engels song 5"), t("Engels song 5", { start: "2026-12-07T08:30:00Z" }), true],
    ["test vs event", t("Schoolreis"), t("Schoolreis", { kind: "event" }), true],
    ["different known kids", t("Topografie Groningen", { kidId: "loui" }), t("Topografie Groningen", { kidId: "edial" }), false],
    ["different day", t("Topografie Groningen"), t("Topografie Groningen", { start: "2026-12-08" }), false],
    ["overlap below 0.6", t("Topografie Groningen en Drenthe"), t("Engels Groningen"), false],
    ["test vs deadline", t("Inleveren werkstuk"), t("Inleveren werkstuk", { kind: "deadline" }), false],
    ["short containment ignored", t("Les"), t("Engelse les"), false],
  ])("%s", (_n, a, b, want) => {
    expect(nearMatch(a, b) !== null).toBe(want);
    expect(nearMatch(b, a) !== null).toBe(want);
  });
  it("trailing numbers are group-like tokens and ignored, so a human decides (documented limit)", () => {
    expect(nearMatch(t("Engels song 5"), t("Engels song 6"))).not.toBeNull();
  });
});
