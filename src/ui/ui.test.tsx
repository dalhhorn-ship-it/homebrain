// Component smoke tests without a DOM: hooks are stubbed to their initial values and the vnode tree is walked to text.
import { describe, expect, it, vi } from "vitest";
import type { VNode } from "preact";
import { readFileSync } from "node:fs";

vi.mock("preact/hooks", () => ({
  useState: (init: unknown) => [typeof init === "function" ? (init as () => unknown)() : init, () => undefined],
  useEffect: () => undefined,
  useRef: (v: unknown) => ({ current: v }),
  useCallback: (f: unknown) => f,
}));

import { NewsArchiveView, ui as viewsUi } from "../features/views/ui/index";
import { ui as scheduleUi } from "../features/schedule/ui/index";
import { buildOverview, toCardView, toDateView, type Overview } from "../features/views/domain/views";
import type { CardRow, DateRow } from "../core/model";
import { buildRegistry, TABS } from "./registry";
import { formatDay, formatLongDay, formatMonth } from "./format";
import { LoginScreen, PlanSheet, Shell } from "./App";
import { PhoneMenuPanel, SearchResults } from "./chrome";
import { searchItems } from "./search";
import { calendarLabel, overviewRange, rangeLabel, stepAnchor } from "./range";
import { CardItem, DateItem, Empty, KIND_ICONS, isLate, KidTag, reassignOf, SummaryCard, TaskRow } from "./components";
import { BREAK_GLYPH, CalendarView, Legend, markerGlyphs } from "./tabs/Calendar";
import { MoreView } from "./tabs/More";
import { OverviewView } from "./tabs/Overview";
import { TasksView } from "./tabs/Tasks";
import { TestsView } from "./tabs/Tests";

type Node = VNode | string | number | boolean | null | undefined | Node[];
function text(n: Node): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(text).join(" ");
  const props = (n.props ?? {}) as Record<string, unknown>;
  if (typeof n.type === "function") return text((n.type as (p: unknown) => Node)(props));
  return text(props.children as Node);
}
function findAll(n: Node, pred: (p: Record<string, unknown>) => boolean, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (n == null || typeof n !== "object") return out;
  if (Array.isArray(n)) { n.forEach((c) => findAll(c, pred, out)); return out; }
  const props = (n.props ?? {}) as Record<string, unknown>;
  if (pred(props)) out.push(props);
  if (typeof n.type === "function") return findAll((n.type as (p: unknown) => Node)(props), pred, out);
  return findAll(props.children as Node, pred, out);
}
function tagNames(n: Node, out: string[] = []): string[] {
  if (n == null || typeof n !== "object") return out;
  if (Array.isArray(n)) { n.forEach((c) => tagNames(c, out)); return out; }
  const props = (n.props ?? {}) as Record<string, unknown>;
  if (typeof n.type === "string") out.push(n.type);
  return tagNames(typeof n.type === "function" ? (n.type as (p: unknown) => Node)(props) : (props.children as Node), out);
}
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

const kids = [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }];
const dateRow = (o: Partial<DateRow>): DateRow => ({
  notes: "", id: "d", title: "Studiedag", start: "2026-09-23", end: null, all_day: true, kind: "study_day", kid_id: null, visibility: "family",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-09-01T00:00:00Z", ...o,
});
const cardRow = (o: Partial<CardRow>): CardRow => ({ position: 0,
  id: "c", system_key: null, title: "Zwemspullen", notes: "", due: "2026-09-22", owner: "Partner", status: "open", column: "todo",
  type: "taak", test_date_id: null, kid_id: "edial", created_at: "2026-09-01T00:00:00Z", ...o,
});
const overview = (o: Partial<Overview> = {}) => ({ ...buildOverview({ me: "Dan", today: "2026-09-21", dates: [], cards: [], summaries: [], reviewOpen: 0 }), kids, ...o });

