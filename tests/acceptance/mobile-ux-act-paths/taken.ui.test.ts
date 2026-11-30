// HC-32 slice 3 (PRD mobile-ux-act-paths, criteria 13-24): Taken on a phone. Through the Shell with fixtures.
// Approximated (no browser): "visible in the first viewport / no horizontal scroll" (c13) = the phone list is the default view, no board
// column sits in front of the first open row and no horizontal scroll container wraps the rows; "an empty column never fills the first
// viewport" (c14) = the first column is not empty or is narrower than half the viewport (resolved from the stylesheet); "sub-bar visible
// without scrolling" (c15) = wraps, or the estimated width up to the switch and a filter entry fits the viewport; tap areas (c24) from
// resolved CSS. Timers (c20/c21, 5 s) use fake timers. Undo is checked as "a write that restores the previous state" because the PRD
// leaves the endpoint open.
import { afterEach, describe, expect, it, vi } from "vitest";
import { POLL_MS } from "../../../src/ui/api";
import {
  P1, P2, T, L, aliveCards, cls, columns, fixtures, gotoTab, holding, installEnv, isSel, loadAll, mountApp, net, pathTo, route, styleOf, tapArea, textOf, typeInto, visibleName, wait, writes, computed,
  type Mount, type N, type VP,
} from "./helpers";
import { cardRow } from "../ipad-kanban-layout/data";
import { toCardView } from "../../../src/features/views/domain/views";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

async function toTaken(vp: VP, o: Parameters<typeof loadAll>[0] = {}) {
  installEnv(vp); loadAll(o);
  const m = await mountApp(vp);
  await gotoTab(m, "Taken");
  return m;
}
/** Taken as a list whatever the default of the layout is (c13 pins the default itself). */
async function toList(vp: VP, o: Parameters<typeof loadAll>[0] = {}) {
  const m = await toTaken(vp, o);
  if (!isSel(m.button("Lijst")!)) await m.click(m.button("Lijst")!);
  return m;
}
const view = (m: Mount, name: "Bord" | "Lijst") => m.button(name)!;
const rowOf = (m: Mount, title: string, from?: (N | string)[]) => {
  const hits = m.all((n) => ["li", "article"].includes(n.tag) && textOf(n).includes(title), from);
  return hits[hits.length - 1];
};
const ctl = (m: Mount, row: N) => m.buttons(row.kids);
const tickOf = (m: Mount, row: N) => m.all((n) => n.props.role === "checkbox", row.kids)[0]!;
/** The reassign control of a row: a button that is neither the tick nor a link. */
const ownerBtn = (m: Mount, row: N) => ctl(m, row).find((b) => b.props.role !== "checkbox" && !b.props.href)!;
const cardsWith = (extra: any[]) => [...extra];

