// HC-51 acceptance (PRD bso-approval-in-agenda, criteria 1-3 and 5-9 through the API; 4 and 5 rendering in ui.test.ts).
// New interface names (chosen here, the PRD leaves them open): item {type:"change", change:{action:"approved"}}, date view field
// `approvedAt: string|null`, POST /api/app/dates/:id/approve, POST /api/app/dates/:id/unapprove.
import { describe, expect, it } from "vitest";
import { setup, TITLE, type S } from "./helpers";

const links = async (s: S, id: string) => JSON.stringify(await s.store.sourceLinks("date", id));
const dateCount = async (s: S) => (await s.store.listDates()).length;

describe("HC-51 approval by mail (automation API, views, review)", () => {
  it("c1: a change/approved proposal with confidence 0.9 confirms the proposed Date, sets approvedAt and links the approval mail", async () => {
    const s = await setup();
    const d = await s.seed();
    const run = await s.runTriage([s.mail("goedkeuring-1", TITLE, 0.9)]);
    expect(run.posts[0]!.status).toBeLessThan(300);
    const v = await s.viewOf(d.id);
    expect(v.status).toBe("confirmed");
    expect(typeof v.approvedAt).toBe("string");
    expect(v.approvedAt).toBeTruthy();
    expect(await links(s, d.id)).toContain("goedkeuring-1");
    expect(await dateCount(s)).toBe(1);
    expect((await s.open()).filter((r) => /Goedgekeurd/.test(r.reason))).toHaveLength(0);
  });

  it("c2: confidence 0.5 leaves the Date proposed and queues a 'Goedgekeurd?' review item; accepting it equals c1", async () => {
    const s = await setup();
    const d = await s.seed();
    await s.runTriage([s.mail("goedkeuring-2", TITLE, 0.5)]);
    let v = await s.viewOf(d.id);
    expect(v.status).toBe("proposed");
    expect(v.approvedAt ?? null).toBeNull();
    const rev = (await s.open()).filter((r) => /Goedgekeurd\?/.test(r.reason));
    expect(rev).toHaveLength(1);
    expect(rev[0]!.target_type).toBe("date");
    expect(rev[0]!.target_id).toBe(d.id);
    const acc = await s.app("POST", `review/${rev[0]!.id}/accept`, {});
    expect(acc.status).toBeLessThan(300);
    v = await s.viewOf(d.id);
    expect(v.status).toBe("confirmed");
    expect(v.approvedAt).toBeTruthy();
    expect(await links(s, d.id)).toContain("goedkeuring-2");
    expect(await dateCount(s)).toBe(1);
  });

  it("c3: no fitting Date gives one 'Goedgekeurd (geen Date gevonden): <titel>' review item and creates no Date", async () => {
    const s = await setup();
    await s.runTriage([s.mail("goedkeuring-3", "Zwemles extra", 0.9)]);
    expect(await dateCount(s)).toBe(0);
    const rev = (await s.open()).filter((r) => /Goedgekeurd/.test(r.reason));
    expect(rev).toHaveLength(1);
    expect(rev[0]!.reason).toContain("Goedgekeurd (geen Date gevonden): Zwemles extra");
  });

  it("c6: posting the same approval twice equals once: one source link, one review item, same state", async () => {
    const s = await setup();
    const d = await s.seed();
    await s.runTriage([s.mail("goedkeuring-6", TITLE, 0.9)]);
    const link1 = await links(s, d.id); const approvedAt = (await s.viewOf(d.id)).approvedAt;
    const run = await s.startRun();
    const again = await s.postMail(run.runId, s.mail("goedkeuring-6", TITLE, 0.9));
    expect(again.status).toBeLessThan(500);
    await s.finish(run.runId);
    // a second mail (other messageId) carrying the same approval is also a no-op on the outcome
    await s.runTriage([s.mail("goedkeuring-6b", TITLE, 0.9)]);
    const v = await s.viewOf(d.id);
    expect(v.status).toBe("confirmed");
    expect(v.approvedAt).toBeTruthy();
    expect(await links(s, d.id).then((x) => (x.match(/goedkeuring-6\b/g) ?? []).length)).toBe((link1.match(/goedkeuring-6\b/g) ?? []).length);
    expect(approvedAt).toBeTruthy();
    expect(await dateCount(s)).toBe(1);
    expect(await s.open()).toHaveLength(0);

    // low confidence twice: still a single review item
    const s2 = await setup();
    await s2.seed();
    await s2.runTriage([s2.mail("lage-1", TITLE, 0.5)]);
    const r2 = await s2.startRun();
    await s2.postMail(r2.runId, s2.mail("lage-1", TITLE, 0.5));
    await s2.finish(r2.runId);
    expect((await s2.open()).filter((r) => /Goedgekeurd\?/.test(r.reason))).toHaveLength(1);
  });

  it("c7: a rejected Date is not silently overwritten; a review item appears", async () => {
    const s = await setup();
    const d = await s.seed({ status: "rejected" });
    await s.runTriage([s.mail("goedkeuring-7", TITLE, 0.9)]);
    expect((await s.store.getDate(d.id))!.status).toBe("rejected");
    const rows = await s.store.listDates();
    expect(rows).toHaveLength(1);
    expect((await s.open()).length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify((await s.calendar()).filter((x) => x.id === d.id && x.status === "confirmed"))).toBe("[]");
  });

  it("c8: match by date + kid + 'bso'/'opvang' in the title when the title differs; two candidates approve neither and give one summary review item", async () => {
    const s = await setup();
    const d = await s.seed();
    await s.runTriage([s.mail("goedkeuring-8", "Aanvraag extra opvang", 0.9)]);
    const v = await s.viewOf(d.id);
    expect(v.status).toBe("confirmed");
    expect(v.approvedAt).toBeTruthy();

    const s2 = await setup();
    const a = await s2.seed();
    const b = await s2.seed({ title: "BSO extra middag Edial" });
    await s2.runTriage([s2.mail("goedkeuring-8b", "Aanvraag extra opvang", 0.9)]);
    for (const x of [a, b]) {
      const view = await s2.viewOf(x.id);
      expect(view.status).toBe("proposed");
      expect(view.approvedAt ?? null).toBeNull();
    }
    expect(await dateCount(s2)).toBe(2);
    expect((await s2.open()).filter((r) => /Goedgekeurd/.test(r.reason))).toHaveLength(1);
  });
});

