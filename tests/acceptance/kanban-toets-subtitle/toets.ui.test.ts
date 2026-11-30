// HC-34 acceptance (PRD kanban-toets-subtitle), UI part. Rendered through the Shell (Bord, Lijst, Overzicht) with card-view fixtures
// that carry `testDay`; today = 2026-11-25. Not tested (manual / Playwright): muted/smaller look (c6 style, c9 colour), card height,
// "no empty line" beyond the absence of the text (c4). See manifest questions.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Mount, stubFetch, textOf, type N } from "../ipad-kanban-layout/harness";
import { cardRow, load } from "../ipad-kanban-layout/data";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { chain, holding } from "../ipad-kanban-board/helpers";
import type { CardRow } from "../../../src/core/model";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

const SUB = "Toets: di 8 dec";
const TITLE = "Oefenen: Topografie 'Groningen'";
const practice = (o: Partial<CardRow> = {}) => cardRow({ id: "p1", title: TITLE, owner: "Dan", column: "todo", type: "oefenen", kid_id: "loui", due: "2026-12-05", test_date_id: "t1", ...o });

/** Load fixtures, then stamp `testDay` on the card views of the given ids (what the server adds). */
async function setup(cards: CardRow[], testDays: Record<string, string | null>) {
  load({ cards });
  const { fixtures } = await import("../ipad-kanban-layout/harness");
  const stamp = (c: any) => { if (c.id in testDays) c.testDay = testDays[c.id]; };
  for (const c of (fixtures["/views/tasks"] as any).cards) stamp(c);
  const ov = fixtures["/views/overview"] as any;
  for (const c of [...ov.myCards, ...ov.unassigned]) stamp(c);
}
const taken = async (view: "Bord" | "Lijst") => {
  const m = await mountShell();
  await goto(m, "Taken");
  await m.click(m.button(/^Alles/)!);
  if (view === "Lijst") await m.click(m.button("Lijst")!);
  return m;
};
/** The card/row of a title: the innermost ancestor of the title element that also holds other card content (kid chip or a control button),
 *  and never a second card. Falls back to the outermost ancestor that holds no other known card title. */
const OTHER_TITLES = ["Controlekaart", "Gewone taak", TITLE];
const cardOf = (m: Mount, title = TITLE): N => {
  const t = holding(m, [title]);
  if (!t) throw new Error(`no element holding "${title}"`);
  const up = chain(m, t).filter((n) => !OTHER_TITLES.some((o) => o !== title && textOf(n).includes(o)));
  const c = up.find((n) => /Loui/.test(textOf(n)) || m.buttons(n.kids).length > 0) ?? up[up.length - 1];
  if (!c) throw new Error(`no card around "${title}"`);
  return c;
};
/** Innermost element holding the subtitle text, and its enclosing card (innermost element holding title and subtitle). */
function subtitleIn(m: Mount, sub = SUB) {
  const card = holding(m, [TITLE, sub]);
  const node = card && m.all((n) => textOf(n).replace(/\s+/g, " ").includes(sub), card.kids).pop();
  return { card, node };
}
const txt = (m: Mount, n: N) => m.text([n]);
const before = (t: string, a: string, b: string) => t.indexOf(a) >= 0 && t.indexOf(a) < t.indexOf(b);

