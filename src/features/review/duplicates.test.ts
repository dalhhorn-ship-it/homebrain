// HC-51: near-duplicate proposals end to end through the public APIs: triage holds, Controleren decides.
import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp, TEST_AUTOMATION_TOKEN } from "../../platform/testing";
import { standinAuth } from "../auth/provider";

const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? null;
const auth = { Authorization: `Bearer ${TEST_AUTOMATION_TOKEN}`, "Content-Type": "application/json" };
beforeEach(() => { standinAuth.signedInAs = null; });

async function setup() {
  const t = createTestApp({ now: "2026-11-29T10:00:00Z" });
  standinAuth.signedInAs = "parent-a@example.test";
  const login = await t.request("/auth/login");
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, "__Host-hc_oauth")! } });
  const cookie = cookieOf(cb, "__Host-hc_session")!;
  const store = createStore(t.db, t.clock);
  const app = (path: string, body?: unknown) => t.request(`/api/app${path}`, body === undefined
    ? { headers: { Cookie: cookie } }
    : { method: "POST", body: JSON.stringify(body), headers: { Cookie: cookie, "Content-Type": "application/json", Origin: "http://localhost" } });
  let n = 0;
  const mail = async (item: Record<string, unknown>, group?: string) => {
    const run = await (await t.request("/api/automation/v1/runs", { method: "POST", headers: auth, body: JSON.stringify({ automation: "triage" }) })).json() as { runId: string };
    const body = { messageId: `m${++n}`, from: "school@example.test", subject: "", sentAt: "2026-11-20T08:00:00Z",
      proposal: { summary: ["a", "b", "c"], ...(group ? { group } : {}), items: [{ type: "test", confidence: 0.95, when: { day: 7, month: 12 }, ...item }] } };
    const res = await t.request(`/api/automation/v1/runs/${run.runId}/mails`, { method: "POST", headers: auth, body: JSON.stringify(body) });
    expect(res.status).toBe(200);
    await t.request(`/api/automation/v1/runs/${run.runId}/finish`, { method: "POST", headers: auth, body: JSON.stringify({ tokensIn: 0, tokensOut: 0, leftOver: 0 }) });
    return { run: run.runId, result: await res.json() as Record<string, number> };
  };
  const reviews = async () => ((await (await app("/review")).json()) as { items: any[] }).items.filter((i) => i.reason === "possible_duplicate");
  const cards = async () => (await store.listCards()).filter((c) => c.type === "oefenen");
  return { t, store, app, mail, reviews, cards };
}
const TOPO = { title: "Topografie 'Groningen'" };