describe("registry and formats", () => {
  it("has the core tabs and merges feature top tabs by order; Schoolnieuws is a top tab, not a Meer section", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Overzicht", "Kalender", "Toetsen", "Taken", "Meer"]);
    const reg = buildRegistry({ views: viewsUi, other: { meerSections: [{ id: "a", title: "A", order: 1, component: () => null }], topTabs: [{ id: "schema", label: "Schema", order: 30, component: () => null }] } as never });
    expect(reg.meerSections.map((s) => s.id)).toEqual(["a"]);
    expect(reg.topTabs.map((t) => t.label)).toEqual(["Overzicht", "Kalender", "Schema", "Toetsen", "Taken", "Schoolnieuws", "Meer"]);
    expect(reg.tabSections("taken")).toEqual([]);
    expect(reg.plan).toBeNull();
  });
  it("formats Dutch dates", () => {
    expect(formatDay("2026-09-24")).toBe("do 24 sep");
    expect(formatLongDay("2026-09-24")).toBe("donderdag 24 september");
    expect(formatMonth(2026, 9)).toBe("september 2026");
  });
});

describe("components", () => {
  it("shows Dutch empty states on every tab", () => {
    expect(squash(text(<OverviewView data={overview()} />))).toContain("Geen afspraken in deze periode");
    expect(squash(text(<OverviewView data={overview()} />))).toContain("Je hebt niets open staan");
    expect(squash(text(<CalendarView data={{ today: "2026-09-21", kids, dates: [] }} />))).toContain("Geen afspraken op deze dag");
    expect(squash(text(<TestsView data={{ kids, tests: [] }} />))).toContain("Geen toetsen in zicht");
    expect(squash(text(<TasksView data={{ me: "Dan", kids, cards: [] }} actions={{ patch() {}, create() {} }} />))).toContain("Nog geen taken");
    expect(squash(text(<NewsArchiveView data={{ kids, news: [] }} />))).toContain("Nog geen Schoolnieuws");
    expect(squash(text(<MoreView sections={[]} me="Dan" onLogout={() => undefined} />))).toContain("Instellingen");
  });

  it("renders overview content and the review badge", () => {
    const o = buildOverview({
      me: "Dan", today: "2026-09-21", dates: [dateRow({})], cards: [cardRow({ owner: "Dan" }), cardRow({ id: "u", title: "Lunchgeld", owner: "Unassigned", kid_id: null })],
      summaries: [{ id: "s", text: "Er is een studiedag.", kid_id: null, group_name: "Groep 6B", created_at: "2026-09-20T10:00:00Z" }], reviewOpen: 2,
    });
    const s = squash(text(<OverviewView data={{ ...o, kids }} />));
    expect(s).toContain("Studiedag");
    expect(s).toContain("Zwemspullen");
    expect(s).not.toContain("Lunchgeld"); // the unassigned list is behind the toggle; never shown together
    expect(s).toMatch(/Mijn taken \(1\)/);
    expect(s).toMatch(/Niet toegewezen \(1\)/);
    expect(squash(text(<OverviewView data={{ ...o, kids }} list="unassigned" />))).toContain("Lunchgeld");
    expect(s).toContain("Er is een studiedag."); // news expanded by default when n > 0
    expect(s).toContain("2 voorstellen wachten");
  });

  it("renders rows, kid tags and owners", () => {
    expect(squash(text(<DateItem date={toDateView(dateRow({ kid_id: "loui", status: "proposed" }))} kids={kids} />))).toMatch(/Studiedag.*Loui.*Voorstel/);
    expect(squash(text(<CardItem card={toCardView(cardRow({ owner: "Dan" }))} kids={kids} me="Dan" />))).toContain("Ik");
    expect(squash(text(<CardItem card={toCardView(cardRow({ owner: "Unassigned" }))} kids={kids} me="Dan" />))).toContain("Niemand");
    expect(text(<KidTag kids={kids} id={null} />)).toBe("");
  });

  it("renders the kanban with sub-bar, four columns and add buttons", () => {
    const cards = [cardRow({ id: "1", column: "inbox" }), cardRow({ id: "2", title: "Klus", column: "doing", owner: "Dan" })].map((r) => toCardView(r));
    const s = squash(text(<TasksView data={{ me: "Dan", kids, cards }} actions={{ patch() {}, create() {} }} />));
    for (const c of ["Nieuw", "Te doen", "Bezig", "Klaar", "Mijn taken 1", "Bord", "Lijst", "Klaar tonen", "Klus"]) expect(s).toContain(c);
  });

  it("renders tests as a deadline list without practise moments (HC-52)", () => {
    const test = toDateView(dateRow({ id: "t", title: "Toets breuken", kind: "test", kid_id: "loui", start: "2026-12-07" }));
    const bare = toDateView(dateRow({ id: "u", title: "Engels song 6", kind: "test", kid_id: "loui", start: "2027-01-22" }));
    const moments = [cardRow({ id: "m1", title: "Blad 1", status: "done", column: "done" }), cardRow({ id: "m2", title: "Blad 2" })].map((r) => toCardView(r));
    const s = squash(text(<TestsView data={{ kids, tests: [{ test, moments, doneCount: 1 }, { test: bare, moments: [], doneCount: 0 }] }} />));
    expect(s).toMatch(/Loui.*Toets breuken.*Engels song 6/);
    for (const gone of ["geoefend", "Blad 1", "Blad 2", "✓", "Nog geen oefenmomenten"]) expect(s).not.toContain(gone);
    expect(squash(text(<TestsView data={{ kids, tests: [] }} />))).not.toContain("oefenmomenten");
  });

  it("tapping a day only selects it; the '+ Plan op deze dag' button asks to plan on the selected date", () => {
    const onPlanDay = vi.fn();
    const busy = toDateView(dateRow({ start: "2026-09-23" }));
    const tree = <CalendarView data={{ today: "2026-09-21", kids, dates: [busy] }} onPlanDay={onPlanDay} />;
    const days = findAll(tree, (p) => typeof p["aria-label"] === "string" && /afspraken$/.test(p["aria-label"] as string));
    (days.find((p) => (p["aria-label"] as string).endsWith(", 0 afspraken"))!.onClick as () => void)();
    (days.find((p) => (p["aria-label"] as string).endsWith(", 1 afspraken"))!.onClick as () => void)();
    expect(onPlanDay, "the sheet does not open by itself").not.toHaveBeenCalled();
    const plan = findAll(tree, (p) => typeof p.class === "string" && p.class.includes("plan-day"))[0]!;
    const ev = {} as Event;
    (plan.onClick as (e: Event) => void)(ev);
    expect(onPlanDay).toHaveBeenCalledWith("2026-09-21", ev); // the selected day (today until another is picked)
  });

  it("passes the prefilled date to the plan component", () => {
    const custom = buildRegistry({ plan: { plan: ({ date }: { date?: string }) => <p>Plan {date}</p> } as never });
    expect(squash(text(<PlanSheet registry={custom} date="2026-10-05" onClose={() => undefined} />))).toContain("Plan 2026-10-05");
  });

  it("shows the login screen with the demo link only on localhost", () => {
    expect(squash(text(<LoginScreen />))).toContain("Inloggen");
    expect(squash(text(<LoginScreen />))).not.toContain("Demo-account");
  });

  it("shows the Plan placeholder until a feature supplies the sheet", () => {
    const reg = buildRegistry({});
    expect(squash(text(<PlanSheet registry={reg} onClose={() => undefined} />))).toContain("Plannen komt eraan");
    const custom = buildRegistry({ plan: { plan: () => <p>Eigen plan</p> } as never });
    expect(squash(text(<PlanSheet registry={custom} onClose={() => undefined} />))).toContain("Eigen plan");
  });
});

