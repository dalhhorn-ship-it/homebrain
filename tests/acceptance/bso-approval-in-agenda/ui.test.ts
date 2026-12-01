// HC-51 criteria 4 and 5 (+ c9 pill after un-approve), rendered through the Shell (Kalender, Overzicht) with the real views JSON
// produced by the API as poll fixtures. Not locked: Mijn week and wandscherm rendering (scope 4), colour (groen).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures, stubFetch, textOf, type Mount, type N } from "../ipad-kanban-layout/harness";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { setup, viewsJson, TITLE, type S } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

const cardOf = (m: Mount, title: string): N | undefined => m.byAttr("data-kind").find((n) => textOf(n).includes(title));
async function mountWith(s: S) {
  const views = await viewsJson(s);
  for (const k of Object.keys(fixtures)) delete fixtures[k];
  for (const [k, v] of Object.entries(views)) fixtures[`/views/${k}`] = v;
  return mountShell();
}
const cell = (m: Mount, day: number) => m.all((n) => n.tag === "button" && new RegExp(`(^|\\D)${day}\\s+dec`, "i").test(String(n.props["aria-label"] ?? "")))[0];
async function kalenderDay(m: Mount, day: number) {
  await goto(m, "Kalender");
  for (let i = 0; i < 4 && !/december 2026/i.test(String(m.all((n) => n.props.role === "grid")[0]?.props["aria-label"])); i++) await m.click(m.button("Volgende")!);
  if (!cardOf(m, TITLE) && cell(m, day)) await m.click(cell(m, day)!);
}

describe("HC-51 pills", () => {
  it("c4: an approved Date shows Goedgekeurd with a check mark (not Bevestigd or Voorstel) in the Kalender day list, and the month grid shows a check mark on that day", async () => {
    const s = await setup();
    const d = await s.seed();
    await s.runTriage([s.mail("goedkeuring-ui", TITLE, 0.9)]);
    const m = await mountWith(s);
    await kalenderDay(m, 21);
    const card = cardOf(m, TITLE);
    expect(card, "day list card").toBeTruthy();
    const t = m.text([card!]);
    expect(t).toContain("Goedgekeurd");
    expect(t).toContain("✓");
    expect(t).not.toContain("Bevestigd");
    expect(t).not.toContain("Voorstel");
    const grid = m.all((n) => n.props.role === "grid")[0]!;
    expect(textOf(cell(m, 21)!)).toContain("✓");
    expect(textOf(cell(m, 22)!)).not.toContain("✓");
    expect(textOf(grid)).toContain("✓");
    void d;
  });

  it("c5: a manually confirmed Date without a mail approval still shows Bevestigd, next to an approved one that shows Goedgekeurd", async () => {
    const s = await setup();
    await s.seed({ status: "confirmed" });
    const other = (await s.store.createDate({ title: "Extra BSO-opvang Loui", start: "2026-12-22", allDay: true, kind: "event", kidId: s.edial, visibility: "family", status: "proposed" })).date;
    expect((await s.app("POST", `dates/${other.id}/approve`, {})).status).toBeLessThan(300);
    const m = await mountWith(s);
    await kalenderDay(m, 21);
    const t = m.text([cardOf(m, TITLE)!]);
    expect(t).toContain("Bevestigd");
    expect(t).not.toContain("Goedgekeurd");
    await m.click(cell(m, 22)!);
    expect(m.text([cardOf(m, "Extra BSO-opvang Loui")!])).toContain("Goedgekeurd");
  });

  it("c9: after 'Markeer als goedgekeurd' the pill reads Goedgekeurd; after 'Goedkeuring weghalen' it is back to Bevestigd", async () => {
    const s = await setup();
    const d = await s.seed();
    expect((await s.app("POST", `dates/${d.id}/approve`, {})).status).toBeLessThan(300);
    let m = await mountWith(s);
    await kalenderDay(m, 21);
    expect(m.text([cardOf(m, TITLE)!])).toContain("Goedgekeurd");
    expect((await s.app("POST", `dates/${d.id}/unapprove`, {})).status).toBeLessThan(300);
    m = await mountWith(s);
    await kalenderDay(m, 21);
    const t = m.text([cardOf(m, TITLE)!]);
    expect(t).toContain("Bevestigd");
    expect(t).not.toContain("Goedgekeurd");
  });
});