describe("possible duplicates (HC-51)", () => {
  it("holds a near-match without Date or Cards, once, and counts it apart from duplicates", async () => {
    const s = await setup();
    await s.mail(TOPO, "Groep 6B");
    const second = await s.mail({ title: "Topografie Groningen groep 6" });
    expect(second.result.possibleDuplicates).toBe(1);
    expect(second.result.duplicates).toBe(0);
    expect(await s.store.listDates()).toHaveLength(1);
    expect(await s.cards()).toHaveLength(3);
    const [item] = await s.reviews();
    expect(item.duplicate.existing.title).toBe("Topografie 'Groningen'");
    expect(item.duplicate.existing.hasPracticeCards).toBe(true);
    // a re-run of the same content (new message id) adds nothing and counts nothing new
    const again = await s.mail({ title: "Topografie Groningen groep 6" });
    expect(again.result.possibleDuplicates ?? 0).toBe(0);
    expect(again.result.duplicates).toBe(1); // the held pair only (nothing else was created)
    expect(await s.reviews()).toHaveLength(1);
    const runs = (await (await s.app("/runs")).json() as { runs: { id: string; made: { possibleDuplicates: number } }[] }).runs;
    expect(runs.find((r) => r.id === second.run)!.made.possibleDuplicates).toBe(1);
    expect(runs.find((r) => r.id === again.run)!.made.possibleDuplicates).toBe(0);
  });

  it("an exact match stays a silent duplicate; different known kids and different days are created", async () => {
    const s = await setup();
    await s.mail(TOPO, "Groep 6B");
    expect((await s.mail(TOPO, "Groep 6B")).result.duplicates).toBe(4); // the Date and its three cards, as before
    await s.mail(TOPO, "Groep 1/2B");
    await s.mail({ ...TOPO, when: { day: 8, month: 12 } }, "Groep 6B");
    expect(await s.reviews()).toHaveLength(0);
    expect(await s.store.listDates()).toHaveLength(3);
  });

  it("Samenvoegen fills kid and time, keeps what is there, adds a link, creates no second Date and no extra cards", async () => {
    const s = await setup();
    await s.mail({ title: "Engels song 5" });
    await s.mail({ title: "Engels song 5", when: { day: 7, month: 12, time: "09:00" } }, "Groep 6B");
    const [item] = await s.reviews();
    expect(item.duplicate.fill).toEqual(expect.arrayContaining(["kind", "tijd"]));
    expect((await s.app(`/review/${item.id}/discard`, {})).status).toBe(400);
    expect((await s.app(`/review/${item.id}/accept`, {})).status).toBe(400);
    expect((await s.app(`/review/${item.id}/accept`, { decision: "merge", edit: { title: "x" } })).status).toBe(400);
    expect(await s.reviews()).toHaveLength(1);
    const before = (await s.cards()).length;
    expect((await s.app(`/review/${item.id}/accept`, { decision: "merge" })).status).toBe(200);
    expect((await s.app(`/review/${item.id}/accept`, { decision: "merge" })).status).toBe(404);
    const dates = await s.store.listDates();
    expect(dates).toHaveLength(1);
    expect(dates[0]).toMatchObject({ kid_id: "loui", all_day: false, title: "Engels song 5" });
    expect(Date.parse(dates[0]!.start)).toBe(Date.parse("2026-12-07T08:00:00Z"));
    expect(await s.store.sourceLinks("date", dates[0]!.id)).toHaveLength(2);
    expect((await s.cards()).length).toBe(before);
    expect((await s.mail({ title: "Engels song 5", when: { day: 7, month: 12, time: "09:00" } }, "Groep 6B")).result.possibleDuplicates ?? 0).toBe(0);
    expect(await s.reviews()).toHaveLength(0);
  });

  it("an all-day Date and a timed copy with the same key is a question, not a silent duplicate", async () => {
    const s = await setup();
    await s.mail(TOPO, "Groep 6B");
    const r = await s.mail({ ...TOPO, when: { day: 7, month: 12, time: "09:00" } }, "Groep 6B");
    expect(r.result.possibleDuplicates).toBe(1);
    const [item] = await s.reviews();
    expect(item.duplicate.fill).toContain("tijd");
    expect(await s.store.listDates()).toHaveLength(1);
    const again = await s.mail({ ...TOPO, when: { day: 7, month: 12, time: "09:00" } }, "Groep 6B");
    expect(again.result.possibleDuplicates ?? 0).toBe(0);
    expect(await s.reviews()).toHaveLength(1);
  });

  it("Apart houden of an all-day Date and its timed copy (same key) still creates the new Date, with its own cards", async () => {
    const s = await setup();
    await s.mail(TOPO, "Groep 6B");
    await s.mail({ ...TOPO, when: { day: 7, month: 12, time: "09:00" } }, "Groep 6B");
    const [item] = await s.reviews();
    expect((await s.app(`/review/${item.id}/accept`, { decision: "apart" })).status).toBe(200);
    const dates = await s.store.listDates();
    expect(dates).toHaveLength(2);
    expect(new Set(dates.map((d) => d.dedup_key)).size).toBe(2);
    const fresh = dates.find((d) => !d.all_day)!;
    const mine = (await s.cards()).filter((c) => c.test_date_id === fresh.id);
    expect(mine).toHaveLength(3);
    expect(await s.cards()).toHaveLength(6);
    await s.mail({ ...TOPO, when: { day: 7, month: 12, time: "09:00" } }, "Groep 6B");
    expect(await s.reviews()).toHaveLength(0);
    expect(await s.store.listDates()).toHaveLength(2);
  });

  it("a merge whose kid clashes with another Date answers 409 with a Dutch message and the item stays open", async () => {
    const s = await setup();
    await s.mail({ title: "Engels song 5" });
    await s.mail({ title: "Engels song 5" }, "Groep 6B"); // held: same day, no kid vs Loui? existing has no kid
    const [item] = await s.reviews();
    // another Date already holds the key the merged Date would get (kid Loui)
    await s.store.createDate({ title: "Engels song 5", kind: "test", start: "2026-12-07", allDay: true, kidId: "loui", status: "confirmed" });
    const res = await s.app(`/review/${item.id}/accept`, { decision: "merge" });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { message: string }).message).toBe("Samenvoegen kan niet: er bestaat al een gelijk item. Kies Apart houden.");
    expect(await s.reviews()).toHaveLength(1);
  });

  it("Samenvoegen creates the practice cards an existing test lacks", async () => {
    const s = await setup();
    const { date } = await s.store.createDate({ title: "Topografie Groningen", kind: "test", start: "2026-12-07", allDay: true, status: "confirmed" });
    expect(await s.cards()).toHaveLength(0);
    await s.mail(TOPO, "Groep 6B");
    const [item] = await s.reviews();
    expect(item.duplicate.fill).toContain("oefenkaarten");
    await s.app(`/review/${item.id}/accept`, { decision: "merge" });
    const made = await s.cards();
    expect(made).toHaveLength(3);
    expect(made.every((c) => c.test_date_id === date.id)).toBe(true);
  });

  it("Apart houden creates the item with its cards and the pair is not asked again", async () => {
    const s = await setup();
    await s.mail(TOPO, "Groep 6B");
    await s.mail({ title: "Topografie Groningen" });
    const [item] = await s.reviews();
    expect((await s.app(`/review/${item.id}/accept`, { decision: "apart" })).status).toBe(200);
    expect(await s.store.listDates()).toHaveLength(2);
    expect(await s.cards()).toHaveLength(6);
    // no kid and no group: no unknown_group flag
    expect((await s.store.listReviewItems("open")).filter((r) => r.reason === "unknown_group")).toHaveLength(0);
    expect((await s.mail({ title: "Topografie Groningen" })).result.possibleDuplicates ?? 0).toBe(0);
    expect(await s.reviews()).toHaveLength(0);
    expect(await s.store.listDates()).toHaveLength(2);
  });

  it("a deleted existing Date leaves the proposal open: Samenvoegen is refused, Apart houden works", async () => {
    const s = await setup();
    await s.mail(TOPO, "Groep 6B");
    await s.mail({ title: "Topografie Groningen" });
    const [dup] = await s.reviews();
    const existing = (await s.store.listDates())[0]!;
    const cancel = await s.store.createReviewItem({ targetType: "date", targetId: existing.id, reason: "Geannuleerd?: Topografie" });
    expect((await s.app(`/review/${cancel.id}/accept`, {})).status).toBe(200);
    const [still] = await s.reviews();
    expect(still.id).toBe(dup.id);
    expect(still.targetMissing).toBe(true);
    expect(still.duplicate.existing).toBeNull();
    expect((await s.app(`/review/${dup.id}/accept`, { decision: "merge" })).status).toBe(400);
    expect((await s.app(`/review/${dup.id}/accept`, { decision: "apart" })).status).toBe(200);
    expect(await s.store.listDates()).toHaveLength(1);
  });

  it("a decision on any other reason is refused", async () => {
    const s = await setup();
    const { date } = await s.store.createDate({ title: "X", kind: "event", start: "2026-12-07", allDay: true });
    const it = await s.store.createReviewItem({ targetType: "date", targetId: date.id, reason: "low_confidence" });
    expect((await s.app(`/review/${it.id}/accept`, { decision: "merge" })).status).toBe(400);
  });
});
