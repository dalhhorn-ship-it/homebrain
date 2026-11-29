// HC-7 acceptance (PRD hc-phase1-triage criterion 12): forwarded batch, one message with 40 .eml attachments, replayed proposals.
// Fixtures are synthetic and anonymised (example.test addresses, invented content), generated here; never real mail.
// Public interface of the backfill domain: parseBatch(eml) splits the MIME batch, runBackfill(deps, messages, classify) feeds
// triage's own submit contract in chunks. The classifier is a recorded proposal per Message-ID (the model is not called).
import { describe, expect, it } from "vitest";
import { item, setup, SCHOOL } from "./helpers";

const sentAt = (n: number) => new Date(Date.UTC(2026, 9, 1 + (n % 28), 8, 0, 0)).toUTCString().replace("GMT", "+0000");
const sum = (t: string) => [`${t}: punt een`, `${t}: punt twee`, `${t}: punt drie`];

type Att = { n: number; id: string; subject: string; body: string; proposal: any };
function batch(): Att[] {
  const out: Att[] = [];
  const add = (subject: string, body: string, items: any[]) => {
    const n = out.length + 1;
    out.push({ n, id: `synthetic-${n}@example.test`, subject, body, proposal: { summary: sum(subject), items } });
  };
  add("Studiedag voor alle groepen", "Op 12 januari 2027 is er een studiedag, de school is dicht.", [item("date", "Studiedag", { day: 12, month: 1, year: 2027 }, { kind: "study_day" })]);
  add("Kerstvakantie", "De kerstvakantie loopt van 19 december 2026 tot en met 3 januari 2027.", [item("date", "Kerstvakantie", { day: 19, month: 12, year: 2026, endDay: 3 }, { kind: "holiday" })]);
  add("Gewijzigde sluitingsdagen", "De sluitingsdag van 24 december 2026 is gewijzigd.", [item("date", "Sluitingsdag 24 december", { day: 24, month: 12, year: 2026 }, { kind: "other", confidence: 0.5 })]);
  for (let i = 0; i < 13; i++) add(`Enquete ${i + 1}`, "Vul de enquete in over de tevredenheid van ouders.", []);
  for (let i = 0; i < 12; i++) add(`Prijslijst ${i + 1}`, "De nieuwe prijslijst voor de buitenschoolse opvang is bijgevoegd.", []);
  for (let i = 0; i < 12; i++) add(`Personeelsnieuws ${i + 1}`, "Een nieuwe collega stelt zich voor aan de groep.", []);
  return out;
}

/** One outer mail forwarding every attachment as message/rfc822 (the forwarded-batch shape). */
function wrapper(atts: Att[]): string {
  const parts = atts.map((a) =>
    `--outer\nContent-Type: message/rfc822\nContent-Disposition: attachment; filename="m${a.n}.eml"\n\n` +
    `Message-ID: <${a.id}>\nFrom: School <${SCHOOL}>\nTo: ouders@example.test\nDate: ${sentAt(a.n)}\nSubject: ${a.subject}\nMIME-Version: 1.0\nContent-Type: text/plain; charset="utf-8"\n\n${a.body}\n`);
  return `Message-ID: <outer-1@example.test>\nFrom: Ouder <parent-a@example.test>\nTo: assistant@example.test\nDate: Sun, 29 Nov 2026 09:00:00 +0100\nSubject: Fwd: berichten\nMIME-Version: 1.0\n` +
    `Content-Type: multipart/mixed; boundary="outer"\n\n--outer\nContent-Type: text/plain; charset="utf-8"\n\nHierbij alle berichten.\n${parts.join("")}--outer--\n`;
}

async function backfill() {
  const s = await setup();
  const atts = batch();
  const eml = wrapper(atts);
  const { runBackfill } = await import("../../../src/features/backfill/domain/backfill");
  const { parseBatch } = await import("../../../src/features/backfill/domain/eml");
  const { createProcessedStore } = await import("../../../src/features/triage/store");
  const byId = new Map(atts.map((a) => [a.id, a.proposal]));
  const deps = { db: s.t.db, store: s.store, processed: createProcessedStore(s.t.db), clock: s.t.clock, allowlist: SCHOOL };
  const run = async () => runBackfill(deps as any, parseBatch(eml), (m: any) => byId.get(m.messageId) ?? null);
  return { s, atts, eml, parseBatch, run };
}

describe("HC-7 backfill of the forwarded batch", () => {
  it("c12: the MIME batch splits into its 40 attachments, not the wrapper", async () => {
    const { atts, eml, parseBatch } = await backfill();
    const mails = parseBatch(eml);
    expect(mails).toHaveLength(40);
    expect(mails.map((m: any) => m.messageId).sort()).toEqual(atts.map((a) => a.id).sort());
    for (const m of mails) expect(m.subject).toBeTruthy();
  });

  it("c12: every attachment gets a summary, at most a handful become Dates, noise makes no Date or Card", async () => {
    const { s, run } = await backfill();
    const rep = await run();
    expect(rep.total).toBe(40);
    expect(rep.processed).toBe(40);
    expect(await s.news()).toHaveLength(40);
    const dates = await s.store.listDates();
    expect(dates.length).toBeLessThanOrEqual(5);
    const titles = dates.map((d) => d.title);
    expect(titles).toContain("Studiedag");
    expect(titles).toContain("Kerstvakantie");
    expect((await s.store.listReviewItems()).length).toBeGreaterThanOrEqual(1); // the changed closing days are unsure (confidence 0.5)
    expect(await s.store.listCards()).toHaveLength(0);
    expect(s.t.standins.calendar.events).toHaveLength(0);
    expect(s.t.standins.outbox.sent).toHaveLength(0);
    // 40 mails exceed the 30-per-run limit: the batch is split over several backfill runs, none left over
    const runs = (await s.store.listRunReports()).filter((r: any) => r.automation === "backfill");
    expect(runs.length).toBeGreaterThanOrEqual(2);
    expect(rep.leftOver).toBe(0);
  });

  it("c12: a second backfill run creates nothing", async () => {
    const { s, run } = await backfill();
    await run();
    const before = await s.snapshot();
    const newsBefore = (await s.news()).length;
    const again = await run();
    expect(again.processed).toBe(0);
    const after = await s.snapshot();
    expect(after.dates).toHaveLength(before.dates.length);
    expect(after.cards).toHaveLength(before.cards.length);
    expect(after.review).toHaveLength(before.review.length);
    expect((await s.news()).length).toBe(newsBefore);
  });
});
