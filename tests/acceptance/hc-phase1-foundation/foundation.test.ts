import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OUTSIDER, PARENT_A, PARENT_B, all, createTestApp, probeApp, run, signIn } from "./helpers";

const ROOT = process.cwd();
const sh = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", timeout: 170_000 });

describe("HC-1 skeleton", () => {
  it("c1: the documented test command exits 0 and prints one summary line", () => {
    const out = sh("python3", ["scripts/metrics.py", "test"]).trim();
    expect(out.split("\n").filter(Boolean)).toHaveLength(1);
  }, 180_000);

  it("c2: GET /health without session is 200 with status ok, a version and no data", async () => {
    const t = createTestApp();
    const res = await t.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(typeof body.version).toBe("string");
    expect(Object.keys(body).sort()).toEqual(["status", "version"]);
  });

  it("c3: CI runs on push and executes lint and tests", () => {
    const ci = readFileSync(`${ROOT}/.github/workflows/ci.yml`, "utf8");
    expect(ci).toMatch(/^on:\s*\n\s+push:/m);
    const pkg = JSON.parse(readFileSync(`${ROOT}/package.json`, "utf8"));
    expect(pkg.scripts.lint).toBeTruthy();
    expect(pkg.scripts.test).toBeTruthy();
    // the step either calls the merge gate (which runs lint+tests) or lint and tests directly
    expect(ci).toMatch(/scripts\/gate\.py|(npm run lint[\s\S]*npm (run )?test)/);
    const gate = readFileSync(`${ROOT}/scripts/gate.py`, "utf8");
    expect(gate).toMatch(/lint/);
    expect(gate).toMatch(/test/);
  });
});

describe("HC-3 data foundation (SQL schema contract of ADR 0004)", () => {
  it("c4: a Card without owner is Unassigned; owner Mum is rejected", async () => {
    const t = createTestApp();
    await run(t.db, "INSERT INTO cards (title) VALUES (?)", "Boodschappen");
    const [row] = await all(t.db, "SELECT owner FROM cards WHERE title = ?", "Boodschappen");
    expect(row.owner).toBe("Unassigned");
    await expect(run(t.db, "INSERT INTO cards (title, owner) VALUES (?, ?)", "Fout", "Mum")).rejects.toThrow();
    await expect(run(t.db, "INSERT INTO cards (title, owner) VALUES (?, ?)", "Fout2", "Dan,Partner")).rejects.toThrow();
    for (const o of ["Dan", "Partner", "Unassigned"]) {
      await run(t.db, "INSERT INTO cards (title, owner) VALUES (?, ?)", `ok-${o}`, o);
    }
  });

  it("c5: a Date with an invalid visibility is rejected; default is cockpit", async () => {
    const t = createTestApp();
    const ins = (title: string, vis?: string) =>
      vis === undefined
        ? run(t.db, `INSERT INTO dates (title, "start", kind, dedup_key) VALUES (?, '2026-10-01', 'event', ?)`, title, title)
        : run(t.db, `INSERT INTO dates (title, "start", kind, visibility, dedup_key) VALUES (?, '2026-10-01', 'event', ?, ?)`, title, vis, title);
    await ins("zonder");
    const [row] = await all(t.db, "SELECT visibility FROM dates WHERE title = 'zonder'");
    expect(row.visibility).toBe("cockpit");
    await expect(ins("fout", "public")).rejects.toThrow();
    for (const v of ["cockpit", "family", "work"]) await ins(`ok-${v}`, v);
  });

  it("c6: the de-dup key is unique per Date row (a second row with the same key cannot be inserted)", async () => {
    const t = createTestApp();
    const ins = (title: string) =>
      run(t.db, `INSERT INTO dates (title, "start", kind, dedup_key) VALUES (?, '2026-10-01', 'event', 'K')`, title);
    await ins("Studiedag");
    await expect(ins("studiedag!")).rejects.toThrow();
    const rows = await all(t.db, "SELECT 1 FROM dates WHERE dedup_key = 'K'");
    expect(rows).toHaveLength(1);
  });

  it("c7: the group mapping holds Groep 6B -> Loui and Groep 1/2B -> Edial", async () => {
    const t = createTestApp();
    const rows = await all<{ name: string; kid: string }>(
      t.db, "SELECT g.name AS name, k.name AS kid FROM groups g JOIN kids k ON k.id = g.kid_id");
    const m = Object.fromEntries(rows.map((r) => [r.name, r.kid]));
    expect(m["Groep 6B"]).toBe("Loui");
    expect(m["Groep 1/2B"]).toBe("Edial");
  });

  it("c8: the 1 Aug rollover job creates exactly one open 'Bevestig nieuwe groepen' card, once per year", async () => {
    const t = createTestApp({ now: "2026-08-01T08:00:00+02:00" });
    const { features } = await import("../../../src/generated/features.server");
    const jobs = Object.values(features).flatMap((f: any) => f.jobs ?? []);
    const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
    const runAll = async () => { for (const j of jobs) await j.run(ctx as any); };
    await runAll();
    const count = async () =>
      (await all(t.db, "SELECT 1 FROM cards WHERE title = 'Bevestig nieuwe groepen' AND status = 'open'")).length;
    expect(await count()).toBe(1);
    await runAll();
    expect(await count()).toBe(1);
  });

  it("c9: Summary, Review item and Run report round-trip, error list is kept", async () => {
    const t = createTestApp();
    const errors = JSON.stringify([{ messageId: "m1", code: "bad_json" }, { messageId: "m2", code: "timeout" }]);
    await run(t.db, "INSERT INTO run_reports (automation, errors) VALUES (?, ?)", "triage", errors);
    const [rr] = await all(t.db, "SELECT automation, errors FROM run_reports");
    expect(rr.automation).toBe("triage");
    expect(JSON.parse(rr.errors)).toEqual(JSON.parse(errors));
    const cols = async (tbl: string) => (await all(t.db, `PRAGMA table_info(${tbl})`)).map((c: any) => c.name);
    expect(await cols("summaries")).toEqual(expect.arrayContaining(["id"]));
    expect(await cols("review_items")).toEqual(expect.arrayContaining(["reason", "confidence", "state"]));
    const [dflt] = await all(t.db, `SELECT 1 AS x FROM pragma_table_info('review_items') WHERE name = 'state'`);
    expect(dflt).toBeTruthy();
    await run(t.db, "INSERT INTO review_items (reason, confidence, state) VALUES (?, ?, ?)", "onduidelijk jaar", 0.5, "open");
    const [ri] = await all(t.db, "SELECT reason, confidence, state FROM review_items");
    expect(ri).toEqual({ reason: "onduidelijk jaar", confidence: 0.5, state: "open" });
    await expect(run(t.db, "INSERT INTO review_items (reason, confidence, state) VALUES ('x', 1, 'bogus')", )).rejects.toThrow();
  });
});

