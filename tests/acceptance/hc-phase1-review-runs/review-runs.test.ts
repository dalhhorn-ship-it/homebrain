// HC-8 / HC-8b acceptance (PRD hc-phase1-review-runs, criteria 1-11). Review items are produced through the triage automation API,
// actions go through /api/app/views/review/*, run reports are read from /api/app/views/runs. No raw SQL.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { findKey, item, kidless, mail, num, parent, runsOf, setup, unsureStudiedag } from "./helpers";
import { klassenbrief4 } from "../hc-phase1-triage/helpers";

const openOne = async (s: Awaited<ReturnType<typeof setup>>) => {
  const open = await s.store.listReviewItems("open");
  expect(open).toHaveLength(1);
  return open[0]!;
};

describe("HC-8 review queue", () => {
  it("c1: accepting 'Studiedag, jaar onduidelijk' creates a Date with the same visibility and routing as a normal triage Date; item leaves the queue", async () => {
    const s = await setup();
    await s.runTriage([unsureStudiedag()]);
    const r = await openOne(s);
    const me = await parent(s);
    const queue = await me.get("review");
    expect(JSON.stringify(queue.body)).toContain("Studiedag, jaar onduidelijk");
    const acc = await me.post(`review/${r.id}/accept`, { start: "2027-01-12" });
    expect(acc.status).toBeLessThan(300);
    const found = (await s.store.listDates()).filter((d) => d.title === "Studiedag, jaar onduidelijk");
    expect(found).toHaveLength(1);
    expect(found[0]!.start.slice(0, 10)).toBe("2027-01-12");
    // reference: a Date that triage created directly with the same kind and group
    await s.runTriage([mail("sure-1", [item("date", "Studiedag zeker", { day: 13, month: 1, year: 2027 }, { kind: "study_day" })])]);
    const ref = (await s.store.listDates()).find((d) => d.title === "Studiedag zeker")!;
    expect(found[0]!.visibility).toBe(ref.visibility);
    expect(found[0]!.kid_id).toBe(ref.kid_id);
    expect(await s.store.listReviewItems("open")).toHaveLength(0);
  });

  it("c2: editing the kid of a kid-less item then accepting gives the Date that kid", async () => {
    const s = await setup();
    await s.runTriage([kidless()]);
    const r = await openOne(s);
    const kids = await s.store.kids();
    const edial = kids.find((k) => k.name !== (kids[0]!.name))!;
    const me = await parent(s);
    const acc = await me.post(`review/${r.id}/accept`, { kidId: edial.id });
    expect(acc.status).toBeLessThan(300);
    const d = (await s.store.listDates()).filter((x) => x.title === "Schoolreisje");
    expect(d).toHaveLength(1);
    expect(d[0]!.kid_id).toBe(edial.id);
    expect(await s.store.listReviewItems("open")).toHaveLength(0);
  });

  it("c3: discarding creates nothing, removes the item from the queue and records it as discarded", async () => {
    const s = await setup();
    await s.runTriage([kidless()]);
    const r = await openOne(s);
    const before = await s.snapshot();
    const me = await parent(s);
    const res = await me.post(`review/${r.id}/discard`);
    expect(res.status).toBeLessThan(300);
    const after = await s.snapshot();
    expect(after.dates.filter((d) => d.title === "Schoolreisje")).toHaveLength(0);
    expect(after.dates).toHaveLength(before.dates.length);
    expect(after.cards).toHaveLength(before.cards.length);
    expect(await s.store.listReviewItems("open")).toHaveLength(0);
    expect((await s.store.listReviewItems("rejected")).map((x) => x.id)).toContain(r.id);
    expect(JSON.stringify((await me.get("review")).body)).not.toContain("Schoolreisje");
  });

  const moved = async () => {
    const s = await setup();
    const loui = (await s.store.resolveGroup("6B"))!;
    const { date } = await s.store.createDate({ title: "Studiedag 12 jan", start: "2027-01-12", allDay: true, kind: "study_day", kidId: loui.id, visibility: "work", status: "confirmed" });
    await s.runTriage([mail("move-1", [item("change", "Studiedag 12 jan", { day: 12, month: 1, year: 2027 }, { kind: "study_day", change: { action: "moved", newWhen: { day: 19, month: 1, year: 2027 } } })], "2026-11-20T08:00:00Z", "Studiedag verplaatst")]);
    const linked = (await s.store.listReviewItems("open")).filter((r) => r.target_id === date.id);
    expect(linked).toHaveLength(1);
    return { s, date, review: linked[0]! };
  };

  it("c4: accepting a 'Verplaatst?' item with a new date updates the linked Date and makes no second one", async () => {
    const { s, date, review } = await moved();
    const count = (await s.store.listDates()).length;
    const me = await parent(s);
    const res = await me.post(`review/${review.id}/accept`, { start: "2027-01-19" });
    expect(res.status).toBeLessThan(300);
    const dates = await s.store.listDates();
    expect(dates).toHaveLength(count);
    expect((await s.store.getDate(date.id))!.start.slice(0, 10)).toBe("2027-01-19");
    expect(await s.store.listReviewItems("open")).toHaveLength(0);
  });

  it("c4: discarding a 'Verplaatst?' item leaves the Date unchanged", async () => {
    const { s, date, review } = await moved();
    const me = await parent(s);
    expect((await me.post(`review/${review.id}/discard`)).status).toBeLessThan(300);
    expect(await s.store.getDate(date.id)).toMatchObject({ title: "Studiedag 12 jan", start: "2027-01-12", status: "confirmed" });
    expect(await s.store.listReviewItems("open")).toHaveLength(0);
  });

  it("c5: an accepted item over the Family noise budget is created but held back from invites, and the run data says so", async () => {
    const s = await setup();
    for (let i = 1; i <= 8; i++) await s.store.createDate({ title: `Gezinsdag ${i}`, start: `2026-12-${String(i + 10).padStart(2, "0")}`, allDay: true, kind: "event", visibility: "family", status: "confirmed" });
    await s.runTriage([unsureStudiedag()]);
    const r = await openOne(s);
    const me = await parent(s);
    const acc = await me.post(`review/${r.id}/accept`, { start: "2026-12-21", visibility: "family" });
    expect(acc.status).toBeLessThan(300);
    expect((await s.store.listDates()).filter((d) => d.title === "Studiedag, jaar onduidelijk")).toHaveLength(1);
    expect(s.t.standins.calendar.events.filter((e: any) => JSON.stringify(e).includes("Studiedag, jaar onduidelijk"))).toHaveLength(0);
    const runs = runsOf((await me.get("runs")).body);
    expect(num(findKey(runs, /held_?back|heldBack|vastgehouden/i))).toBeGreaterThanOrEqual(1);
  });
});

