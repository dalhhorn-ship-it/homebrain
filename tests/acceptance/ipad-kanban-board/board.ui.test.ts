// HC-25 acceptance (PRD ipad-kanban-board), UI part, through the Shell entry point with the stateful test renderer.
// Not covered here (manual / Playwright iPad): real drag gesture and the dragover placeholder (c11), 500ms press (c13),
// Esc and click-outside closing of drawer/menu (c10, c13), 300px/40px/400px geometry and sticky headers (c3, c5, c9),
// empty-column look (c17), filter pill popovers and the Deadline filter (c15), collapse of Klaar (c5: button name not in the PRD).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Mount, nameOf, selected, stubFetch, textOf, writes } from "../ipad-kanban-layout/harness";
import { load } from "../ipad-kanban-layout/data";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { colLabel, column, holding, inCol, switchNamed, typeInto, withHandler } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { load(); stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

async function taken(scope?: RegExp) {
  const m = await mountShell();
  await goto(m, "Taken");
  if (scope) await m.click(m.button(scope)!);
  return m;
}
const cardFor = (m: Mount, title: string, extra: string[] = []) => holding(m, [title, ...extra])!;

describe("HC-25 kanban board (UI)", () => {
  it("c1: sub-bar has scope tabs (one pressed), Bord/Lijst, filter pills and Klaar tonen; defaults Mijn taken and Bord", async () => {
    const m = await taken();
    const scopes = [/^Mijn taken/, /^Niet toegewezen/, /^Alles/].map((r) => m.button(r));
    expect(scopes.every(Boolean)).toBe(true);
    expect(scopes.filter((b) => selected(b!))).toHaveLength(1);
    expect(selected(scopes[2]!)).toBe(true); // HC-28 c23: default scope is Alles (was Mijn taken); test id kept for the manifest
    expect(m.button("Bord")).toBeTruthy(); expect(m.button("Lijst")).toBeTruthy();
    expect(selected(m.button("Bord")!)).toBe(true);
    for (const p of ["Kind", "Eigenaar", "Deadline"]) expect(m.button(new RegExp(`^${p}`)), p).toBeTruthy();
    expect(switchNamed(m, /Klaar tonen/), "Klaar tonen switch").toBeTruthy();
    for (const b of scopes) expect(nameOf(b!)).toMatch(/\d/); // each tab shows a count
  });

  it("c2: scope tabs filter the board by owner", async () => {
    const m = await taken();
    let t = m.text();
    for (const x of ["Zwemspullen meenemen", "Lunchgeld overmaken", "Breuken oefenen"]) expect(t).toContain(x); // default scope is Alles (HC-28 c23)
    await m.click(m.button(/^Mijn taken/)!);
    t = m.text();
    expect(t).toContain("Zwemspullen meenemen"); expect(t).not.toContain("Lunchgeld overmaken"); expect(t).not.toContain("Breuken oefenen");
    await m.click(m.button(/^Niet toegewezen/)!);
    t = m.text();
    expect(t).toContain("Lunchgeld overmaken"); expect(t).toContain("Ballen halen"); expect(t).not.toContain("Zwemspullen meenemen");
    await m.click(m.button(/^Alles/)!);
    t = m.text();
    for (const x of ["Zwemspullen meenemen", "Lunchgeld overmaken", "Breuken oefenen"]) expect(t).toContain(x);
  });

  // HC-32 criterion 63 renames the first column Triage -> Nieuw (user-approved PRD mobile-ux-act-paths); red until that slice is built.
  it("c3: four columns in order, each with count label and a + button named per column", async () => {
    const m = await taken(/^Alles/);
    const labels = m.all(colLabel).map((n) => String(n.props["aria-label"]).split(",")[0]);
    expect(labels).toEqual(["Nieuw", "Te doen", "Bezig", "Klaar"]);
    expect(m.all((n) => n.props["aria-label"] === "Bezig, 2 taken")).toHaveLength(1);
    for (const c of ["Nieuw", "Te doen", "Bezig", "Klaar"]) expect(m.button(`Taak toevoegen in ${c}`), c).toBeTruthy();
  });

  it("c4: cards land in the column matching their data, unknown column in Te doen, done in Klaar", async () => {
    const m = await taken(/^Alles/);
    expect(inCol(m, "Nieuw")).toContain("Lunchgeld overmaken");
    expect(inCol(m, "Te doen")).toContain("Zwemspullen meenemen");
    expect(inCol(m, "Te doen")).toContain("Oud kaartje");
    expect(inCol(m, "Bezig")).toContain("Briefje tekenen");
    expect(inCol(m, "Klaar")).toContain("Boeken terugbrengen");
    expect(inCol(m, "Nieuw")).not.toContain("Oud kaartje");
  });

  it("c5: Klaar tonen off hides the Klaar column entirely", async () => {
    const m = await taken(/^Alles/);
    const sw = switchNamed(m, /Klaar tonen/)!;
    const h = ["onClick", "onChange", "onInput"].find((x) => typeof sw.props[x] === "function")!;
    await m.fire(sw, h, { checked: false });
    expect(m.all((n) => String(n.props["aria-label"] ?? "").startsWith("Klaar,"))).toHaveLength(0);
    expect(m.text()).not.toContain("Boeken terugbrengen");
  });

  it("c6: card shows kind label, kid, due date, owner initial, and Wijs toe only when unassigned", async () => {
    const m = await taken(/^Alles/);
    const c1 = cardFor(m, "Zwemspullen meenemen", ["Meenemen", "Loui", "do 3 dec"]);
    expect(c1, "card with title, kind, kid and due").toBeTruthy();
    expect(m.all((n) => textOf(n).trim() === "D", c1.kids).length).toBeGreaterThan(0);
    expect(m.button("Wijs toe", c1.kids)).toBeUndefined();
    const c2 = holding(m, ["Lunchgeld overmaken", "Wijs toe"])!;
    expect(c2).toBeTruthy();
    expect(m.button("Wijs toe", [c2])).toBeTruthy();
  });

  it("c7: Wijs toe opens a Dan/Partner menu; choosing sends PATCH with the owner", async () => {
    const m = await taken(/^Alles/);
    await m.click(m.button("Wijs toe", [holding(m, ["Lunchgeld overmaken", "Wijs toe"])!])!);
    const item = (n: string) => m.all((x) => (x.tag === "button" || x.props.role === "menuitem") && nameOf(x) === n)[0];
    expect(item("Dan")).toBeTruthy();
    await m.click(item("Partner")!);
    const w = writes();
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ method: "PATCH", url: "/api/app/views/cards/c2", body: { owner: "Partner" } });
  });

  it("c8: + in a column opens an input; Enter with a title POSTs it in that column with owner me; Esc sends nothing", async () => {
    let m = await taken();
    await m.click(m.button("Taak toevoegen in Bezig")!);
    let input = m.all((n) => n.tag === "input" && n.props.type !== "checkbox", [column(m, "Bezig")])[0]!;
    expect(input, "input inside the Bezig column").toBeTruthy();
    await typeInto(m, input, "Fietsband plakken");
    await m.fire(input, "onKeyDown", { key: "Enter", value: "Fietsband plakken" });
    const w = writes();
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ method: "POST", url: "/api/app/views/cards" });
    expect(w[0]!.body).toMatchObject({ title: "Fietsband plakken", column: "doing", owner: "Dan" });

    stubFetch();
    m = await taken();
    await m.click(m.button("Taak toevoegen in Bezig")!);
    input = m.all((n) => n.tag === "input" && n.props.type !== "checkbox", [column(m, "Bezig")])[0]!;
    await typeInto(m, input, "Iets");
    await m.fire(input, "onKeyDown", { key: "Escape", value: "Iets" });
    expect(writes()).toHaveLength(0);
  });

  it("c9: clicking a card opens a Taakdetails inspector with title, notes, due and the Bron line", async () => {
    const m = await taken();
    const card = cardFor(m, "Zwemspullen meenemen");
    await m.click(withHandler(m, card, "onClick")!);
    const insp = m.all((n) => n.props.role === "complementary" && n.props["aria-label"] === "Taakdetails")[0]!;
    expect(insp, "inspector").toBeTruthy();
    expect(m.all((n) => n.tag === "select", insp.kids).length).toBeGreaterThanOrEqual(2);
    expect(m.all((n) => n.tag === "textarea", insp.kids)).toHaveLength(1);
    expect(m.all((n) => n.tag === "input" && n.props.type === "date", insp.kids)).toHaveLength(1);
    expect(m.all((n) => n.tag === "input" && n.props.value === "Zwemspullen meenemen", insp.kids)).toHaveLength(1);
    expect(m.text([insp])).toMatch(/Bron.*Klassenbrief 4/);
    expect(m.text([m.all((n) => colLabel(n))[0]!])).not.toBeUndefined(); // board stays visible
    expect(m.all(colLabel).length).toBe(4);
  });

  it("c10: Sluiten closes the inspector; editing the title saves with PATCH on blur", async () => {
    const m = await taken();
    await m.click(withHandler(m, cardFor(m, "Zwemspullen meenemen"), "onClick")!);
    const insp = () => m.all((n) => n.props.role === "complementary" && n.props["aria-label"] === "Taakdetails")[0]!;
    const title = m.all((n) => n.tag === "input" && n.props.value === "Zwemspullen meenemen", insp().kids)[0]!;
    await typeInto(m, title, "Zwemtas meenemen");
    if (title.props.onBlur) await m.fire(title, "onBlur", { value: "Zwemtas meenemen" });
    expect(writes().some((c) => c.method === "PATCH" && c.url.endsWith("/cards/c1") && c.body.title === "Zwemtas meenemen")).toBe(true);
    await m.click(m.button("Sluiten", insp().kids)!);
    expect(m.all((n) => n.props.role === "complementary" && n.props["aria-label"] === "Taakdetails")).toHaveLength(0);
  });

  it("c11: dropping a card on Klaar sends PATCH with column done and a placement", async () => {
    const m = await taken();
    const card = cardFor(m, "Zwemspullen meenemen");
    const drag = chainDraggable(m, card);
    const store: Record<string, string> = {};
    const dataTransfer = { setData: (k: string, v: string) => { store[k] = v; }, getData: (k: string) => store[k] ?? "", effectAllowed: "move", dropEffect: "move" };
    await m.fire(drag, "onDragStart", { dataTransfer });
    const klaar = column(m, "Klaar");
    const target = [klaar, ...m.flat(klaar.kids)].find((n) => typeof n.props.onDrop === "function")!;
    expect(target, "drop target in Klaar").toBeTruthy();
    if (target.props.onDragOver) await m.fire(target, "onDragOver", { dataTransfer });
    await m.fire(target, "onDrop", { dataTransfer });
    const p = writes().find((c) => c.method === "PATCH");
    expect(p, "PATCH sent").toBeTruthy();
    expect(p!.url).toMatch(/\/cards\/c1$/);
    expect(p!.body.column).toBe("done");
    expect(p!.body).toHaveProperty("placeAfter");
  });

  it("c13: a contextmenu event opens a menu with Verplaats naar, Wijs toe aan and Deadline instellen", async () => {
    const m = await taken();
    const card = cardFor(m, "Zwemspullen meenemen");
    await m.fire(withHandler(m, card, "onContextMenu")!, "onContextMenu", { clientX: 10, clientY: 10 });
    const t = m.text();
    for (const x of ["Verplaats naar", "Wijs toe aan", "Deadline instellen"]) expect(t).toContain(x);
    expect(t).toContain("Niemand");
  });

  it("c14: a failed save reverts and shows Opslaan mislukt as a status", async () => {
    stubFetch({ fail: true });
    const m = await taken(/^Alles/);
    await m.click(m.button("Wijs toe", [holding(m, ["Lunchgeld overmaken", "Wijs toe"])!])!);
    await m.click(m.all((x) => (x.tag === "button" || x.props.role === "menuitem") && nameOf(x) === "Partner")[0]!);
    await m.settle();
    const s = m.all((n) => n.props.role === "status" && /Opslaan mislukt/.test(textOf(n)))[0];
    expect(s, "status 'Opslaan mislukt'").toBeTruthy();
    expect(m.button("Wijs toe", [holding(m, ["Lunchgeld overmaken", "Wijs toe"])!])).toBeTruthy(); // still unassigned
  });

  it("c16: Lijst shows the same cards as rows, and the choice survives a tab switch", async () => {
    const m = await taken(/^Alles/);
    await m.click(m.button("Lijst")!);
    expect(selected(m.button("Lijst")!)).toBe(true);
    expect(selected(m.button("Bord")!)).toBe(false);
    expect(m.text()).toContain("Zwemspullen meenemen");
    await goto(m, "Kalender"); await goto(m, "Taken");
    expect(selected(m.button("Lijst")!)).toBe(true);
  });
});

function chainDraggable(m: Mount, card: import("../ipad-kanban-layout/harness").N) {
  const all = m.all((n) => n === card || m.flat(n.kids).includes(card)).reverse();
  return all.find((n) => n.props.draggable === true || n.props.draggable === "true")!;
}
