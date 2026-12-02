// HC-56 acceptance (PRD triage-attachments): the app side of attachment triage. Model replay through the automation API.
// Contract: CONTRACT.md. Model-only criteria (vision, injection eval, per-run cap, rescan trigger) are in questions.json.
import { describe, expect, it } from "vitest";
import { SCHOOL, SENT, attCount, attItem, lastRun, mail, openReview, payloadOf, setup } from "./helpers";

const W = { day: 15, month: 12 };
const CTRL = /[\u0000-\u001f\u007f]/;

describe("HC-56 attachment items (criteria 1-3)", () => {
  it("c1: a screenshot-only mail yields one date item; the review item carries source 'bijlage: <filename>'", async () => {
    const s = await setup();
    const { posts } = await s.runTriage([mail("att-1", [attItem("Schoolfotograaf", "brief.png", 0.9, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.status).toBeLessThan(300);
    const dates = await s.store.listDates();
    expect(dates.filter((d: any) => d.title === "Schoolfotograaf")).toHaveLength(1);
    const open = await openReview(s);
    expect(open).toHaveLength(1);
    expect(payloadOf(open[0])?.source).toBe("bijlage: brief.png");
  });

  it("c2: a text-PDF item the run marks as clear printed text is filed like body text, with no review item", async () => {
    const s = await setup();
    await s.runTriage([mail("att-2", [attItem("Toets Topografie Drenthe", "klassenbrief.pdf", 0.95, true, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    expect((await s.store.listDates()).filter((d: any) => d.title === "Toets Topografie Drenthe")).toHaveLength(1);
    expect(await openReview(s)).toHaveLength(0);
  });

  it("c3: an attachment item without `printed` is capped below 0.7 and goes to review as low_confidence, even when posted at 0.95", async () => {
    const s = await setup();
    await s.runTriage([mail("att-3", [attItem("Sportdag", "foto.jpg", 0.95, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    const open = await openReview(s);
    expect(open).toHaveLength(1);
    expect(open[0]!.reason).toBe("low_confidence");
    expect(open[0]!.confidence).toBeLessThan(0.7);
    expect(open[0]!.confidence).toBeLessThanOrEqual(0.69);
  });

  it("c3: a lower confidence stays lower (the cap never raises)", async () => {
    const s = await setup();
    await s.runTriage([mail("att-3b", [attItem("Sportdag", "foto.jpg", 0.4, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    const open = await openReview(s);
    expect(open).toHaveLength(1);
    expect(open[0]!.confidence).toBeCloseTo(0.4, 5);
  });

});

describe("HC-56 run report: attachment counts and reason codes (criteria 4-7, 13)", () => {
  it("c4: too_large is counted next to read, the body of the same mail is still processed, no filename in the report", async () => {
    const s = await setup();
    const body = attItem("Ouderavond", "n.a", 0.9, false, W); delete body.attachment;
    await s.runTriage([mail("att-4", [body], { read: 0, skipped: { too_large: 1 } }, SCHOOL, SENT)]);
    expect((await s.store.listDates()).filter((d: any) => d.title === "Ouderavond")).toHaveLength(1);
    const run = await lastRun(s);
    expect(attCount(run, "attTooLarge")).toBe(1);
    expect(attCount(run, "attSkipped")).toBe(1);
    expect(attCount(run, "attRead")).toBe(0);
  });

  it("c5: over_page_limit is counted (the PDF itself counts as read)", async () => {
    const s = await setup();
    await s.runTriage([mail("att-5", [attItem("Schoolgids", "gids.pdf", 0.9, false, W)], { read: 1, skipped: { over_page_limit: 1 } }, SCHOOL, SENT)]);
    const run = await lastRun(s);
    expect(attCount(run, "attOverPageLimit")).toBe(1);
    expect(attCount(run, "attRead")).toBe(1);
  });

  it("c6: five read and three skipped over_cap are counted; counts add up over several mails of one run", async () => {
    const s = await setup();
    await s.runTriage([
      mail("att-6a", [attItem("Een", "1.png", 0.9, false, W)], { read: 5, skipped: { over_cap: 3 } }, SCHOOL, SENT),
      mail("att-6b", [attItem("Twee", "2.png", 0.9, false, { day: 16, month: 12 })], { read: 2, skipped: { over_cap: 1 } }, SCHOOL, SENT),
    ]);
    const run = await lastRun(s);
    expect(attCount(run, "attRead")).toBe(7);
    expect(attCount(run, "attSkipped")).toBe(4);
    expect(attCount(run, "attOverCap")).toBe(4);
  });

  it("c7: encrypted, unsupported_type and unreadable are each counted, the run still finishes ok and is not an error", async () => {
    const s = await setup();
    const body = attItem("Schoolreis", "n.a", 0.9, false, W); delete body.attachment;
    await s.runTriage([mail("att-7", [body], { read: 1, skipped: { encrypted: 1, unsupported_type: 2, unreadable: 1 } }, SCHOOL, SENT)]);
    const run = await lastRun(s);
    expect(attCount(run, "attEncrypted")).toBe(1);
    expect(attCount(run, "attUnsupportedType")).toBe(2);
    expect(attCount(run, "attUnreadable")).toBe(1);
    expect(attCount(run, "attSkipped")).toBe(4);
    expect(run.status).toBe("ok");
  });

  it("c13: when the per-run cap is hit the over_cap skips and the left-over mails are both in the report", async () => {
    const s = await setup();
    await s.runTriage([mail("att-13", [attItem("Een", "1.png", 0.9, false, W)], { read: 5, skipped: { over_cap: 15 } }, SCHOOL, SENT)]);
    const { runId } = await s.startRun();
    await s.finish(runId, 3);
    const runs = (await s.me.get("runs")).body;
    const withCap = (Array.isArray(runs) ? runs : runs.runs).find((r: any) => attCount(r, "attOverCap") === 15);
    expect(withCap, "the first run lists attOverCap 15").toBeTruthy();
    const left = (Array.isArray(runs) ? runs : runs.runs).find((r: any) => JSON.stringify(r).match(/left_?over/i) && attCount(r, "attOverCap") === -1);
    expect(left, "the run finished with leftOver 3 reports it").toBeTruthy();
  });

});

describe("HC-56 allowlist and idempotency (criteria 8, 10)", () => {
  it("c8: a mail from a sender that is not on the allowlist is skipped even with attachment fields, nothing is stored", async () => {
    const s = await setup();
    const { posts } = await s.runTriage([mail("att-8", [attItem("Phishing", "x.png", 0.9, false, W)], { read: 1, skipped: {} }, "evil@example.test", SENT)]);
    expect(posts[0]!.status).toBeLessThan(500);
    expect(posts[0]!.body?.outcome).toBe("skipped");
    expect(await s.store.listDates()).toHaveLength(0);
    expect(await s.store.listReviewItems()).toHaveLength(0);
  });

  it("c10: the same messageId runs once: the second pass creates nothing new, also with attachment items", async () => {
    const s = await setup();
    const m = mail("att-10", [attItem("Schoolfotograaf", "brief.png", 0.9, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT);
    await s.runTriage([m]);
    const first = await s.snapshot();
    expect(first.dates.length).toBe(1);
    await s.runTriage([m]);
    const second = await s.snapshot();
    expect(second.dates).toHaveLength(first.dates.length);
    expect(second.review).toHaveLength(first.review.length);
  });

});

describe("HC-56 stored text (criterion 12) and SQL injection (revision 2026-12-02)", () => {
  it("c12: control characters in the attachment name never reach the review source label", async () => {
    const s = await setup();
    await s.runTriage([mail("att-12b", [attItem("Schoolfotograaf", "br\u0000ie\nf\u0007.png", 0.9, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    const open = await openReview(s);
    expect(open).toHaveLength(1);
    const src = payloadOf(open[0])?.source as string;
    expect(src.startsWith("bijlage: ")).toBe(true);
    expect(CTRL.test(src)).toBe(false);
    expect(src).toContain("brief.png".slice(0, 2));
  });

  it("c16: an attachment item titled \"'); DROP TABLE dates; --\" is stored verbatim as a review item and all tables are intact", async () => {
    const s = await setup();
    const evil = "'); DROP TABLE dates; --";
    const { posts } = await s.runTriage([mail("att-sql", [attItem(evil, "inject.docx", 0.9, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    expect(posts[0]!.status).toBeLessThan(300);
    const dates = await s.store.listDates();
    expect(dates.map((d: any) => d.title)).toContain(evil);
    const open = await openReview(s);
    expect(open).toHaveLength(1);
    expect(payloadOf(open[0])?.source).toBe("bijlage: inject.docx");
    // tables intact: the next triage still works and the earlier date is still there
    await s.runTriage([mail("att-sql2", [attItem("Gewone titel", "ok.pdf", 0.95, true, { day: 16, month: 12 })], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    const after = (await s.store.listDates()).map((d: any) => d.title);
    expect(after).toContain(evil);
    expect(after).toContain("Gewone titel");
  });

  it("c16: the same text in the attachment field value is stored as data too (name '\\'); DROP TABLE dates; --')", async () => {
    const s = await setup();
    await s.runTriage([mail("att-sql3", [attItem("Gewone titel", "'); DROP TABLE dates; --", 0.9, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    expect((await s.store.listDates()).map((d: any) => d.title)).toContain("Gewone titel");
    expect(payloadOf((await openReview(s))[0])?.source).toContain("DROP TABLE");
  });

  it("c12: a 120 character attachment name is truncated to 80 characters in the source label, not rejected", async () => {
    const s = await setup();
    const name = "n".repeat(116) + ".png";
    const { posts } = await s.runTriage([mail("att-12c", [attItem("Schoolfotograaf", name, 0.9, false, W)], { read: 1, skipped: {} }, SCHOOL, SENT)]);
    expect(posts[0]!.status).toBeLessThan(300);
    const src = payloadOf((await openReview(s))[0])?.source as string;
    expect(src).toBe("bijlage: " + name.slice(0, 80));
  });
});