describe("HC-34 toets subtitle", () => {
  it("c1: Bord shows 'Toets: di 8 dec' under the title of a linked card", async () => {
    await setup([practice()], { p1: "2026-12-08" });
    const m = await taken("Bord");
    const { card } = subtitleIn(m);
    expect(card, "card holding title and subtitle").toBeTruthy();
    expect(before(txt(m, card!), TITLE, SUB), "subtitle after the title").toBe(true);
  });

  it("c1: the subtitle sits in its own element, not glued to the title element", async () => {
    await setup([practice()], { p1: "2026-12-08" });
    const m = await taken("Bord");
    const { card, node } = subtitleIn(m);
    expect(node && node !== card, "own element inside the card").toBeTruthy();
    expect(txt(m, node!)).not.toContain(TITLE);
  });

  it("c2: Lijst shows the same subtitle under the title", async () => {
    await setup([practice()], { p1: "2026-12-08" });
    const m = await taken("Lijst");
    const { card } = subtitleIn(m);
    expect(card).toBeTruthy();
    expect(before(txt(m, card!), TITLE, SUB)).toBe(true);
  });

  it("c2: the Overzicht task list shows the same subtitle under the title", async () => {
    await setup([practice()], { p1: "2026-12-08" });
    const m = await mountShell();
    const { card } = subtitleIn(m);
    expect(card).toBeTruthy();
    expect(before(txt(m, card!), TITLE, SUB)).toBe(true);
  });

  it("c3: a done card still shows the subtitle (Lijst)", async () => {
    await setup([practice({ column: "done", status: "done" })], { p1: "2026-12-08" });
    const m = await taken("Lijst");
    expect(subtitleIn(m).card).toBeTruthy();
  });

  it("c4: a card without a linked test shows no subtitle", async () => {
    const ctl = practice({ id: "p9", title: "Controlekaart" });
    await setup([practice({ id: "p2", title: "Gewone taak", type: "taak", test_date_id: null }), ctl], { p2: null, p9: "2026-12-08" });
    for (const view of ["Bord", "Lijst"] as const) {
      const m = await taken(view);
      expect(txt(m, cardOf(m, "Controlekaart")), "control card (linked) shows it").toContain(SUB);
      expect(txt(m, cardOf(m, "Gewone taak"))).not.toContain("Toets");
    }
    const o = await mountShell();
    expect(txt(o, cardOf(o, "Controlekaart"))).toContain(SUB);
    expect(txt(o, cardOf(o, "Gewone taak"))).not.toContain("Toets:");
  });

  it("c5: a card whose test date is unresolved (testDay null) shows no subtitle", async () => {
    await setup([practice(), practice({ id: "p9", title: "Controlekaart" })], { p1: null, p9: "2026-12-08" });
    for (const view of ["Bord", "Lijst"] as const) {
      const m = await taken(view);
      expect(txt(m, cardOf(m, "Controlekaart")), "control card shows it").toContain(SUB);
      expect(txt(m, cardOf(m))).not.toContain("Toets:");
    }
    const o = await mountShell();
    expect(txt(o, cardOf(o, "Controlekaart"))).toContain(SUB);
    expect(txt(o, cardOf(o))).not.toContain("Toets:");
  });

  it("c6: a test day in the past still shows its subtitle, in the same format and with no past marker", async () => {
    await setup([practice()], { p1: "2026-11-20" });
    const m = await taken("Bord");
    const { card } = subtitleIn(m, "Toets: vr 20 nov");
    expect(card).toBeTruthy();
    expect(txt(m, card!)).not.toMatch(/geweest|verleden|voorbij|afgelopen/i);
  });

  it("c7: with a subtitle the card's other content (due date, kid chip, controls) is exactly what it was without", async () => {
    for (const view of ["Bord", "Lijst"] as const) {
      await setup([practice({ due: "2026-11-20" })], { p1: null });
      const plain = await taken(view);
      const base = txt(plain, cardOf(plain));
      const baseControls = plain.buttons(cardOf(plain).kids).length;
      await setup([practice({ due: "2026-11-20" })], { p1: "2026-12-08" });
      const withSub = await taken(view);
      const c = cardOf(withSub);
      expect(txt(withSub, c).replace(SUB, "").replace(/\s+/g, " ").trim(), view).toBe(base);
      expect(withSub.buttons(c.kids).length, `${view} controls`).toBe(baseControls);
      expect(base, "due date and kid still there").toMatch(/20 nov/);
      expect(base).toContain("Loui");
    }
  });

  it("c9: the subtitle is real text 'Toets: ...', not hidden from assistive tech", async () => {
    await setup([practice()], { p1: "2026-12-08" });
    const m = await taken("Bord");
    const { card, node } = subtitleIn(m);
    expect(node).toBeTruthy();
    const chain = m.all((n) => n === node || m.flat(n.kids).includes(node!)).filter((n) => card === n || m.flat(card!.kids).includes(n) || n === card);
    for (const n of chain) expect(String(n.props["aria-hidden"]), n.tag).not.toBe("true");
    expect(txt(m, node!)).toContain("Toets: ");
  });
});
