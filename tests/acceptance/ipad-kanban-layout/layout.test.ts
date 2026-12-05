// HC-24 acceptance (PRD ipad-kanban-layout). Criteria needing a real browser (c5 scroll behaviour, c6 grid template, c10 tap area,
// c11 phone single column CSS, Cmd+K/Esc/focus parts of c12) are manual / Playwright iPad run; here: markup contracts and behaviour
// reachable through the Shell public entry point with fixtures. c9 and c10 row height are checked in public/app.css.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fixtures, Mount, nameOf, selected, stubFetch, type N } from "./harness";
import { load } from "./data";
import { goto, hoofdmenu, mountShell, tab } from "./shell";

vi.mock("preact/hooks", async () => (await import("./harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./harness")).pollMock }));

beforeEach(() => { load(); stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

const topbar = (m: Mount): N => {
  const nav = hoofdmenu(m)!; const plan = m.button("+ Plan")!;
  expect(nav, "nav[aria-label=Hoofdmenu]").toBeTruthy(); expect(plan, "+ Plan button").toBeTruthy();
  const holders = m.all((n) => m.flat(n.kids).includes(nav) && m.flat(n.kids).includes(plan));
  return holders[holders.length - 1]!; // innermost element holding both
};
const pane = (m: Mount, id: string) => m.byAttr("data-pane", id)[0]!;
const order = (m: Mount) => m.flat();

describe("HC-24 iPad layout shell", () => {
  it("c1: no h1 and no sidebar: the main menu lives in a bar that holds no content pane", async () => {
    const m = await mountShell();
    expect(m.all((n) => n.tag === "h1")).toHaveLength(0);
    const bar = topbar(m);
    expect(m.all((n) => n.props["data-pane"] !== undefined || n.tag === "main", bar.kids)).toHaveLength(0);
  });

  it("c2: Hoofdmenu lists the five tabs in order; clicking moves aria-current and switches content", async () => {
    const m = await mountShell();
    const names = m.buttons(hoofdmenu(m)!.kids).map((b) => m.text([b]));
    expect(names).toEqual(["Overzicht", "Kalender", "Toetsen", "Taken", "Meer"]);
    expect(tab(m, "Overzicht")!.props["aria-current"]).toBe("page");
    await goto(m, "Kalender");
    expect(tab(m, "Kalender")!.props["aria-current"]).toBe("page");
    expect(tab(m, "Overzicht")!.props["aria-current"]).toBeUndefined();
    expect(m.button("Week")).toBeTruthy();
    expect(m.all((n) => n.props["data-pane"] !== undefined || n.tag === "main", topbar(m).kids), "menu sits in a top bar").toHaveLength(0);
  });

  it("c3: + Plan is the last control of the top bar, Zoeken just before it; + Plan opens the Plan dialog", async () => {
    const m = await mountShell();
    const bar = topbar(m);
    const controls = m.all((n) => n.tag === "button" || n.tag === "input" || n.tag === "select", bar.kids);
    expect(nameOf(controls[controls.length - 1]!)).toBe("+ Plan");
    expect(nameOf(controls[controls.length - 2]!)).toBe("Zoeken");
    await m.click(m.button("+ Plan")!);
    expect(m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Plan")).toHaveLength(1);
  });

  it("c4: range switcher on Overzicht and Kalender moves forward by its step; none on Taken, Toetsen, Meer", async () => {
    const m = await mountShell();
    expect(m.button("Vorige")).toBeTruthy();
    expect(m.text()).toMatch(/ma 23 nov\s*[-–]\s*zo 6 dec/);
    await m.click(m.button("Volgende")!);
    expect(m.text()).toMatch(/ma 7 dec\s*[-–]\s*zo 20 dec/);
    await goto(m, "Kalender");
    expect(m.button("Vorige")).toBeTruthy();
    expect(m.button("Volgende")).toBeTruthy();
    for (const t of ["Taken", "Toetsen", "Meer"]) {
      await goto(m, t);
      expect(m.button("Vorige"), t).toBeUndefined();
      expect(m.button("Volgende"), t).toBeUndefined();
    }
  });

  it("c5: the shell root is data-locked and Agenda and tasks are separate panes", async () => {
    const m = await mountShell();
    expect(m.tree[0]!.props["data-locked"]).not.toBeUndefined();
    const a = pane(m, "agenda"); const t = pane(m, "tasks");
    expect(a).toBeTruthy(); expect(t).toBeTruthy();
    expect(a).not.toBe(t);
    expect(m.flat(a.kids)).not.toContain(t);
    expect(m.flat(t.kids)).not.toContain(a);
  });

  it("c6: Agenda precedes tasks in the DOM", async () => {
    const m = await mountShell("laptop");
    const flat = order(m);
    expect(flat.indexOf(pane(m, "agenda"))).toBeLessThan(flat.indexOf(pane(m, "tasks")));
  });

  it("c7: task pane toggle shows live counts, Mijn taken by default, one list at a time", async () => {
    const m = await mountShell();
    const tasks = () => pane(m, "tasks");
    // open cards: Dan owns c1, c3, c6 (c5 is done); Unassigned c2, c7
    const mine = m.button(/^Mijn taken \(3\)$/, tasks().kids)!;
    const free = m.button(/^Niet toegewezen \(2\)$/, tasks().kids)!;
    expect(mine && free).toBeTruthy();
    expect(selected(mine)).toBe(true); expect(selected(free)).toBe(false);
    expect(m.text([tasks()])).toContain("Zwemspullen meenemen");
    expect(m.text([tasks()])).not.toContain("Lunchgeld overmaken");
    await m.click(m.button(/^Niet toegewezen/, tasks().kids)!);
    expect(m.text([tasks()])).toContain("Lunchgeld overmaken");
    expect(m.text([tasks()])).not.toContain("Zwemspullen meenemen");
  });

  it("c8: Schoolnieuws is expanded when there is news, collapsed when none; the toggle works and the state survives a tab switch", async () => {
    let m = await mountShell();
    const toggle = () => m.all((n) => n.tag === "button" && n.props["aria-expanded"] !== undefined && /Schoolnieuws/.test(nameOf(n)))[0]!;
    expect(toggle(), "Schoolnieuws toggle").toBeTruthy();
    expect(nameOf(toggle())).toMatch(/Schoolnieuws \(1\)/);
    expect(String(toggle().props["aria-expanded"])).toBe("true");
    await m.click(toggle());
    expect(String(toggle().props["aria-expanded"])).toBe("false");
    await goto(m, "Kalender"); await goto(m, "Overzicht");
    expect(String(toggle().props["aria-expanded"])).toBe("false");

    load({ news: [] });
    m = await mountShell();
    expect(nameOf(toggle())).toMatch(/Schoolnieuws \(0\)/);
    expect(String(toggle().props["aria-expanded"])).toBe("false");
    await m.click(toggle());
    expect(String(toggle().props["aria-expanded"])).toBe("true");
  });

  it("c9: no dashed borders anywhere in the stylesheet", () => {
    expect(readFileSync("public/app.css", "utf8")).not.toMatch(/dashed/);
  });

  it("c10: --row-h is between 36px and 40px", () => {
    const css = readFileSync("public/app.css", "utf8") + readFileSync("public/tokens.css", "utf8");
    const m = css.match(/--row-h:\s*(\d+(?:\.\d+)?)px/);
    expect(m, "--row-h defined").toBeTruthy();
    expect(Number(m![1])).toBeGreaterThanOrEqual(36);
    expect(Number(m![1])).toBeLessThanOrEqual(40);
  });

  it("c11: phone layout has a bottom tab bar, every tab reachable, agenda then tasks then news", async () => {
    // (test id kept; its title says bottom tab bar, the rule is now the Menu hamburger.) Revised by HC-35 c15/c16 (docs/specs/top-tabs-schema-nieuws-things.md): the phone bottom tab bar is replaced by a "Menu" button
    // that opens a panel (nav "Hoofdmenu") listing every destination. This registry is empty, so only the five core tabs exist here.
    const m = await mountShell("phone");
    expect(m.tree[0]!.props["data-layout"]).toBe("phone");
    expect(m.byAttr("data-tabbar", "bottom"), "no bottom tab bar on phone").toHaveLength(0);
    expect(hoofdmenu(m), "tab list is hidden until the menu is opened").toBeUndefined();
    const burger = m.all((n) => n.tag === "button" && n.props["data-menu"] === "button")[0];
    expect(burger, "Menu hamburger button").toBeTruthy();
    expect(burger!.props["aria-label"]).toBe("Menu");
    await m.click(burger!);
    expect(m.buttons(hoofdmenu(m)!.kids).map((b) => m.text([b]))).toEqual(["Overzicht", "Kalender", "Toetsen", "Taken", "Meer", "Instellingen"]); // RETARGETED by HC-62: Instellingen is the last menu row (after a divider)
    await m.click(m.buttons(hoofdmenu(m)!.kids).find((b) => m.text([b]) === "Overzicht")!); // choose a row: the menu closes
    // RETARGETED by HC-60 (PRD mobile-cockpit-dws c14): the phone order is now Vandaag, ..., Mijn taken, Schoolnieuws, Komende afspraken.
    const flat = order(m);
    const head = (re: RegExp) => m.all((n) => /^(h[1-6]|button)$/.test(n.tag) && re.test(nameOf(n)))[0]!;
    const [vandaag, taken, news, komende] = [/^Vandaag/, /^Mijn taken/, /^Schoolnieuws/, /^Komende afspraken/].map((r) => flat.indexOf(head(r)));
    expect(vandaag).toBeGreaterThanOrEqual(0);
    expect(vandaag).toBeLessThan(taken);
    expect(taken).toBeLessThan(news);
    expect(news).toBeLessThan(komende);
  });

  it("c12: Zoeken dialog filters dates and open tasks case-insensitively (min 2 chars) and shows Niets gevonden", async () => {
    const m = await mountShell();
    await m.click(m.button("Zoeken")!);
    const dlg = () => m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Zoeken")[0]!;
    expect(dlg()).toBeTruthy();
    const input = () => m.all((n) => n.tag === "input", dlg().kids)[0]!;
    const type = async (value: string) => { const i = input(); await m.fire(i, i.props.onInput ? "onInput" : "onChange", { value }); };
    await type("ZWEM");
    expect(m.text([dlg()])).toContain("Zwemspullen meenemen");
    await type("studie");
    expect(m.text([dlg()])).toContain("Studiedag");
    expect(m.text([dlg()])).not.toContain("Zwemspullen");
    await type("z");
    expect(m.text([dlg()])).not.toContain("Zwemspullen");
    await type("qqqq");
    expect(m.text([dlg()])).toContain("Niets gevonden");
  });

  it("c13: selecting a task opens Taken with its inspector; selecting a date opens Kalender", async () => {
    let m = await mountShell();
    const find = (name: RegExp) => m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Zoeken").flatMap((d) => m.buttons(d.kids)).find((b) => name.test(nameOf(b)))!;
    const search = async (q: string) => { await m.click(m.button("Zoeken")!); const i = m.all((n) => n.tag === "input", m.all((n) => n.props["aria-label"] === "Zoeken")[0]!.kids)[0]!; await m.fire(i, i.props.onInput ? "onInput" : "onChange", { value: q }); };
    await search("zwem");
    await m.click(find(/Zwemspullen/));
    expect(m.all((n) => n.props["aria-label"] === "Zoeken" && n.props.role === "dialog")).toHaveLength(0);
    expect(tab(m, "Taken")!.props["aria-current"]).toBe("page");
    expect(m.all((n) => n.props.role === "complementary" && n.props["aria-label"] === "Taakdetails")).toHaveLength(1);

    m = await mountShell();
    await search("studiedag");
    await m.click(find(/Studiedag/));
    expect(tab(m, "Kalender")!.props["aria-current"]).toBe("page");
  });
});
