import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { standinAuth } from "../auth/provider";
import { buildRunList, cleanError, watchStatus, weeklyLines } from "./domain/runs";
import { feature } from "./server";
import { weeklyRunSummary } from "./summary";

type T = ReturnType<typeof createTestApp>;
const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? null;
async function signIn(t: T): Promise<string> {
  standinAuth.signedInAs = "parent-a@example.test";
  const login = await t.request("/auth/login");
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, "__Host-hc_oauth")! } });
  return cookieOf(cb, "__Host-hc_session")!;
}
async function addRun(t: T, automation: string, startedAt: string, finishedAt: string | null, status: string, counts: Record<string, number> = {}, errors: string[] = []) {
  const s = createStore(t.db, t.clock);
  const r = await s.createRunReport({ automation, startedAt });
  await s.updateRunReport(r.id, { finishedAt: finishedAt ?? undefined, status, counts, errors, tokensIn: 100, tokensOut: 20 });
  return r.id;
}

beforeEach(() => { standinAuth.signedInAs = null; });

describe("runs API", () => {
  it("denies without a session", async () => {
    const t = createTestApp();
    expect((await t.request("/api/app/runs")).status).toBe(401);
    expect((await t.request("/api/app/runs/watch")).status).toBe(401);
  });

  it("lists runs newest first with details, counts only", async () => {
    const t = createTestApp({ now: "2026-09-21T10:00:00Z" });
    await addRun(t, "triage", "2026-09-20T06:00:00Z", "2026-09-20T06:01:30Z", "partial", { mails: 4, skipped: 1, dates: 2, cards: 1, review: 1, dropped: 3 }, ["msg-1:bad_json"]);
    await addRun(t, "holiday-import", "2026-09-21T03:00:00Z", "2026-09-21T03:00:02Z", "ok", { read: 12, created: 3, updated: 0, skipped: 9 });
    const c = await signIn(t);
    const res = await t.request("/api/app/runs", { headers: { Cookie: c } });
    const { runs } = await res.json() as { runs: ReturnType<typeof buildRunList> };
    expect(runs.map((r) => r.automation)).toEqual(["holiday-import", "triage"]);
    expect(runs[1]).toMatchObject({ read: 4, skipped: 1, made: { dates: 2, cards: 1, review: 1 }, dropped: 3, durationSeconds: 90, statusLabel: "gedeeltelijk mislukt", tokensIn: 100, errors: ["bad_json"], errorReasons: ["Het antwoord van de assistent was geen geldige JSON."], expandedByDefault: true, heldBackActive: false, dropSplit: { past: 3, boilerplate: 0 } });
    expect(runs[0]).toMatchObject({ read: 12, made: { created: 3 }, label: "Feestdagen" });
  });

  it("serves the watch and shows a warning after 36 h without a finished triage run", async () => {
    const t = createTestApp({ now: "2026-09-21T10:00:00Z" });
    await addRun(t, "triage", "2026-09-20T05:00:00Z", "2026-09-20T05:01:00Z", "ok");
    const c = await signIn(t);
    const get = async () => await (await t.request("/api/app/runs/watch", { headers: { Cookie: c } })).json() as { warning: string | null; message: string | null };
    expect((await get()).warning).toBeNull();
    t.clock.set("2026-09-22T00:00:00Z"); // 42 h
    const w = await get();
    expect(w.warning).toBe("missed");
    expect(w.message).toBe("Triage heeft al meer dan 36 uur niet gedraaid.");
  });
});

describe("watchStatus", () => {
  const row = (automation: string, finished: string | null, status = "ok") =>
    ({ id: finished ?? "x", automation, started_at: "2026-09-01T00:00:00Z", finished_at: finished, status, counts: {}, errors: [], tokens_in: 0, tokens_out: 0 });
  const now = new Date("2026-09-21T12:00:00Z");

  it("is quiet when triage never ran, and ignores other automations and unfinished runs", () => {
    expect(watchStatus([], now).warning).toBeNull();
    expect(watchStatus([row("holiday-import", "2026-09-21T11:00:00Z")], now).warning).toBeNull();
    expect(watchStatus([row("triage", null, "running")], now).warning).toBeNull();
  });
  it("boundary: exactly 36 h is fine, beyond warns", () => {
    expect(watchStatus([row("triage", "2026-09-20T00:00:00Z")], now).warning).toBeNull();
    expect(watchStatus([row("triage", "2026-09-19T23:59:00Z")], now)).toMatchObject({ warning: "missed", hoursSince: 36 });
  });
  it("warns when the latest finished run failed", () => {
    expect(watchStatus([row("triage", "2026-09-21T09:00:00Z", "error"), row("triage", "2026-09-20T09:00:00Z")], now).warning).toBe("failed");
    expect(watchStatus([row("triage", "2026-09-21T09:00:00Z"), row("triage", "2026-09-21T08:00:00Z", "error")], now).warning).toBeNull();
  });
});