describe("HC-8b run reports", () => {
  it("c6: Klassenbrief 4 run shows status success, 1 mail read, 2 test Dates (titles), 2 practise Cards, 0 invites, dropped, tokens", async () => {
    const s = await setup();
    await s.runTriage([klassenbrief4()]);
    const me = await parent(s);
    const res = await me.get("runs");
    expect(res.status).toBe(200);
    const run = runsOf(res.body)[0];
    expect(run.status).toBe("success");
    const text = JSON.stringify(run);
    expect(text).toContain("Topografie Groningen");
    expect(text).toContain("Engels song 5");
    expect(num(findKey(run, /^(processed|read|gelezen)$/i))).toBe(1);
    expect(num(findKey(run, /^cards$/i))).toBe(2);
    const inv = findKey(run, /^invites(Created)?$/i);
    expect(num(inv && typeof inv === "object" ? inv.created : inv)).toBe(0);
    expect(num(findKey(run, /^dropped/i))).toBe(8);
    expect(text).toMatch(/\b100\b/);
    expect(text).toMatch(/\b50\b/);
  });

  it("c7: a run where one mail failed to parse is 'gedeeltelijk mislukt' with a Dutch reason and still shows the other results", async () => {
    const s = await setup();
    const { runId } = await s.startRun();
    await s.postMail(runId, { ...mail("ok-1", [item("test", "Rekenen hoofdstuk 3", { day: 10, month: 12 }, { kind: "test" })]), from: "school@example.test" } as any);
    const err = await s.call("POST", `/runs/${runId}/errors`, { messageId: "bad-1", code: "parse" });
    expect(err.status).toBeLessThan(300);
    await s.finish(runId);
    const me = await parent(s);
    const run = runsOf((await me.get("runs")).body)[0];
    expect(run.status).toBe("gedeeltelijk mislukt");
    const reason = findKey(run, /^(reason|reden)$/i);
    expect(typeof reason).toBe("string");
    expect((reason as string).length).toBeGreaterThan(10);
    expect(JSON.stringify(run)).toContain("Rekenen hoofdstuk 3");
  });

  it("c8: a week with 6 triage runs gives exactly one digest triage line with correct totals", async () => {
    const s = await setup("2026-11-23T07:00:00+01:00"); // Monday
    for (let i = 0; i < 6; i++) {
      s.t.clock.set(`2026-11-${23 + i}T07:00:00+01:00`);
      await s.runTriage([mail(`wk-${i}`, [item("date", `Weekdag ${i}`, { day: 10 + i, month: 12, year: 2026 }, { kind: "event" })], `2026-11-${23 + i}T05:00:00Z`)]);
    }
    s.t.clock.set("2026-11-29T10:00:00+01:00");
    const me = await parent(s);
    const res = await me.get("runs/digest");
    expect(res.status).toBe(200);
    const lines: string[] = (res.body?.lines ?? res.body ?? []).map((l: any) => (typeof l === "string" ? l : l.text));
    const tri = lines.filter((l) => /^Triage:/.test(l));
    expect(tri).toHaveLength(1);
    expect(tri[0]).toMatch(/\b6 runs\b/);
    expect(tri[0]).toMatch(/\b6 mails\b/);
    expect(tri[0]).toMatch(/\b6 Dates\b/);
    expect(tri[0]).toMatch(/\b0 Cards\b/);
    expect(tri[0]).toMatch(/\b0 te controleren\b/);
  });

  const lastReportAge = async (hours: number) => {
    const s = await setup("2026-11-29T10:00:00Z");
    const fin = new Date(Date.parse("2026-11-29T10:00:00Z") - hours * 3600_000);
    const rep = await s.store.createRunReport({ automation: "triage", startedAt: new Date(fin.getTime() - 60_000).toISOString() });
    await s.store.updateRunReport(rep.id, { finishedAt: fin.toISOString(), status: "success" });
    const me = await parent(s);
    return { s, me, overview: async () => JSON.stringify((await me.get("overview")).body) };
  };

  it("c9: a triage report 37 hours old shows the warning on Overzicht; 35 hours does not; a new successful report clears it", async () => {
    const old = await lastReportAge(37);
    expect(await old.overview()).toContain("Triage heeft al meer dan 36 uur niet gedraaid.");
    await old.s.runTriage([mail("fresh-1", [])]);
    expect(await old.overview()).not.toContain("meer dan 36 uur");
    const fresh = await lastReportAge(35);
    expect(await fresh.overview()).not.toContain("meer dan 36 uur");
  });

  it("c10: stored run reports contain no sentence from the fixture mail bodies", async () => {
    const s = await setup();
    await s.runTriage([klassenbrief4()]);
    const body = readFileSync(new URL("../../../src/features/triage/fixtures/klassenbrief-4.txt", import.meta.url), "utf8");
    const sentences = body.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length >= 30);
    expect(sentences.length).toBeGreaterThan(3);
    const me = await parent(s);
    const runsRes = await me.get("runs");
    expect(runsRes.status).toBe(200);
    const shown = JSON.stringify(runsRes.body);
    const stored = JSON.stringify(await s.store.listRunReports());
    for (const sen of sentences) { expect(shown).not.toContain(sen); expect(stored).not.toContain(sen); }
  });

  it("c11: with no review items and no runs the screens return a Dutch empty state", async () => {
    const s = await setup();
    const me = await parent(s);
    const q = await me.get("review");
    expect(q.status).toBe(200);
    expect(num(q.body?.items ?? q.body)).toBe(0);
    expect(JSON.stringify(q.body)).toMatch(/geen|niets|leeg/i);
    const r = await me.get("runs");
    expect(r.status).toBe(200);
    expect(runsOf(r.body)).toHaveLength(0);
    expect(JSON.stringify(r.body)).toMatch(/geen|niets|nog niet|leeg/i);
  });
});