// HC-24: iPad shell. Hooks are stubbed, so these check structure and the pure helpers.
describe("iPad shell (HC-24)", () => {
  const reg = buildRegistry({});
  const shellWith = (r: typeof reg, layout: "phone" | "tablet" | "laptop") => <Shell me="Dan" registry={r} layout={layout} onUnauthorized={() => undefined} onLogout={() => undefined} />;
  const shell = (layout: "phone" | "tablet" | "laptop") => shellWith(reg, layout);
  const laptopReg = buildRegistry({ views: viewsUi, schedule: scheduleUi });
  const labels = (n: Node) => findAll(n, (p) => p["aria-label"] !== undefined).map((p) => p["aria-label"]);

  it("has one top bar with tabs, search and + Plan last; no sidebar, no h1", () => {
    const tree = shell("laptop");
    const s = squash(text(tree));
    expect(s).toContain("Overzicht Kalender Toetsen Taken Meer");
    const full = shellWith(laptopReg, "laptop");
    expect(squash(text(full))).toContain("Overzicht Kalender Schema Toetsen Taken Schoolnieuws Meer");
    expect(findAll(tree, (p) => p["aria-label"] === "Hoofdmenu" && p["data-tabbar"] === "top")).toHaveLength(1);
    expect(findAll(tree, (p) => p["aria-current"] === "page")).toHaveLength(1);
    expect(findAll(tree, (p) => p["data-locked"] !== undefined)).toHaveLength(1);
    const actions = findAll(tree, (p) => p["data-action"] !== undefined).map((p) => p["data-action"]);
    expect(actions).toEqual(["search", "plan"]);
    expect(squash(text(tree))).toContain("Zoeken");
    expect(tagNames(tree)).not.toContain("h1");
    expect(tagNames(tree)).toContain("header");
  });

  it("shows the range switcher on Overzicht, with the 14-day label", () => {
    const tree = shell("laptop");
    expect(labels(tree)).toEqual(expect.arrayContaining(["Vorige", "Volgende"]));
    const { from, to } = overviewRange("2026-11-25", 0);
    expect([from, to]).toEqual(["2026-11-23", "2026-12-06"]);
    expect(rangeLabel(from, to)).toBe("ma 23 nov - zo 6 dec");
    expect(overviewRange("2026-11-25", 1)).toEqual({ from: "2026-12-07", to: "2026-12-20" });
  });

  it("phone: no tab bar, a Menu button with the current section; top bar keeps only search and + Plan", () => {
    const tree = shellWith(laptopReg, "phone");
    expect(findAll(tree, (p) => p["data-tabbar"] !== undefined)).toHaveLength(0);
    const btn = findAll(tree, (p) => p["data-menu"] === "button");
    expect(btn).toHaveLength(1);
    expect(btn[0]).toMatchObject({ "aria-label": "Menu", "aria-expanded": false });
    expect(squash(text(tree))).toContain("Menu Overzicht");
    expect(findAll(tree, (p) => p["data-layout"] === "phone")).toHaveLength(1);
    expect(findAll(tree, (p) => p["data-action"] !== undefined).map((p) => p["data-action"])).toEqual(["search", "plan"]);
    expect(findAll(shellWith(laptopReg, "tablet"), (p) => p["data-menu"] !== undefined)).toHaveLength(0);
  });

  it("phone menu panel lists every destination in tab order, marks the current one, picks and closes", () => {
    const picked: string[] = [];
    let closed = 0;
    const node = <PhoneMenuPanel tabs={laptopReg.topTabs} tab="schoolnieuws" onPick={(t) => picked.push(t)} onClose={() => { closed += 1; }} />;
    expect(squash(text(node))).toBe("Overzicht Kalender Schema Toetsen Taken Schoolnieuws Meer");
    const rows = findAll(node, (p) => p["data-row"] !== undefined);
    expect(rows).toHaveLength(7);
    expect(findAll(node, (p) => p["aria-current"] === "page")).toHaveLength(1);
    (rows[1]!.onClick as () => void)();
    expect(picked).toEqual(["kalender"]);
    const back = findAll(node, (p) => p["data-menu"] === "backdrop")[0]!;
    (back.onClick as () => void)();
    const panel = findAll(node, (p) => p["data-menu"] === "panel")[0]!;
    (panel.onKeyDown as (e: unknown) => void)({ key: "Escape", preventDefault: () => undefined, stopPropagation: () => undefined });
    expect(closed).toBe(2);
  });

  it("steps the calendar range by its own unit", () => {
    expect(stepAnchor("2026-11-25", "week", 1)).toBe("2026-12-02");
    expect(calendarLabel("2026-11-25", "week")).toBe("ma 23 nov - zo 29 nov");
    expect(calendarLabel("2026-11-25", "maand")).toBe("november 2026");
    expect(stepAnchor("2026-11-25", "maand", 1).slice(0, 7)).toBe("2026-12");
  });

  it("agenda precedes the tasks pane; panes are separate scroll containers", () => {
    const panes = findAll(<OverviewView data={overview()} />, (p) => p["data-pane"] !== undefined).map((p) => p["data-pane"]);
    expect(panes).toEqual(["agenda", "tasks"]);
  });

  it("news strip is collapsed at n = 0 and open at n > 0, and toggles", () => {
    const closed = findAll(<OverviewView data={overview()} />, (p) => p["aria-expanded"] !== undefined);
    expect(closed.map((p) => p["aria-expanded"])).toEqual([false]);
    const news = [{ id: "s", text: "Nieuws", kidId: null, groupName: null, createdAt: "2026-09-20T10:00:00Z" }];
    expect(findAll(<OverviewView data={overview({ news })} />, (p) => p["aria-expanded"] !== undefined)[0]!["aria-expanded"]).toBe(true);
    const onNewsToggle = vi.fn();
    const btn = findAll(<OverviewView data={overview()} onNewsToggle={onNewsToggle} />, (p) => p["aria-expanded"] !== undefined)[0]!;
    (btn.onClick as () => void)();
    expect(onNewsToggle).toHaveBeenCalledWith(true);
    expect(findAll(<OverviewView data={overview({ news })} newsOpen={false} />, (p) => p["aria-expanded"] !== undefined)[0]!["aria-expanded"]).toBe(false);
  });

  it("empty states have an icon, one line and an inline action, no dashed borders", () => {
    const onPlan = vi.fn();
    const tree = <OverviewView data={overview()} onPlan={onPlan} />;
    expect(squash(text(tree))).toContain("+ Taak toevoegen");
    const act = findAll(tree, (p) => typeof p.onClick === "function" && String(p.children).includes("Taak toevoegen"))[0]!;
    (act.onClick as () => void)();
    expect(onPlan).toHaveBeenCalled();
    expect(text(<Empty icon="x" action={{ label: "Doe iets", onClick: () => undefined }}>Leeg</Empty>)).toContain("Leeg");
    const css = readFileSync("public/app.css", "utf8");
    expect(css).not.toMatch(/dashed/);
    expect(css).toMatch(/--row-h: 40px/);
  });

  it("agenda card shows date block, kind, kid, status, attend and today/tomorrow (HC-26)", () => {
    const d = toDateView(dateRow({ start: "2026-12-03", end: "2026-12-05", kind: "test", kid_id: "loui", status: "proposed", attend: true, title: "Toets rekenen" }));
    const t = squash(text(<DateItem date={d} kids={kids} today="2026-12-02" />));
    expect(t).toMatch(/do 3 dec/); expect(t).toContain("t/m 5 dec"); expect(t).toContain("Toets"); expect(t).toContain("Loui");
    expect(t).toContain("Voorstel"); expect(t).toContain("Ga ik"); expect(t).toContain("Morgen");
    expect(squash(text(<DateItem date={d} kids={kids} today="2026-12-03" />))).toContain("Vandaag");
    expect(squash(text(<DateItem date={d} kids={kids} today="2026-11-01" />))).not.toMatch(/Vandaag|Morgen/);
  });

  it("a break day is not colour only: aria-label names the break, a glyph marks it, the Legenda names the glyph (HC-33 c54)", () => {
    const hol = toDateView(dateRow({ id: "h", title: "Kerstvakantie", kind: "holiday", start: "2026-12-23", end: "2026-12-24" }));
    const tree = <CalendarView data={{ today: "2026-12-21", kids, dates: [hol] }} />;
    const labels = findAll(tree, (p) => typeof p["aria-label"] === "string" && /afspraken$/.test(p["aria-label"] as string)).map((p) => p["aria-label"] as string);
    expect(labels.filter((l) => l.includes("Kerstvakantie"))).toHaveLength(2);
    expect(labels.find((l) => l.includes("Kerstvakantie"))).toMatch(/, Kerstvakantie, 1 afspraken$/);
    expect(labels.filter((l) => !l.includes("Kerstvakantie")).every((l) => !l.includes("vakantie"))).toBe(true);
    const glyphs = findAll(tree, (p) => typeof p.class === "string" && p.class.includes("brk"));
    expect(glyphs).toHaveLength(2);
    expect(glyphs.every((g) => g["aria-hidden"] === "true" && g.children === BREAK_GLYPH)).toBe(true);
    expect(Object.values(KIND_ICONS)).not.toContain(BREAK_GLYPH);
    const legend = squash(text(<Legend />));
    expect(legend).toContain(`${BREAK_GLYPH} en de naam`);
  });

  it("a Voorstel chip is a button only when its date has an open review item (HC-33 c30)", () => {
    const rows = [dateRow({ id: "a", title: "Met item", start: "2026-09-22", status: "proposed" }), dateRow({ id: "b", title: "Zonder item", start: "2026-09-23", status: "proposed" })];
    const o = buildOverview({ me: "Dan", today: "2026-09-21", dates: rows, cards: [], summaries: [], reviewOpen: 1, reviewDates: ["a"] });
    const chips = findAll(<OverviewView data={{ ...o, kids }} onOpenReview={() => undefined} />, (p) => String(p["aria-label"] ?? "").startsWith("Voorstel controleren"));
    expect(chips.map((c) => c["aria-label"])).toEqual(["Voorstel controleren: Met item"]);
    expect(squash(text(<OverviewView data={{ ...o, kids }} onOpenReview={() => undefined} />)).match(/Voorstel/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("task rows have a tick and a named reassign button that act", () => {
    const onTick = vi.fn(); const onAssign = vi.fn();
    const tree = <TaskRow card={toCardView(cardRow({ owner: "Unassigned" }))} kids={kids} me="Dan" onTick={onTick} onAssign={onAssign} />;
    const [tick] = findAll(tree, (p) => p.role === "checkbox");
    (tick!.onClick as () => void)();
    expect(onTick).toHaveBeenCalledWith("c", true);
    const owner = findAll(tree, (p) => p.class === "owner-btn")[0]!;
    expect(owner.children).toBe("Neem over");
    (owner.onClick as () => void)();
    expect(onAssign).toHaveBeenCalledWith("c", "Dan");
  });

  it("reassign names its action and never hands a task to the same person (HC-32)", () => {
    expect(reassignOf("Dan", "Dan")).toEqual({ action: "Geef aan Partner", next: "Partner" });
    expect(reassignOf("Partner", "Partner")).toEqual({ action: "Geef aan Dan", next: "Dan" });
    expect(reassignOf("Partner", "Dan")).toEqual({ action: "Neem over", next: "Dan" });
    expect(reassignOf("Unassigned", "Partner")).toEqual({ action: "Neem over", next: "Partner" });
  });

  it("a task is late when due before today and not done; a done or undated task never is (HC-32)", () => {
    const base = { due: "2026-11-24", done: false, column: "todo" };
    expect(isLate(base, "2026-11-25")).toBe(true);
    expect(isLate({ ...base, due: "2026-11-25" }, "2026-11-25")).toBe(false);
    expect(isLate({ ...base, done: true, column: "done" }, "2026-11-25")).toBe(false);
    expect(isLate({ ...base, due: null }, "2026-11-25")).toBe(false);
    expect(isLate(base)).toBe(false);
    const t = squash(text(<TaskRow card={toCardView(cardRow({ due: "2026-11-20", owner: "Dan" }))} kids={kids} me="Dan" today="2026-11-25" />));
    expect(t).toContain("te laat"); expect(t).toContain("Geef aan Partner");
  });

  it("quick-jump filters dates and open tasks case-insensitively, min 2 chars, max 8", () => {
    const dates = [toDateView(dateRow({ id: "d1", title: "Studiedag" }))];
    const cards = [toCardView(cardRow({ id: "c1", title: "Zwemspullen" })), toCardView(cardRow({ id: "c2", title: "Studie boeken", status: "done", column: "done" }))];
    expect(searchItems("S", dates, cards)).toEqual([]);
    expect(searchItems("STUDIE", dates, cards).map((h) => `${h.kind}:${h.id}`)).toEqual(["datum:d1"]); // done task is not open
    expect(searchItems("zwem", dates, cards).map((h) => h.kind)).toEqual(["taak"]);
    const many = Array.from({ length: 12 }, (_, i) => toCardView(cardRow({ id: `m${i}`, title: `Klus ${i}` })));
    expect(searchItems("klus", [], many)).toHaveLength(8);
    expect(squash(text(<SearchResults query="zz" hits={[]} active={0} onPick={() => undefined} />))).toContain("Niets gevonden");
    expect(squash(text(<SearchResults query="stu" hits={searchItems("stu", dates, cards)} active={0} onPick={() => undefined} />))).toContain("Datum");
  });
});

describe("Schoolnieuws summary card (HC-32 slice 6)", () => {
  const body = "- Studiedag op 3 december.\n- Neem [link verwijderd] mee.\nWat we ermee deden: 2 Dates, 1 Card, 0 voor controle, 3 verwijderd omdat voorbij.";
  const card = (o: object = {}) => <SummaryCard kids={kids} s={{ id: "s", text: body, kidId: null, groupName: "Groep 6B", createdAt: "2026-11-24T10:00:00Z", ...o }} />;
  it("heading is the subject, else the sender, else the group; with the date", () => {
    expect(squash(text(card({ subject: "Klassenbrief" })))).toMatch(/^Klassenbrief .*24 nov/);
    expect(squash(text(card({ sender: "juf@school.test" })))).toMatch(/^juf@school\.test .*24 nov/);
    expect(squash(text(card()))).toMatch(/^Groep 6B .*24 nov/);
  });
  it("bullets are list items without dashes, the link placeholder is a note, the 'what we did' line is Dutch and separate", () => {
    const t = squash(text(card()));
    expect(tagNames(card()).filter((x) => x === "li")).toHaveLength(3); // the card itself + two bullets
    expect(t).not.toMatch(/(^|\s)- /);
    expect(t).not.toContain("[link verwijderd]");
    expect(t).toContain("Neem (link in de mail) mee.");
    expect(t).toContain("Wat we ermee deden: 2 data, 1 taak, 0 voor controle");
    expect(t).not.toMatch(/\b(Dates?|Cards?)\b/);
  });
  it("mail text stays text: markup in a bullet is never turned into elements", () => {
    const c = card({ text: "- <img src=x onerror=alert(1)>", subject: "<b>x</b>" });
    expect(tagNames(c)).not.toContain("img");
    expect(tagNames(c)).not.toContain("b");
    expect(squash(text(c))).toContain("<img src=x onerror=alert(1)>");
  });
});

describe("NoAccess (HC-33 review: a 403 on the session check)", () => {
  it("says this account has no access and offers another account, without 'Geen verbinding'", async () => {
    const { NoAccess } = await import("./App");
    const t = text(NoAccess({ onOtherAccount: () => undefined }) as unknown as Node);
    expect(t).toContain("Geen toegang");
    expect(t).toContain("ander account");
    expect(t).not.toContain("Geen verbinding");
  });
});

describe("test subtitle (HC-34)", () => {
  const withDay = (o: Partial<CardRow> = {}) => toCardView(cardRow({ owner: "Dan", test_date_id: "t", ...o }), null, undefined, new Map([["t", "2026-12-08"]]));
  it("shows 'Toets: <day>' as text under the title in TaskRow, open and done", () => {
    for (const o of [{}, { status: "done" as const, column: "done" }]) {
      const t = squash(text(<TaskRow card={withDay(o)} kids={kids} me="Dan" />));
      expect(t).toMatch(/Zwemspullen Toets: di 8 dec/);
    }
  });
  it("renders nothing without a test day and keeps due, kid and late marker", () => {
    expect(squash(text(<TaskRow card={toCardView(cardRow({ owner: "Dan" }))} kids={kids} me="Dan" />))).not.toContain("Toets");
    const t = squash(text(<TaskRow card={withDay({ due: "2026-11-20" })} kids={kids} me="Dan" today="2026-11-25" />));
    expect(t).toMatch(/Toets: di 8 dec.*20 nov.*te laat/);
  });
});

describe("approved Dates (HC-51)", () => {
  const approved = toDateView(dateRow({ id: "a", status: "confirmed", approved_at: "2026-12-01T10:00:00.000Z" }));
  it("shows the Goedgekeurd pill instead of Bevestigd or Voorstel, and Bevestigd without approval", () => {
    expect(squash(text(<DateItem date={approved} kids={kids} />))).toMatch(/✓ Goedgekeurd/);
    expect(squash(text(<DateItem date={approved} kids={kids} />))).not.toMatch(/Bevestigd|Voorstel/);
    expect(squash(text(<DateItem date={toDateView(dateRow({ status: "confirmed" }))} kids={kids} />))).toMatch(/Bevestigd/);
  });
  it("offers the manual action only when a handler is given, labelled by state", () => {
    expect(squash(text(<DateItem date={approved} kids={kids} />))).not.toMatch(/Goedkeuring weghalen/);
    expect(squash(text(<DateItem date={approved} kids={kids} onApproval={() => undefined} />))).toMatch(/Goedkeuring weghalen/);
    expect(squash(text(<DateItem date={toDateView(dateRow({ status: "proposed" }))} kids={kids} onApproval={() => undefined} />))).toMatch(/Markeer als goedgekeurd/);
  });
  it("month-grid markers show ✓ in place of the kind marker for an approved Date", () => {
    expect(markerGlyphs([approved]).map((m) => m.glyph)).toEqual(["✓"]);
    expect(markerGlyphs([approved, toDateView(dateRow({ id: "b", kind: "test" }))]).map((m) => m.glyph)).toEqual(["✓", KIND_ICONS.test]);
  });
});
