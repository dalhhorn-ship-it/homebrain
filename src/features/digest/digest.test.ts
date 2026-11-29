import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { runDigest } from "./server";
import { standinSender, type Outbox } from "./sender";

const SUN = "2026-12-06T18:00:00Z"; // 19:00 Amsterdam

function setup(now = SUN, env = {}) {
  const t = createTestApp({ now, env });
  const outbox: Outbox = { sent: [] };
  const sender = standinSender(outbox, ["parent-a@example.test", "parent-b@example.test"]);
  const ctx = { env: t.env, db: t.db, clock: t.clock };
  return { t, outbox, sender, ctx, store: createStore(t.db, t.clock) };
}

describe("runDigest", () => {
  it("sends one per parent at Sunday 19:00, nothing at 18:59 or other days, and is idempotent", async () => {
    const s = setup("2026-12-06T17:59:00Z");
    expect(await runDigest(s.ctx, s.sender)).toBe(0);
    s.t.clock.set("2026-12-07T18:00:00Z");
    expect(await runDigest(s.ctx, s.sender)).toBe(0);
    s.t.clock.set(SUN);
    expect(await runDigest(s.ctx, s.sender)).toBe(2);
    expect(s.outbox.sent.map((m) => m.to).sort()).toEqual(["parent-a@example.test", "parent-b@example.test"]);
    s.t.clock.set("2026-12-06T18:15:00Z");
    expect(await runDigest(s.ctx, s.sender)).toBe(0);
    expect(s.outbox.sent).toHaveLength(2);
  });

  it("builds from the store: own cards first, news headlines, review count, run lines", async () => {
    const s = setup();
    await s.store.createCard({ title: "Dan taak", owner: "Dan", systemKey: "a" } as never);
    await s.store.createCard({ title: "Partner taak", owner: "Partner", systemKey: "b" } as never);
    s.t.clock.set("2026-12-03T10:00:00Z");
    await s.store.createSummary({ text: "Schoolreisje gepland. Meer tekst." });
    await s.store.createReviewItem({ targetType: "summary", targetId: "x", reason: "unknown_group" });
    const r = await s.store.createRunReport({ automation: "triage" });
    await s.store.updateRunReport(r.id, { finishedAt: "2026-12-03T10:01:00Z", status: "error", errors: ["m1:timeout"], tokensIn: 10, tokensOut: 5 });
    s.t.clock.set(SUN);
    const bodies: { to: string; text: string }[] = [];
    await runDigest(s.ctx, { send: async (m) => { bodies.push(m); } });
    const b = bodies.find((m) => m.to === "parent-b@example.test")!.text;
    expect(b.indexOf("Partner taak")).toBeLessThan(b.indexOf("Dan taak"));
    expect(b).toContain("Schoolreisje gepland.");
    expect(b).not.toContain("Meer tekst");
    expect(b).toContain("1 item wacht op controle");
    expect(b).toContain("FOUT Triage");
    expect(b).toContain("15 tokens");
  });

  it("refuses without PARENTS config and rejects outside recipients", async () => {
    const s = setup(SUN, { PARENTS: undefined });
    await expect(runDigest(s.ctx, s.sender)).rejects.toThrow(/PARENTS/);
    await expect(s.sender.send({ to: "evil@example.test", subject: "s", text: "t", html: "h" })).rejects.toThrow(/not in PARENTS/);
  });

  it("records a failure in the run report and retries within the hour", async () => {
    const s = setup();
    let fail = true;
    const flaky = { send: async (m: { to: string; subject: string; text: string; html: string }) => { if (fail) throw new Error("x"); await s.sender.send(m); } };
    expect(await runDigest(s.ctx, flaky)).toBe(0);
    expect((await s.store.listRunReports()).find((r) => r.automation === "digest")?.status).toBe("error");
    fail = false;
    s.t.clock.set("2026-12-06T18:15:00Z");
    expect(await runDigest(s.ctx, flaky)).toBe(2);
  });

  it("default sender is the stand-in and refuses in production", async () => {
    const s = setup(SUN, { ENVIRONMENT: "production" });
    await expect(runDigest(s.ctx)).rejects.toThrow(/production/);
    const ok = setup();
    expect(await runDigest(ok.ctx)).toBe(2);
  });
});

describe("review fixes", () => {
  it("keeps the newsletter window for a retrying parent after the other succeeded", async () => {
    const s = setup();
    s.t.clock.set("2026-12-03T10:00:00Z");
    await s.store.createSummary({ text: "Nieuwsbrief kop." });
    s.t.clock.set(SUN);
    let failB = true;
    const bodies: { to: string; text: string }[] = [];
    const snd = { send: async (m: { to: string; subject: string; text: string; html: string }) => {
      if (m.to === "parent-b@example.test" && failB) throw new Error("x");
      bodies.push(m);
    } };
    await runDigest(s.ctx, snd);
    failB = false;
    s.t.clock.set("2026-12-06T18:15:00Z");
    await runDigest(s.ctx, snd);
    const a = bodies.find((m) => m.to === "parent-a@example.test")!.text;
    const b = bodies.find((m) => m.to === "parent-b@example.test")!.text;
    expect(a).toContain("Nieuwsbrief kop.");
    expect(b).toContain("Nieuwsbrief kop.");
  });

  it("finishes the run report when building throws", async () => {
    const s = setup();
    const orig = s.t.db.prepare.bind(s.t.db);
    s.t.db.prepare = ((sql: string) => { if (sql.includes("FROM summaries")) throw new Error("boom"); return orig(sql); }) as never;
    await expect(runDigest(s.ctx, s.sender)).rejects.toThrow("boom");
    const r = (await s.store.listRunReports()).find((x) => x.automation === "digest")!;
    expect(r.finished_at).not.toBeNull();
    expect(r.status).toBe("error");
  });
});
