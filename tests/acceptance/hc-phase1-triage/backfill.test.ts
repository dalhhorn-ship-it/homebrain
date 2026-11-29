// HC-7 acceptance (PRD hc-phase1-triage criterion 12): forwarded batch, one message with 40 .eml attachments, replayed proposals.
// Fixtures are synthetic and anonymised (example.test addresses, invented content), generated here; never real mail.
// Attachments post as messageId "batch-1#n" with their own sentAt (ADR 0004), automation "backfill".
import { describe, expect, it } from "vitest";
import { item, setup, SCHOOL } from "./helpers";

const WHEN = (n: number) => `2026-10-${String(1 + (n % 28)).padStart(2, "0")}T08:00:00Z`;
const eml = (n: number, subject: string, body: string) =>
  `From: ${SCHOOL}\nTo: ouders@example.test\nSubject: ${subject}\nDate: ${WHEN(n)}\nMessage-ID: <synthetic-${n}@example.test>\n\n${body}\n`;
const sum = (t: string) => [`${t}: punt een`, `${t}: punt twee`, `${t}: punt drie`];

type Att = { n: number; id: string; subject: string; eml: string; proposal: any };
function batch(): Att[] {
  const out: Att[] = [];
  const add = (subject: string, body: string, items: any[]) => {
    const n = out.length + 1;
    out.push({ n, id: `batch-1#${n}`, subject, eml: eml(n, subject, body), proposal: { summary: sum(subject), items } });
  };
  add("Studiedag voor alle groepen", "Op 12 januari 2027 is er een studiedag, de school is dicht.", [item("date", "Studiedag", { day: 12, month: 1, year: 2027 }, { kind: "study_day" })]);
  add("Kerstvakantie", "De kerstvakantie loopt van 19 december 2026 tot en met 3 januari 2027.", [item("date", "Kerstvakantie", { day: 19, month: 12, year: 2026, endDay: 3 }, { kind: "holiday" })]);
  add("Gewijzigde sluitingsdagen", "De sluitingsdag van 24 december 2026 is gewijzigd.", [item("date", "Sluitingsdag 24 december", { day: 24, month: 12, year: 2026 }, { kind: "other", confidence: 0.5 })]);
  for (let i = 0; i < 13; i++) add(`Enquete ${i + 1}`, "Vul de enquete in over de tevredenheid van ouders.", []);
  for (let i = 0; i < 12; i++) add(`Prijslijst ${i + 1}`, "De nieuwe prijslijst voor de buitenschoolse opvang is bijgevoegd.", []);
  for (let i = 0; i < 12; i++) add(`Personeelsnieuws ${i + 1}`, "Een nieuwe collega stelt zich voor aan de groep.", []);
  return out;
}

describe("HC-7 backfill of the forwarded batch", () => {
  /** One backfill pass; mails over the run limit (409) are left for the next pass. */
  const pass = async (s: Awaited<ReturnType<typeof setup>>, atts: Att[]) => {
    const { runId } = await s.startRun("backfill");
    const chk: any = await s.json(await s.call("POST", "/processed-check", { messageIds: atts.map((a) => a.id) }));
    const done = new Set<string>(chk?.processed ?? []);
    const posts = [];
    let left = 0;
    for (const a of atts) {
      if (done.has(a.id)) continue;
      const p = await s.postMail(runId, { messageId: a.id, subject: a.subject, sentAt: WHEN(a.n), proposal: a.proposal });
      if (p.status === 409) left++; else posts.push(p);
    }
    await s.finish(runId, left);
    return { runId, posts, left };
  };
  /** Backfill until nothing is left over (the 30-per-run limit may need two passes, see manifest question). */
  const run = async (s: Awaited<ReturnType<typeof setup>>, atts: Att[]) => {
    const posts: any[] = [];
    for (let i = 0; i < 3; i++) { const r = await pass(s, atts); posts.push(...r.posts); if (r.left === 0) break; }
    return { posts };
  };

  it("c12: the batch has 40 attachments, each gets a summary, at most a handful become Dates, noise makes no Date or Card", async () => {
    const atts = batch();
    expect(atts).toHaveLength(40);
    for (const a of atts) expect(a.eml).toContain("example.test");
    const s = await setup();
    const { posts } = await run(s, atts);
    expect(posts).toHaveLength(40);
    for (const p of posts) expect(p.status, JSON.stringify(p.body)).toBeLessThan(300);
    expect(await s.news()).toHaveLength(40);
    const dates = await s.store.listDates();
    const review = await s.store.listReviewItems();
    expect(dates.length).toBeLessThanOrEqual(5);
    const titles = dates.map((d) => d.title);
    expect(titles).toContain("Studiedag");
    expect(titles).toContain("Kerstvakantie");
    // the changed closing days are unsure (confidence 0.5) so they go to review
    expect(review.length).toBeGreaterThanOrEqual(1);
    expect(await s.store.listCards()).toHaveLength(0);
    expect(s.t.standins.calendar.events).toHaveLength(0);
    expect(s.t.standins.outbox.sent).toHaveLength(0);
  });

  it("c12: a second backfill run creates nothing", async () => {
    const atts = batch();
    const s = await setup();
    await run(s, atts);
    const before = await s.snapshot();
    const newsBefore = (await s.news()).length;
    expect((await pass(s, atts)).posts).toHaveLength(0);
    const direct = await s.startRun("backfill");
    await s.postMail(direct.runId, { messageId: atts[0]!.id, subject: atts[0]!.subject, sentAt: WHEN(1), proposal: atts[0]!.proposal });
    await s.finish(direct.runId);
    const after = await s.snapshot();
    expect(after.dates).toHaveLength(before.dates.length);
    expect(after.cards).toHaveLength(before.cards.length);
    expect(after.review).toHaveLength(before.review.length);
    expect((await s.news()).length).toBe(newsBefore);
  });
});
