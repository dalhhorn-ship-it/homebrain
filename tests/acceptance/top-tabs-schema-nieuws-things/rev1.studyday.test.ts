// HC-35 revision 1 (PRD top-tabs-schema-nieuws-things, "Revision 1", criterion 20, approved 2026-11-30): in the Schema week (Schema tab) a confirmed
// study day (for that kid or without a kid) hides that day's School entry for the kids it applies to; other entries stay; an unconfirmed study
// day changes nothing. Through the Shell like slice1.schema.ui.test.ts.
// The poll fixture of GET /api/app/schedule is not hand-written here: the PRD does not name how study days travel in that response (ADR 0015 only
// says it adds holidays and today), so the fixture is the real answer of the app (createTestApp, clock Wed 2026-12-02) to the seeded data.
// Day text: the page text is cut at the weekday names of the first two Monday..Sunday runs (one per kid, as in slice1.schema.ui.test.ts); the run
// belongs to the kid named last before it. Wednesday = 3rd token of a run.
// Not locked (manifest questions): where the Schema week shows that it is a study day (no day note is asserted).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubFetch, fixtures } from "../ipad-kanban-layout/harness";
import { load } from "../ipad-kanban-layout/data";
import { createEntry, setup } from "../calendar-recurring-maillinks/helpers";
import { gotoTop, mountShell } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

const NOW = "2026-12-02T10:00:00+01:00"; // Wednesday
type Study = { for?: "loui" | "edial" | null; status?: "confirmed" | "proposed" } | null;

/** The real GET /api/app/schedule answer for School Mon-Fri for both kids, a Wednesday sport entry (title without a weekday name: the day tokenizer looks for weekday names) for Loui and the given study day on Wed 2 Dec. */
async function realSchedule(study: Study) {
  const s = await setup(NOW);
  for (const kid of ["loui", "edial"] as const) {
    for (const weekday of [1, 2, 3, 4, 5]) {
      const r = await createEntry(s, { kid: s.k[kid], title: "School", weekday, start: "08:30", end: weekday === 3 ? "12:00" : "14:30", from: "2026-11-01", skip: true });
      expect(r.status, `School ${kid} ${weekday}`).toBeLessThan(300);
    }
  }
  expect((await createEntry(s, { kid: s.k.loui, title: "Voetbal training", weekday: 3, start: "16:00", end: "17:00", from: "2026-11-01", skip: false })).status).toBeLessThan(300);
  if (study) {
    await s.store.createDate({
      title: "Studiedag team", start: "2026-12-02", allDay: true, kind: "study_day", visibility: "family", status: study.status ?? "confirmed",
      ...(study.for ? { kidId: s.k[study.for] } : {}),
    } as any);
  }
  const res = await s.get("/api/app/schedule");
  expect(res.status).toBe(200);
  return res.json();
}

beforeEach(() => { stubFetch(); load(); });
afterEach(() => { vi.unstubAllGlobals(); });

const DAYS = /Maandag|Dinsdag|Woensdag|Donderdag|Vrijdag|Zaterdag|Zondag/g;
/** { Loui: {wed, tue}, Edial: {...} } for the two weeks of the Schema tab, clock Wed 2026-12-02. */
async function weeks(study: Study) {
  fixtures["/schedule"] = await realSchedule(study);
  vi.setSystemTime(new Date(NOW));
  const m = await mountShell("laptop");
  await gotoTop(m, "Schema");
  const text = m.text();
  const toks = [...text.matchAll(DAYS)].slice(0, 14);
  expect(toks.map((t) => t[0]), "two Monday..Sunday runs").toEqual([...Array(2)].flatMap(() => ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"]));
  const seg = (i: number) => text.slice(toks[i]!.index!, toks[i + 1]?.index ?? text.length);
  const kidAt = (i: number) => [...text.slice(0, toks[i]!.index!).matchAll(/Loui|Edial/g)].pop()?.[0] as "Loui" | "Edial";
  const out: Record<string, { tue: string; wed: string }> = {};
  for (const run of [0, 7]) out[kidAt(run)] = { tue: seg(run + 1), wed: seg(run + 2) };
  expect(Object.keys(out).sort(), "one run per kid").toEqual(["Edial", "Loui"]);
  return out;
}
const hasSchool = (t: string) => /\bSchool\b/.test(t);

// Each test carries the controls (normal Wednesday and unconfirmed study day show School): a test that passes before the build is not admitted.
async function controls() {
  const normal = await weeks(null);
  for (const kid of ["Loui", "Edial"]) {
    expect(hasSchool(normal[kid]!.wed), `control ${kid}: School on a normal Wednesday`).toBe(true);
    expect(normal[kid]!.wed, `control ${kid}`).toMatch(/08:30\s*[-–—]\s*12:00/);
  }
  expect(normal.Loui!.wed, "control: sport entry shows").toContain("Voetbal training");
  const unconfirmed = await weeks({ for: null, status: "proposed" });
  for (const kid of ["Loui", "Edial"]) {
    expect(hasSchool(unconfirmed[kid]!.wed), `control ${kid}: unconfirmed study day changes nothing`).toBe(true);
    expect((unconfirmed[kid]!.wed.match(/\bSchool\b/g) ?? []).length, `control ${kid}`).toBe((normal[kid]!.wed.match(/\bSchool\b/g) ?? []).length);
  }
}

describe("HC-35 rev 1: a confirmed study day hides School in the Schema week (c20)", () => {
  it("c20: a confirmed study day without a kid: no School on that Wednesday for either kid, other entries and other days stay", async () => {
    await controls();
    const w = await weeks({ for: null });
    for (const kid of ["Loui", "Edial"]) {
      expect(hasSchool(w[kid]!.wed), `${kid} Wednesday`).toBe(false);
      expect(hasSchool(w[kid]!.tue), `${kid} Tuesday keeps School`).toBe(true);
    }
    expect(w.Loui!.wed, "other entries stay").toContain("Voetbal training");
  });

  it("c20: a confirmed study day for Loui hides Loui's School only; Edial keeps his", async () => {
    await controls();
    const w = await weeks({ for: "loui" });
    expect(hasSchool(w.Loui!.wed)).toBe(false);
    expect(w.Loui!.wed).toContain("Voetbal training");
    expect(hasSchool(w.Edial!.wed), "Edial keeps School").toBe(true);
  });

  it("c20: a confirmed study day for Edial hides Edial's School only; Loui keeps his", async () => {
    await controls();
    const w = await weeks({ for: "edial" });
    expect(hasSchool(w.Edial!.wed)).toBe(false);
    expect(hasSchool(w.Loui!.wed), "Loui keeps School").toBe(true);
  });
});