describe("weekly summary", () => {
  it("writes one line per automation", async () => {
    const t = createTestApp({ now: "2026-09-27T17:00:00Z" });
    for (let i = 0; i < 6; i++) {
      await addRun(t, "triage", `2026-09-2${i + 1}T06:00:00Z`, `2026-09-2${i + 1}T06:01:00Z`, "ok", { mails: i === 0 ? 14 : 0, dates: i === 0 ? 3 : 0, cards: i === 1 ? 5 : 0, review: i === 2 ? 1 : 0 });
    }
    await addRun(t, "triage", "2026-08-01T06:00:00Z", "2026-08-01T06:01:00Z", "ok", { mails: 99 }); // outside the week
    await addRun(t, "holiday-import", "2026-09-25T03:00:00Z", "2026-09-25T03:00:01Z", "error", { read: 0, created: 0 }, ["bad file"]);
    const lines = await weeklyRunSummary(createStore(t.db, t.clock), t.clock);
    expect(lines).toEqual([
      "Feestdagen: 1 run, 0 gelezen, 0 nieuw, 1 met fouten",
      "Triage: 6 runs, 14 mails, 3 data, 5 taken, 1 te controleren",
    ]);
  });
  it("is empty without runs and uses singular forms", () => {
    expect(weeklyLines([], new Date())).toEqual([]);
    const r = { id: "1", automation: "backfill", started_at: "2026-09-26T00:00:00Z", finished_at: null, status: "running", counts: { mails: 1, cards: 1 }, errors: [], tokens_in: 0, tokens_out: 0 };
    expect(weeklyLines([r], new Date("2026-09-27T00:00:00Z"))).toEqual(["Backfill: 1 run, 1 mail, 0 data, 1 taak, 0 te controleren"]);
  });
});

describe("run details", () => {
  const BODY = "Geachte ouders, het geheime mailbody-fragment 12345";
  it("lists what a run made with titles and sources, senders, and never a mail body", async () => {
    const t = createTestApp({ now: "2026-09-21T10:00:00Z" });
    const store = createStore(t.db, t.clock);
    const runId = await addRun(t, "triage", "2026-09-21T06:00:00Z", "2026-09-21T06:01:00Z", "ok", { mails: 1, dates: 1, cards: 1, review: 1, droppedBoilerplate: 2, dropped: 5, heldBack: 0 });
    await t.db.prepare("INSERT INTO processed_mail (message_id, run_id, outcome, processed_at, sender) VALUES ('m1', ?, 'processed', 'x', 'school@example.test')").bind(runId).run();
    const { date } = await store.createDate({ title: "Toets Frans", start: "2026-10-01", kind: "test", allDay: true, source: { kind: "mail", ref: "m1" } });
    await store.createCard({ title: "Oefenen woordjes", type: "oefenen", systemKey: "k1", source: { kind: "mail", ref: "m1" } });
    await store.createReviewItem({ targetType: "date", targetId: date.id, reason: "unknown_group" });
    await store.createSummary({ text: "Bullet one", groupName: "Klas 4", source: { kind: "mail", ref: "m1" } });
    const c = await signIn(t);
    const text = await (await t.request("/api/app/runs", { headers: { Cookie: c } })).text();
    expect(text).not.toContain(BODY);
    const run = (JSON.parse(text) as { runs: ReturnType<typeof buildRunList> }).runs[0]!;
    expect(run.items).toEqual(expect.arrayContaining([
      { type: "date", title: "Toets Frans", source: "m1" }, { type: "card", title: "Oefenen woordjes", source: "m1" },
      { type: "summary", title: "Klas 4", source: "m1" }, { type: "review", title: "Toets Frans (unknown_group)", source: "m1" },
    ]));
    expect(run.senders).toEqual([{ sender: "school@example.test", count: 1 }]);
    expect(run.dropSplit).toEqual({ past: 3, boilerplate: 2 });
    expect(run.heldBackActive).toBe(true);
    expect(run.expandedByDefault).toBe(false);
  });
  it("shows no senders when none recorded; unknown codes and free text get Dutch fallback", async () => {
    const t = createTestApp();
    await addRun(t, "triage", "2026-09-21T06:00:00Z", "2026-09-21T06:01:00Z", "error", {}, ["m:weird_code", "free text with body: " + BODY]);
    const c = await signIn(t);
    const run = (await (await t.request("/api/app/runs", { headers: { Cookie: c } })).json() as { runs: ReturnType<typeof buildRunList> }).runs[0]!;
    expect(run.senders).toEqual([]);
    expect(run.errorReasons).toEqual(["Onbekende fout", "Onbekende fout"]);
    expect(JSON.stringify(run)).not.toContain(BODY);
  });
});

describe("cleanError", () => {
  it("keeps codes only and caps length", () => {
    expect(cleanError("abc123:bad_json")).toBe("bad_json");
    expect(cleanError("x".repeat(500))).toBe("unknown");
  });
});

describe("missed-run-watch job", () => {
  const job = feature.jobs![0]!;
  const run = async (now: string) => {
    const t = createTestApp({ now });
    await addRun(t, "triage", "2026-09-18T05:00:00Z", "2026-09-18T05:01:00Z", "ok");
    const logs: string[] = [];
    await job.run({ env: t.env, db: t.db, clock: t.clock, log: { info() {}, error: (e) => { logs.push(e); } } });
    return logs;
  };
  it("logs once per local hour using Amsterdam time", async () => {
    expect(await run("2026-09-21T10:05:00Z")).toEqual(["missed_run"]); // 12:05 local
    expect(await run("2026-09-21T10:20:00Z")).toEqual([]);
  });
  it("stays quiet when healthy", async () => {
    const t = createTestApp({ now: "2026-09-18T10:05:00Z" });
    await addRun(t, "triage", "2026-09-18T05:00:00Z", "2026-09-18T05:01:00Z", "ok");
    const logs: string[] = [];
    await job.run({ env: t.env, db: t.db, clock: t.clock, log: { info() {}, error: (e) => { logs.push(e); } } });
    expect(logs).toEqual([]);
  });
});

import { labelOf as labelOfAutomation } from "./domain/runs";
describe("automation labels", () => {
  it("labels invites and digest in Dutch", () => {
    expect(labelOfAutomation("invites")).toBe("Uitnodigingen");
    expect(labelOfAutomation("digest")).toBe("Weekoverzicht");
    expect(labelOfAutomation("weekmail")).toBe("Weekmail");
  });
});
