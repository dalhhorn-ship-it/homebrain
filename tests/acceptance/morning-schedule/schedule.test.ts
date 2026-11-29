// Acceptance for PRD morning-schedule (docs/specs/morning-schedule.md). Public files only (docs text).
// c1/c2 live in tests/acceptance/hc-phase1-digest/digest.test.ts (replaced there); c5 is that file's c3-c11, unchanged.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const at = (p: string) => new URL(`../../../${p}`, import.meta.url);
// A fresh bootstrapped template copy has none of the project docs: a missing file means "no mention" there.
// In this repo (the PRD is present) every checked file must exist.
const inProject = () => existsSync(at("docs/specs/morning-schedule.md"));
const read = (p: string) => {
  if (existsSync(at(p))) return readFileSync(at(p), "utf8");
  if (inProject()) throw new Error(`missing file ${p}`);
  return "";
};
const triage = () => read("automation/triage/RUNBOOK.md");
const delivery = () => read("automation/delivery/RUNBOOK.md");
// "Scope" item 3 of hc-connectors-delivery: the line starting "3. " inside the Scope section.
const scope3 = () => {
  const scope = read("docs/specs/hc-connectors-delivery.md").split(/^## Scope\s*$/m)[1]?.split(/^## /m)[0] ?? "";
  const line = scope.split("\n").find((l) => /^3\.\s/.test(l));
  if (!line) throw new Error("no Scope item 3");
  return line;
};
const OLD = /19[:.]00|19:30|19h|\b7\s?(pm|p\.m\.)|post-19|just after the Sunday/i;

describe("morning-schedule", () => {
  it("c3: triage RUNBOOK states 06:30 daily and delivery RUNBOOK 07:15 daily, Europe/Amsterdam", () => {
    if (!inProject() && !existsSync(at("automation/triage/RUNBOOK.md"))) return;
    const t = triage(), d = delivery();
    expect(t).toMatch(/06:30/);
    expect(t).toMatch(/daily/i);
    expect(t).toMatch(/Europe\/Amsterdam/);
    expect(d).toMatch(/07:15/);
    expect(d).toMatch(/daily/i);
    expect(d).toMatch(/Europe\/Amsterdam/);
    expect(d).not.toMatch(OLD);
  });

  it("c4: hc-phase1-digest, hc-connectors-delivery Scope 3 and DEPLOY-CHECKLIST no longer mention 19:00 or a post-19:00 delivery run", () => {
    if (!inProject()) {
      for (const f of ["docs/specs/hc-phase1-digest.md", "docs/DEPLOY-CHECKLIST.md"]) expect(read(f)).not.toMatch(OLD);
      return;
    }
    expect(read("docs/specs/hc-phase1-digest.md")).not.toMatch(OLD);
    expect(scope3()).not.toMatch(OLD);
    expect(scope3()).toMatch(/07:15/);
    expect(read("docs/DEPLOY-CHECKLIST.md")).not.toMatch(OLD);
    expect(read("docs/specs/hc-phase1-digest.md")).toMatch(/07:00/);
  });
});
