// HC-28 criteria 23-24 (PRD calendar-recurring-maillinks): Taken opens on "Alles"; Toetsen grouped per kid. Through the Shell with fixtures.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures, selected, stubFetch, textOf, type Mount, type N } from "../ipad-kanban-layout/harness";
import { TODAY, dateRow, kids, load } from "../ipad-kanban-layout/data";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { buildTests } from "../../../src/features/views/domain/views";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("HC-28 small UI defaults", () => {
  it("c23: a fresh Taken tab has scope Alles selected and shows cards of every owner", async () => {
    load();
    const m = await mountShell();
    await goto(m, "Taken");
    const scopes = [/^Mijn taken/, /^Niet toegewezen/, /^Alles/].map((r) => m.button(r)!);
    expect(scopes.every(Boolean)).toBe(true);
    expect(scopes.filter(selected)).toEqual([scopes[2]]);
    const t = m.text();
    for (const x of ["Zwemspullen meenemen", "Lunchgeld overmaken", "Breuken oefenen", "Briefje tekenen"]) expect(t, x).toContain(x);
  });

  const heads = (m: Mount) => m.all((n) => /^h[1-6]$/.test(n.tag) || n.props.role === "heading");
  const sectionOf = (m: Mount, h: N): N | undefined => {
    const all = heads(m);
    return m.all((n) => m.flat(n.kids).includes(h)).reverse().find((n) => all.filter((x) => x === n || m.flat(n.kids).includes(x)).length === 1 && textOf(n).length > textOf(h).length);
  };
  it("c24: Toetsen are grouped under a heading per kid, in date order; a test without a kid sits under 'Onbekend kind' with a prompt to pick one", async () => {
    const dates = [
      dateRow({ id: "t1", title: "Spelling hoofdstuk 3", start: "2026-12-08", kind: "test", kid_id: "loui" }),
      dateRow({ id: "t2", title: "Topografie Groningen", start: "2026-12-03", kind: "test", kid_id: "loui" }),
      dateRow({ id: "t3", title: "Letters oefenen", start: "2026-12-04", kind: "test", kid_id: "edial" }),
      dateRow({ id: "t4", title: "Mysterietoets", start: "2026-12-05", kind: "test", kid_id: null }),
    ];
    load({ dates });
    fixtures["/views/tests"] = { me: "Dan", kids, tests: buildTests(dates, [], TODAY) };
    const m = await mountShell();
    await goto(m, "Toetsen");
    const head = (name: string) => heads(m).find((h) => textOf(h).includes(name));
    const [hl, he, hu] = [head("Loui"), head("Edial"), head("Onbekend kind")];
    expect(hl && he && hu, "a heading for Loui, Edial and Onbekend kind").toBeTruthy();
    const sl = textOf(sectionOf(m, hl!)!), se = textOf(sectionOf(m, he!)!), su = textOf(sectionOf(m, hu!)!);
    expect(sl).toContain("Topografie Groningen"); expect(sl).toContain("Spelling hoofdstuk 3");
    expect(sl.indexOf("Topografie Groningen")).toBeLessThan(sl.indexOf("Spelling hoofdstuk 3"));
    expect(sl).not.toContain("Letters oefenen"); expect(se).toContain("Letters oefenen"); expect(se).not.toContain("Mysterietoets");
    expect(su).toContain("Mysterietoets");
    expect(su).toMatch(/kies|kind/i);
  });
});