describe("HC-4 sign-in", () => {
  it("c10: an allowlisted parent signs in and protected routes return 200", async () => {
    for (const email of [PARENT_A, PARENT_B]) {
      const t = await probeApp();
      const cookie = await signIn(t, email);
      expect(cookie).not.toBe("");
      const res = await t.request("/api/app/probe", { headers: { cookie } });
      expect(res.status).toBe(200);
    }
  });

  it("c10: sign-in is case-insensitive and trims whitespace on the address", async () => {
    const t = await probeApp();
    const cookie = await signIn(t, `  ${PARENT_A.toUpperCase()} `);
    expect((await t.request("/api/app/probe", { headers: { cookie } })).status).toBe(200);
  });

  it("c11: an address outside the allowlist gets no session and a generic denied page", async () => {
    const t = await probeApp();
    const cookie = await signIn(t, OUTSIDER);
    const res = await t.request("/api/app/probe", { headers: { cookie }, redirect: "manual" });
    expect([401, 302, 303]).toContain(res.status);
    const denied = await t.request("/auth/denied");
    const text = await denied.text();
    expect(text).toContain("Geen toegang");
    expect(text).not.toContain(PARENT_A);
    expect(text).not.toContain(PARENT_B);
    expect(text).not.toMatch(/stack|at .*\(.*:\d+:\d+\)/i);
  });

  it("c12: empty or missing allowlist denies everyone (fail closed)", async () => {
    for (const parents of ["[]", "", undefined]) {
      const t = await probeApp({ env: { PARENTS: parents as any } });
      const cookie = await signIn(t, PARENT_A);
      const res = await t.request("/api/app/probe", { headers: { cookie }, redirect: "manual" });
      expect([401, 302, 303]).toContain(res.status);
    }
  });

  it("c10: sign-out ends the session", async () => {
    const t = await probeApp();
    const cookie = await signIn(t, PARENT_A);
    expect((await t.request("/api/app/probe", { headers: { cookie } })).status).toBe(200);
    const out = await t.request("/auth/logout", { method: "POST", headers: { cookie }, redirect: "manual" });
    expect(out.status).toBeLessThan(400);
    const after = await t.request("/api/app/probe", { headers: { cookie }, redirect: "manual" });
    expect([401, 302, 303]).toContain(after.status);
  });
});

describe("repo hygiene and API protection", () => {
  it("c13: no real email address, secret or child data in tracked files", () => {
    const files = sh("git", ["ls-files"]).split("\n").filter((f) =>
      f && !f.startsWith("tests/acceptance/hc-phase1-foundation/") && !/package-lock\.json$/.test(f) && existsSync(`${ROOT}/${f}`));
    const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
    const okDomain = /^(example\.(test|com|org|invalid)|voorbeeld\.nl|github\.com|users\.noreply\.github\.com|anthropic\.com)$/;
    const secretRe = new RegExp(["-----BEGIN [A-Z ]*PRIV" + "ATE KEY", "AK" + "IA[0-9A-Z]{16}", "gh[pousr]_[A-Za-z0-9]{30,}", "sk-ant-[A-Za-z0-9_-]{20,}", "GOC" + "SPX-[A-Za-z0-9_-]{10,}"].join("|"));
    const bad: string[] = [];
    for (const f of files) {
      let txt: string;
      try { txt = readFileSync(`${ROOT}/${f}`, "utf8"); } catch { continue; }
      if (txt.includes("\u0000")) continue;
      for (const m of txt.match(emailRe) ?? []) if (!okDomain.test(m.split("@")[1]!.toLowerCase())) bad.push(`${f}: ${m}`);
      if (secretRe.test(txt)) bad.push(`${f}: secret pattern`);
    }
    expect(bad).toEqual([]);
  });

  it("c14: protected API routes without a session return 401 and no data", async () => {
    const t = createTestApp();
    for (const path of ["/api/app/probe", "/api/app/dates", "/api/app/cards", "/api/app/summaries", "/api/app/review"]) {
      const res = await t.request(path);
      expect(res.status).toBe(401);
      const text = await res.text();
      expect(text).not.toMatch(/Studiedag|Bevestig|Loui|Edial/);
    }
  });
});
