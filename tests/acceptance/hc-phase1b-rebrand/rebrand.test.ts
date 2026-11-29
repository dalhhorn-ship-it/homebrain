// HC-19 acceptance (PRD hc-phase1b-rebrand). Public surface only: repo text search of src/ and public/, the digest job, the invite publisher
// (calendar stand-in), static shell files, git diff of history docs. Not locked (see manifest questions): c4 print page, c5 'unchanged' (c5 covers
// a route smoke only), c7 (runs the whole suite).
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

const OLD = /home[\s_-]?copilot/i;
// Allowlist: identifiers only, each with a reason. Comment lines are skipped (not user-facing).
const ALLOW: { file: string; reason: string }[] = [{ file: "src/rebrand.test.ts", reason: "the developer guard test must name the old string to search for it" }];
const isComment = (l: string) => /^\s*(\/\/|\/\*|\*|<!--|#)/.test(l);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("HC-19 rebrand to Parent OS", () => {
  it("c1: no user-facing 'Home Copilot' / 'HomeCopilot' string remains in src/ and public/", () => {
    const hits: string[] = [];
    for (const f of [...walk("src"), ...walk("public")]) {
      if (ALLOW.some((a) => a.file === f)) continue;
      readFileSync(f, "utf8").split("\n").forEach((l, i) => { if (OLD.test(l) && !isComment(l)) hits.push(`${f}:${i + 1}: ${l.trim().slice(0, 100)}`); });
    }
    expect(hits).toEqual([]);
  });

  it("c2: the Sunday digest subject and body contain 'Parent OS' and not 'Home Copilot'", async () => {
    const t = createTestApp({ now: "2026-12-06T19:00:00+01:00" });
    t.standins.outbox.sent.length = 0;
    const { features } = await import("../../../src/generated/features.server");
    const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
    const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
    for (const j of jobs.filter((j) => /digest/i.test(`${j.feature} ${j.name}`))) await j.run(ctx as any);
    const sent = t.standins.outbox.sent as any[];
    expect(sent.length).toBeGreaterThan(0);
    for (const m of sent) {
      expect(String(m.subject)).toContain("Parent OS");
      expect(JSON.stringify(m)).not.toMatch(OLD);
    }
  });

  it("c3: invites built for the family and work calendars carry no 'Home Copilot' and no child details in work invites", async () => {
    const WORK = "dan-work@example.test";
    const t = createTestApp({ now: "2026-11-29T10:00:00+01:00", env: { WORK_EMAIL_DAN: WORK } });
    t.standins.calendar.events.length = 0;
    const { createStore } = await import("../../../src/core");
    const { features } = await import("../../../src/generated/features.server");
    const store = createStore(t.db, t.clock);
    await store.createDate({ title: "Studiedag Loui Groep 6B", start: "2026-12-04", allDay: true, kind: "study_day", kidId: "loui", visibility: "work", status: "confirmed" });
    await store.createDate({ title: "Schoolfeest", start: "2026-12-05T10:00:00Z", kind: "event", visibility: "family", status: "confirmed" } as any);
    const jobs = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
    const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
    for (const j of jobs.filter((j) => /invite|publish|calendar/i.test(`${j.feature} ${j.name}`))) await j.run(ctx as any);
    const events = t.standins.calendar.events as any[];
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) expect(JSON.stringify(e)).not.toMatch(OLD);
    for (const e of events.filter((e) => JSON.stringify(e).includes(WORK))) for (const w of ["Loui", "Edial", "6B"]) expect(JSON.stringify(e)).not.toContain(w);
  });

  it("c4: the app shell and manifest are titled 'Parent OS'", () => {
    const index = readFileSync("public/index.html", "utf8");
    expect(index.match(/<title>([^<]*)<\/title>/)![1]).toContain("Parent OS");
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(manifest.name).toContain("Parent OS");
  });

  it("c5: existing routes still answer: sign-in, review, runs, views", async () => {
    const t = createTestApp();
    const cookie = await signIn(t, "parent-a@example.test");
    expect(cookie).not.toBe("");
    for (const p of ["/api/app/review", "/api/app/runs", "/api/app/views/news"]) expect((await t.request(p, { headers: { cookie } })).status, p).toBe(200);
    expect((await t.request("/api/app/review", { redirect: "manual" })).status).not.toBe(200);
  });

  it("c6: docs/reference and the ADRs are not modified relative to the mission base", () => {
    const out = execFileSync("git", ["diff", "--name-only", "--diff-filter=MDR", "9a170d3", "--", "docs/reference", "docs/decisions"], { encoding: "utf8" });
    expect(out.trim()).toBe("");
  });
});
