// HC-56 acceptance, revision 2026-12-02: the static SQL check exists, passes on src/, and fails on string-built SQL (ADR 0021 D3).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "./helpers";

const GUARD = "src/platform/sql-guard.test.ts";

/** Copies the project's src/ and config into a scratch tree (node_modules linked) and runs only the guard there. */
function guardIn(plant: { path: string; text: string } | null) {
  const dir = mkdtempSync(join(tmpdir(), "sqlguard-"));
  cpSync(join(ROOT, "src"), join(dir, "src"), { recursive: true });
  for (const f of ["package.json", "tsconfig.json", "vitest.config.ts"]) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(dir, f));
  for (const d of ["tools", "scripts"]) if (existsSync(join(ROOT, d))) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  if (plant) { mkdirSync(join(dir, plant.path, ".."), { recursive: true }); writeFileSync(join(dir, plant.path), plant.text); }
  const r = spawnSync("npx", ["vitest", "run", GUARD, "--reporter=dot"], { cwd: dir, encoding: "utf8", timeout: 180_000 });
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}

describe("HC-56 SQL guard (revision 2026-12-02)", () => {
  it("c15: the guard file exists and names its rule lists", () => {
    expect(existsSync(join(ROOT, GUARD))).toBe(true);
    const text = readFileSync(join(ROOT, GUARD), "utf8");
    expect(text).toContain("SQL_SAFE_INTERPOLATIONS");
    expect(text).toContain("SQL_HELPERS");
  });

  it("c15: scripts/check.sh runs the guard as its own file", () => {
    expect(readFileSync(join(ROOT, "scripts/check.sh"), "utf8")).toContain("sql-guard");
  });

  it("c15: the guard passes on the real src/", () => {
    const r = spawnSync("npx", ["vitest", "run", GUARD, "--reporter=dot"], { cwd: ROOT, encoding: "utf8", timeout: 180_000 });
    expect(r.status, `${r.stdout}\n${r.stderr}`.slice(-600)).toBe(0);
  });

  it("c15: a src/ file with a template-literal prepare() that interpolates a request value fails the guard; the unmodified copy passes", () => {
    expect(guardIn(null).status).toBe(0);
    const bad = guardIn({
      path: "src/features/triage/zz-injected.ts",
      text: "export async function f(db: any, id: string) { return db.prepare(`SELECT * FROM dates WHERE id = '${id}'`).first(); }\n",
    });
    expect(bad.status).not.toBe(0);
  });

  it("c15: a bound-parameter statement in a new file does not trip the guard", () => {
    const ok = guardIn({
      path: "src/features/triage/zz-ok.ts",
      text: "export async function h(db: any, id: string) { return db.prepare(\"SELECT * FROM dates WHERE id = ?\").bind(id).first(); }\n",
    });
    expect(ok.status).toBe(0);
  });
});