// ---------------------------------------------------------------------------------------------------------------- c13-c18 layout
describe("HC-32 slice 3: Taken view on phone and tablet", () => {
  for (const vp of [P1, P2]) {
    it(`c13: on a phone Taken opens as a list with the first open task row up front, scope stays Alles, nothing scrolls sideways (${vp.w}px)`, async () => {
      const m = await toTaken(vp);
      expect(isSel(m.button(/^Alles/)!), "scope default Alles (HC-28 c23)").toBe(true);
      expect(isSel(view(m, "Lijst")), "list view is the phone default").toBe(true);
      expect(columns(m), "no board columns on the phone default").toHaveLength(0);
      const flat = m.flat();
      const first = flat.findIndex((n) => ["li", "article"].includes(n.tag) && /Lunchgeld overmaken|Zwemspullen meenemen|Breuken oefenen|Briefje tekenen/.test(textOf(n)));
      expect(first, "an open task row is rendered").toBeGreaterThan(-1);
      const empties = flat.map((n, i) => (visibleName(n) === "Leeg" ? i : -1)).filter((i) => i >= 0);
      expect(empties.every((i) => i > first), "no empty-column placeholder before the first task row").toBe(true);
      const row = flat[first]!;
      expect(visibleName(row), "the first row is an open task, not a done one").not.toContain("Boeken terugbrengen");
      for (const a of pathTo(m, row)) {
        const s = computed(pathTo(m, a), vp.w);
        expect(["auto", "scroll"], `<${a.tag} class="${cls(a).join(" ")}"> scrolls sideways`).not.toContain(s["overflow-x"]);
      }
    });
  }

  it("c14: an empty column never fills the first viewport while other columns have cards (phone board, tablet, laptop)", async () => {
    const noInbox = cardsWith([
      cardRow({ id: "a1", title: "Zwemspullen meenemen", owner: "Dan", column: "todo" }),
      cardRow({ id: "a2", title: "Briefje tekenen", owner: "Dan", column: "doing" }),
      cardRow({ id: "a3", title: "Boeken terugbrengen", owner: "Dan", column: "done", status: "done" }),
    ]);
    for (const vp of [P1, P2, T, L]) {
      const m = await toTaken(vp, { cards: noInbox });
      if (vp.layout === "phone") await m.click(view(m, "Bord"));
      const cols = columns(m);
      expect(cols.length, `board shown at ${vp.w}px`).toBeGreaterThan(1);
      const first = cols[0]!;
      const empty = /, 0 taken$/.test(String(first.props["aria-label"]));
      expect(empty, "fixture: the first column is empty").toBe(true);
      const s = styleOf(m, first, vp.w);
      const wpx = s.width?.endsWith("vw") ? (Number.parseFloat(s.width) / 100) * vp.w : Number.parseFloat(s.width ?? "0");
      expect(wpx, `empty first column is ${s.width} wide at ${vp.w}px`).toBeLessThan(vp.w * 0.5);
    }
  });

  it("c15: the Bord/Lijst switch and a filter entry are visible without scrolling the sub-bar (360px)", async () => {
    const m = await toTaken(P1);
    const sw = view(m, "Lijst");
    const sub = pathTo(m, sw).find((a) => a.props["data-slot"] === "subbar" || cls(a).includes("subbar"))!;
    expect(sub, "sub-bar").toBeTruthy();
    const items = m.all((n) => n.tag === "button" || n.tag === "input" || n.tag === "select", sub.kids);
    const filter = items.find((b) => /^(Filters?\b|Kind\b|Eigenaar\b|Deadline\b)/i.test(visibleName(b)));
    expect(filter, "a filter entry point in the sub-bar").toBeTruthy();
    const wraps = pathTo(m, sw).concat(pathTo(m, filter!)).some((a) => /^wrap/.test(computed(pathTo(m, a), P1.w)["flex-wrap"] ?? "") && (a === sub || cls(a).includes("filters") || a.props["data-slot"] === "subbar"));
    if (!wraps) {
      let x = 0; const ends = new Map<N, number>();
      for (const b of items) { x += tapArea(m, b, P1.w).width + 8; ends.set(b, x); }
      expect(ends.get(sw)!, "switch ends inside the viewport").toBeLessThanOrEqual(P1.w);
      expect(ends.get(filter!)!, "filter entry ends inside the viewport").toBeLessThanOrEqual(P1.w);
    }
  });

  it("c16: the chosen Bord/Lijst view is still shown after a reload (phone: Bord, laptop: Lijst)", async () => {
    const m1 = await toTaken(P1);
    expect(isSel(view(m1, "Lijst"))).toBe(true);
    await m1.click(view(m1, "Bord"));
    expect(isSel(view(m1, "Bord"))).toBe(true);
    const m2 = await mountApp(P1); // reload: fresh app, same browser storage
    await gotoTab(m2, "Taken");
    expect(isSel(view(m2, "Bord")), "Bord survived the reload on the phone").toBe(true);
    expect(columns(m2).length).toBeGreaterThan(0);

    const m3 = await toTaken(L);
    expect(isSel(view(m3, "Bord"))).toBe(true);
    await m3.click(view(m3, "Lijst"));
    const m4 = await mountApp(L);
    await gotoTab(m4, "Taken");
    expect(isSel(view(m4, "Lijst")), "Lijst survived the reload on the laptop").toBe(true);
    expect(columns(m4)).toHaveLength(0);
  });

  it("c17: a collapsed Concepten block takes one row and hides the concepts; it opens again (360px)", async () => {
    const m = await toTaken(P1, { drafts: [{ id: "d1", text: "Iets met oma en een cadeau", createdAt: "2026-11-24T10:00:00Z" }, { id: "d2", text: "Fietsenmaker bellen", createdAt: "2026-11-24T11:00:00Z" }] });
    const toggle = m.buttons().find((b) => /Concepten/.test(visibleName(b)) && b.props["aria-expanded"] !== undefined);
    expect(toggle, "a collapse control for Concepten").toBeTruthy();
    if (String(toggle!.props["aria-expanded"]) === "true") await m.click(toggle!);
    const t = () => m.text();
    expect(String(m.buttons().find((b) => /Concepten/.test(visibleName(b)))!.props["aria-expanded"])).toBe("false");
    expect(t()).not.toContain("Iets met oma en een cadeau");
    expect(t()).not.toContain("Fietsenmaker bellen");
    const t2 = m.buttons().find((b) => /Concepten/.test(visibleName(b)))!;
    const block = pathTo(m, t2).slice(-4, -1).reverse().find((a) => textOf(a).includes("Concepten") && !textOf(a).includes("Zwemspullen"));
    expect(textOf(block!).replace(/\s+/g, " ").trim(), "the collapsed block holds only its header row").toMatch(/^(Concepten\s*\d*\s*\W*)$/);
    expect(tapArea(m, t2, P1.w).height, "one row").toBeLessThanOrEqual(64);
    await m.click(t2);
    expect(t()).toContain("Iets met oma en een cadeau");
  });

  for (const vp of [T, L]) {
    it(`c18: tablet and laptop keep the board: four columns, draggable cards, inspector on click (${vp.w}px)`, async () => {
      // the phone changes are width-gated: the same data on a phone opens as a list (c13), here it must still be the board
      const phone = await toTaken(P1);
      expect(isSel(view(phone, "Lijst")), "phone default differs from the board layouts").toBe(true);
      const m = await toTaken(vp);
      expect(isSel(view(m, "Bord")), "board is the default").toBe(true);
      const cols = columns(m);
      expect(cols, "four columns").toHaveLength(4);
      const names = cols.map((c) => String(c.props["aria-label"]).split(",")[0]);
      expect(names.length).toBe(4);
      expect(textOf(cols[1]!)).toContain("Zwemspullen meenemen");
      expect(textOf(cols[2]!)).toContain("Briefje tekenen");
      const card = m.all((n) => n.tag === "article" && textOf(n).includes("Zwemspullen meenemen"))[0]!;
      expect(card.props.draggable, "cards are draggable").toBe(true);
      await m.click(card);
      expect(m.all((n) => n.props.role === "complementary" && n.props["aria-label"] === "Taakdetails"), "inspector").toHaveLength(1);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------- c19-c22 acts
const undoBtn = (m: Mount) => m.button(/^Ongedaan maken/);
/** The message that sits with the undo button: the text of the undo button's parent. */
const messageOf = (m: Mount) => { const b = undoBtn(m); if (!b) return ""; const p = pathTo(m, b); return visibleName(p[p.length - 2]!); };
const UNDO_URL = /undo|ongedaan|revert|restore|herstel/i;
const restores = (afterIdx: number, id: string, ok: (body: any) => boolean) =>
  net.calls.slice(afterIdx).some((c) => c.method !== "GET" && ((c.url.includes(`/${id}`) && c.body && ok(c.body)) || UNDO_URL.test(c.url) || UNDO_URL.test(JSON.stringify(c.body ?? ""))));

describe("HC-32 slice 3: reassign, tick and plan with confirmation and undo", () => {
  it("c19: a reassign control names the action; it is never a single tap on an unlabelled initial (360px)", async () => {
    const m = await toList(P1);
    const mine = rowOf(m, "Zwemspullen meenemen")!; // owner Dan (me)
    const b = ownerBtn(m, mine);
    expect(b, "reassign control on an own task").toBeTruthy();
    const label = visibleName(b);
    if (/Geef aan\s+\S+/.test(label)) {
      await m.click(b);
      const p = writes().find((c) => c.method === "PATCH" && c.url.endsWith("/cards/c1"));
      expect(p?.body?.owner, "hands the task to the other parent").toBe("Partner");
    } else { // alternative the PRD allows: the control asks who
      expect(label.length, "visible name, not an initial").toBeGreaterThan(1);
      await m.click(b);
      expect(writes(), "no silent write").toHaveLength(0);
      expect(m.text()).toMatch(/Partner/);
    }
    const free = rowOf(m, "Lunchgeld overmaken")!; // unassigned
    const fb = ownerBtn(m, free);
    expect(visibleName(fb), "unassigned: names the action").toMatch(/Neem over|Wijs toe|Geef aan|toewijzen/i);
    expect(POLL_MS, "the other session refreshes within 5 s").toBeLessThanOrEqual(5000);
  });

  it("c20: reassigning shows 'Gegeven aan Partner' with Ongedaan maken for at least 5 s; undo restores the owner", async () => {
    const m = await toList(P1);
    const b = ownerBtn(m, rowOf(m, "Zwemspullen meenemen")!);
    await m.click(b);
    const choose = /Geef aan\s+\S+/.test(visibleName(b)) ? undefined : m.buttons().find((x) => visibleName(x) === "Partner"); // a chooser is allowed too
    if (choose) await m.click(choose);
    expect(messageOf(m), "confirmation message").toMatch(/Gegeven aan Partner/);
    await wait(m, 4900);
    expect(undoBtn(m), "still offered after 4.9 s").toBeTruthy();
    const mark = net.calls.length;
    await m.click(undoBtn(m)!);
    expect(restores(mark, "c1", (b2) => b2.owner === "Dan"), "a write that puts the owner back to Dan").toBe(true);
  });

  it("c20: ticking a task shows 'Klaar' with Ongedaan maken for at least 5 s; undo restores the previous column", async () => {
    const m = await toList(P1);
    await m.click(tickOf(m, rowOf(m, "Briefje tekenen")!)); // c3, column doing
    expect(messageOf(m), "confirmation message").toMatch(/Klaar/);
    await wait(m, 4900);
    expect(undoBtn(m), "still offered after 4.9 s").toBeTruthy();
    const mark = net.calls.length;
    await m.click(undoBtn(m)!);
    expect(restores(mark, "c3", (b) => b.column === "doing" || b.done === false), "a write that restores the previous state").toBe(true);
  });

  it("c20: the same holds for ticking in the Overzicht task pane (360px)", async () => {
    installEnv(P1); loadAll();
    const m = await mountApp(P1);
    const pane = m.byAttr("data-pane", "tasks")[0]!;
    await m.click(tickOf(m, rowOf(m, "Zwemspullen meenemen", pane.kids)!));
    expect(messageOf(m)).toMatch(/Klaar/);
    await wait(m, 4900);
    const mark = net.calls.length;
    await m.click(undoBtn(m)!);
    expect(restores(mark, "c1", (b) => b.done === false || b.column === "todo"), "undo restores").toBe(true);
  });

  it("c21: saving a + Plan item says what was created ('... gepland, 2 taken gemaakt') with Ongedaan maken for at least 5 s", async () => {
    installEnv(P1); loadAll();
    route(/\/api\/app\/plan$/, (c) => (c.method === "POST" ? { id: "d9", date: { id: "d9" }, dateId: "d9", cards: [{ id: "k1" }, { id: "k2" }], created: 2 } : undefined));
    const m = await mountApp(P1);
    await m.click(m.button("+ Plan")!);
    const dlg = () => m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Plan")[0]!;
    const title = m.all((n) => n.tag === "input" && !["date", "time", "checkbox"].includes(String(n.props.type)) && !n.props["aria-label"], dlg().kids)[0]!;
    await typeInto(m, title, "Verjaardag oma Riet");
    const soort = m.all((n) => n.tag === "select" && m.flat(n.kids).some((o) => o.tag === "option" && /Verjaardag/.test(textOf(o))), dlg().kids)[0]!;
    await m.fire(soort, "onChange", { value: "verjaardag" });
    await wait(m, 0);
    const save = m.button(/^Opslaan$/, dlg().kids)!;
    if (typeof save.props.onClick === "function") await m.click(save);
    else await m.fire(m.all((n) => n.tag === "form" && typeof n.props.onSubmit === "function", dlg().kids)[0]!, "onSubmit");
    const created = net.calls.findIndex((c) => c.method === "POST" && /\/plan$/.test(c.url));
    expect(created, "the plan was saved").toBeGreaterThan(-1);
    expect(m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Plan"), "sheet closed").toHaveLength(0);
    expect(messageOf(m), "confirmation").toMatch(/Verjaardag oma Riet gepland/);
    expect(messageOf(m)).toMatch(/2 taken gemaakt/);
    await wait(m, 4900);
    expect(undoBtn(m), "still offered after 4.9 s").toBeTruthy();
    const mark = net.calls.length;
    await m.click(undoBtn(m)!);
    const after = net.calls.slice(mark).filter((c) => c.method !== "GET");
    expect(after.length, "undo writes (removes the date and its tasks)").toBeGreaterThan(0);
    expect(after.every((c) => !(c.method === "POST" && /\/plan$/.test(c.url))), "undo does not create again").toBe(true);
  });

  for (const vp of [L, P1]) {
    it(`c22: text typed in 'Nieuwe taak' is saved or kept when focus leaves the field (${vp.w}px)`, async () => {
      const m = await toTaken(vp);
      if (vp.layout === "phone") await m.click(view(m, "Bord"));
      await m.click(m.buttons().find((b) => /^Taak toevoegen in/.test(String(b.props["aria-label"] ?? visibleName(b))))!);
      const input = () => m.all((n) => n.tag === "input" && /^Nieuwe taak/.test(String(n.props["aria-label"] ?? n.props.placeholder ?? "")))[0];
      expect(input(), "inline create field").toBeTruthy();
      await typeInto(m, input()!, "Melk halen");
      await m.fire(input()!, "onBlur", { value: "Melk halen" });
      const saved = writes().some((c) => c.method === "POST" && c.body?.title === "Melk halen");
      const kept = m.text().includes("Melk halen") || m.flat().some((n) => n.props.value === "Melk halen");
      expect(saved || kept, "saved, or still visible").toBe(true);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------- c23 late, c24 targets
const LATE = /te laat/i;
const lateCards = () => [
  cardRow({ id: "l1", title: "Rekening betalen", owner: "Dan", column: "todo", due: "2026-11-20" }),
  cardRow({ id: "l2", title: "Cadeau kopen voor oma", owner: "Dan", column: "todo", type: "meenemen", due: "2026-11-24", kid_id: "loui" }), // prep task created when already overdue
  cardRow({ id: "n1", title: "Pasfoto laten maken", owner: "Dan", column: "todo", due: "2026-11-25" }),
  cardRow({ id: "n2", title: "Brief tekenen", owner: "Dan", column: "todo", due: "2026-12-05" }),
  cardRow({ id: "n3", title: "Oude taak afgerond", owner: "Dan", column: "done", status: "done", due: "2026-11-01" }),
];
function expectLate(m: Mount, from?: (N | string)[]) {
  for (const t of ["Rekening betalen", "Cadeau kopen voor oma"]) {
    const r = rowOf(m, t, from); expect(r, `row ${t}`).toBeTruthy();
    expect(visibleName(r!), `"te laat" in the row of ${t}`).toMatch(LATE);
  }
  for (const t of ["Pasfoto laten maken", "Brief tekenen"]) expect(visibleName(rowOf(m, t, from)!), `${t} is not late`).not.toMatch(LATE);
}

describe("HC-32 slice 3: late marker and tap areas", () => {
  it("c23: tasks past their due date say 'te laat' in text on the board (laptop)", async () => {
    const m = await toTaken(L, { cards: lateCards() });
    expectLate(m);
  });
  it("c23: ... and in the list (360px); a done task is not marked", async () => {
    const m = await toList(P1, { cards: lateCards() });
    expectLate(m);
    const done = rowOf(m, "Oude taak afgerond");
    if (done) expect(visibleName(done)).not.toMatch(LATE);
  });
  it("c23: ... and in the Overzicht task pane (360px)", async () => {
    installEnv(P1); loadAll({ cards: lateCards() });
    const m = await mountApp(P1);
    const pane = m.byAttr("data-pane", "tasks")[0]!;
    expectLate(m, pane.kids);
  });

  it("c24: Taken list at 360px: tick, owner/reassign and scope chips have a tap area of at least 44x44", async () => {
    const m = await toList(P1);
    const row = rowOf(m, "Zwemspullen meenemen")!; const free = rowOf(m, "Lunchgeld overmaken")!;
    const targets: [string, N][] = [
      ["tick", tickOf(m, row)], ["owner", ownerBtn(m, row)], ["unassigned control", ownerBtn(m, free)],
      ...[/^Mijn taken/, /^Niet toegewezen/, /^Alles/].map((r): [string, N] => [String(r), m.button(r)!]),
    ];
    for (const [name, n] of targets) {
      const a = tapArea(m, n, P1.w);
      expect(a.height, `${name} height`).toBeGreaterThanOrEqual(44);
      expect(a.width, `${name} width`).toBeGreaterThanOrEqual(44);
    }
  });
  it("c24: Taken board at 360px: 'Wijs toe' and the per-column + have a tap area of at least 44x44", async () => {
    const m = await toTaken(P1);
    await m.click(view(m, "Bord"));
    const assign = m.buttons().filter((b) => /^Wijs toe/.test(visibleName(b)));
    const plus = m.buttons().filter((b) => /^Taak toevoegen in/.test(String(b.props["aria-label"] ?? "")));
    expect(assign.length, "Wijs toe on unassigned cards").toBeGreaterThan(0);
    expect(plus.length, "per-column + buttons").toBe(4);
    for (const n of [...assign, ...plus]) {
      const a = tapArea(m, n, P1.w);
      expect(Math.min(a.height, a.width), `${visibleName(n) || n.props["aria-label"]}`).toBeGreaterThanOrEqual(44);
    }
  });
  it("c24: Overzicht task rows at 360px: tick and owner/reassign have a tap area of at least 44x44", async () => {
    installEnv(P1); loadAll();
    const m = await mountApp(P1);
    const pane = m.byAttr("data-pane", "tasks")[0]!;
    const row = rowOf(m, "Zwemspullen meenemen", pane.kids)!;
    for (const [name, n] of [["tick", tickOf(m, row)], ["owner", ownerBtn(m, row)]] as [string, N][]) {
      const a = tapArea(m, n, P1.w);
      expect(Math.min(a.height, a.width), name).toBeGreaterThanOrEqual(44);
    }
  });
  void P2; void aliveCards; void fixtures; void toCardView; void holding; void cardsWith;
});
