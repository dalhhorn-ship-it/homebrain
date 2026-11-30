// HC-16 rollback plan: PAUSED kill switches stop invites, digest, ingest (automation API) and wall without deleting secrets.
import { afterEach, describe, expect, it, vi } from "vitest";
import { jobPaused, paused, type Env } from "./env";
import { applyMigrations } from "./platform/migrate";
import { NodeSqliteDb } from "./platform/node-sqlite";
import { createTestApp, TEST_AUTOMATION_TOKEN } from "./platform/testing";
import worker from "./worker";

const base = { DB: {} as Env["DB"] } as Env;
afterEach(() => vi.restoreAllMocks());

describe("PAUSED parsing", () => {
  it("is off by default and matches listed switches case-insensitively", () => {
    expect(paused(base, "invites")).toBe(false);
    const env = { ...base, PAUSED: " Invites , wall" };
    expect(paused(env, "invites")).toBe(true);
    expect(paused(env, "wall")).toBe(true);
    expect(paused(env, "ingest")).toBe(false);
  });
  it("maps jobs to switches; unrelated jobs are never paused", () => {
    const env = { ...base, PAUSED: "invites,digest" };
    expect(jobPaused(env, "invites")).toBe(true);
    expect(jobPaused(env, "sunday-digest")).toBe(true);
    expect(jobPaused(env, "rollover")).toBe(false);
    expect(jobPaused(env, "weekmail")).toBe(false); // its own switch (ADR 0016): digest does not stop it
    expect(jobPaused({ ...base, PAUSED: "weekmail" }, "weekmail")).toBe(true);
    expect(jobPaused({ ...base, PAUSED: "weekmail" }, "sunday-digest")).toBe(false);
  });
});

describe("zone switches", () => {
  const auto = { Authorization: `Bearer ${TEST_AUTOMATION_TOKEN}`, "Content-Type": "application/json" };
  const start = (t: ReturnType<typeof createTestApp>, headers: Record<string, string>) =>
    t.request("/api/automation/v1/runs", { method: "POST", headers, body: '{"automation":"triage"}' });
  it("ingest: automation API answers 503 when paused, but still 401 without the token", async () => {
    const t = createTestApp({ env: { PAUSED: "ingest" } });
    expect((await start(t, auto)).status).toBe(503);
    expect((await start(t, { "Content-Type": "application/json" })).status).toBe(401);
    expect((await start(createTestApp(), auto)).status).toBe(201);
  });
  it("wall: wall API answers 503 when paused", async () => {
    const h = { headers: { Authorization: "Bearer " + "a".repeat(32) } };
    expect((await createTestApp({ env: { PAUSED: "wall" } }).request("/api/wall/week", h)).status).toBe(503);
    expect((await createTestApp().request("/api/wall/week", h)).status).toBe(401);
  });
});

describe("cron loop honours job switches", () => {
  it("skips paused jobs and still runs the rest", async () => {
    const lines: string[] = [];
    vi.spyOn(console, "log").mockImplementation((l: string) => { lines.push(l); });
    const db = new NodeSqliteDb();
    applyMigrations(db);
    const env = { DB: db, ENVIRONMENT: "test", ADAPTERS: "standin", AUTH_PROVIDER: "standin", PAUSED: "invites,digest,weekmail" } as Env;
    await worker.scheduled({}, env);
    const skipped = lines.filter((l) => l.includes("job_paused")).map((l) => JSON.parse(l).id).sort();
    expect(skipped).toEqual(["invites", "sunday-digest", "weekmail"]);
    const ran = (await db.prepare("SELECT automation FROM run_reports").all<{ automation: string }>()).results.map((r) => r.automation);
    expect(ran).not.toContain("invites");
    expect(ran).toContain("holiday-import");
  });
});