describe("HC-51 manual approval", () => {
  for (const from of ["proposed", "confirmed"] as const) {
    it(`c9: 'Markeer als goedgekeurd' on a ${from} Date confirms it with approvedAt and no source link; 'Goedkeuring weghalen' clears only approvedAt`, async () => {
      const s = await setup();
      const d = await s.seed({ status: from });
      const before = await links(s, d.id);
      const r = await s.app("POST", `dates/${d.id}/approve`, {});
      expect(r.status).toBeLessThan(300);
      let v = await s.viewOf(d.id);
      expect(v.status).toBe("confirmed");
      expect(v.approvedAt).toBeTruthy();
      expect(await links(s, d.id)).toBe(before);
      // idempotent
      expect((await s.app("POST", `dates/${d.id}/approve`, {})).status).toBeLessThan(300);
      expect((await s.viewOf(d.id)).status).toBe("confirmed");
      const u = await s.app("POST", `dates/${d.id}/unapprove`, {});
      expect(u.status).toBeLessThan(300);
      v = await s.viewOf(d.id);
      expect(v.status).toBe("confirmed");
      expect(v.approvedAt ?? null).toBeNull();
    });
  }

  it("c9: the approve routes need a parent session and return 404 for an unknown Date", async () => {
    const s = await setup();
    const d = await s.seed();
    const anon = await s.t.request(`/api/app/dates/${d.id}/approve`, { method: "POST", headers: { origin: "http://localhost", "content-type": "application/json" }, body: "{}" });
    expect(anon.status).toBeGreaterThanOrEqual(401);
    expect(anon.status).toBeLessThan(500);
    expect((await s.store.getDate(d.id))!.status).toBe("proposed");
    expect((await s.app("POST", "dates/nope-123/approve", {})).status).toBe(404);
    // with a valid session a known Date is approved (needs the new route)
    expect((await s.app("POST", `dates/${d.id}/approve`, {})).status).toBeLessThan(300);
    expect((await s.viewOf(d.id)).approvedAt).toBeTruthy();
  });
});
