// Component smoke tests without a DOM: hooks are stubbed to their initial values and the vnode tree is walked to text.
import { describe, expect, it, vi } from "vitest";
import type { VNode } from "preact";

vi.mock("preact/hooks", () => ({
  useState: (init: unknown) => [typeof init === "function" ? (init as () => unknown)() : init, () => undefined],
  useEffect: () => undefined,
  useRef: (v: unknown) => ({ current: v }),
  useCallback: (f: unknown) => f,
}));

import { NewsArchiveView, ui as viewsUi } from "../features/views/ui/index";
import { buildOverview, toCardView, toDateView, type Overview } from "../features/views/domain/views";
import type { CardRow, DateRow } from "../core/model";
import { buildRegistry, TABS } from "./registry";
import { formatDay, formatLongDay, formatMonth } from "./format";
import { LoginScreen, PlanSheet } from "./App";
import { CardItem, DateItem, KidTag } from "./components";
import { CalendarView } from "./tabs/Calendar";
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
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

const kids = [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }];
const dateRow = (o: Partial<DateRow>): DateRow => ({
  id: "d", title: "Studiedag", start: "2026-09-23", end: null, all_day: true, kind: "study_day", kid_id: null, visibility: "family",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-09-01T00:00:00Z", ...o,
});
const cardRow = (o: Partial<CardRow>): CardRow => ({
  id: "c", system_key: null, title: "Zwemspullen", notes: "", due: "2026-09-22", owner: "Partner", status: "open", column: "todo",
  type: "taak", test_date_id: null, kid_id: "edial", created_at: "2026-09-01T00:00:00Z", ...o,
});
const overview = (o: Partial<Overview> = {}) => ({ ...buildOverview({ me: "Dan", today: "2026-09-21", dates: [], cards: [], summaries: [], reviewOpen: 0 }), kids, ...o });

describe("registry and formats", () => {
  it("has the five tabs in order and merges feature contributions", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Overzicht", "Kalender", "Toetsen", "Taken", "Meer"]);
    const reg = buildRegistry({ views: viewsUi, other: { meerSections: [{ id: "a", title: "A", order: 1, component: () => null }] } as never });
    expect(reg.meerSections.map((s) => s.id)).toEqual(["a", "schoolnieuws"]);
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
    expect(squash(text(<OverviewView data={overview()} />))).toContain("Geen afspraken deze twee weken");
    expect(squash(text(<OverviewView data={overview()} />))).toContain("Je hebt niets open staan");
    expect(squash(text(<CalendarView data={{ today: "2026-09-21", kids, dates: [] }} />))).toContain("Geen afspraken op deze dag");
    expect(squash(text(<TestsView data={{ kids, tests: [] }} onTick={() => undefined} />))).toContain("Geen toetsen in zicht");
    expect(squash(text(<TasksView data={{ me: "Dan", kids, cards: [] }} actions={{ move() {}, assign() {} }} />))).toContain("Nog geen taken");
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
    expect(s).toContain("Lunchgeld");
    expect(s).toContain("Er is een studiedag.");
    expect(s).toContain("2 voorstellen wachten");
  });

  it("renders rows, kid tags and owners", () => {
    expect(squash(text(<DateItem date={toDateView(dateRow({ kid_id: "loui", status: "proposed" }))} kids={kids} />))).toMatch(/Studiedag.*Loui.*Voorstel/);
    expect(squash(text(<CardItem card={toCardView(cardRow({ owner: "Dan" }))} kids={kids} me="Dan" />))).toContain("Ik");
    expect(squash(text(<CardItem card={toCardView(cardRow({ owner: "Unassigned" }))} kids={kids} me="Dan" />))).toContain("Niemand");
    expect(text(<KidTag kids={kids} id={null} />)).toBe("");
  });

  it("renders the kanban with four columns and move/owner controls", () => {
    const cards = [cardRow({ id: "1", column: "inbox" }), cardRow({ id: "2", title: "Klus", column: "doing", owner: "Dan" })].map(toCardView);
    const s = squash(text(<TasksView data={{ me: "Dan", kids, cards }} actions={{ move() {}, assign() {} }} />));
    for (const c of ["Inbox", "To do", "Doing", "Klaar", "Zwemspullen", "Klus", "Verplaats Klus", "Eigenaar van Klus"]) expect(s).toContain(c);
  });

  it("renders tests with tickable practise moments", () => {
    const test = toDateView(dateRow({ id: "t", title: "Toets breuken", kind: "test", kid_id: "loui" }));
    const moments = [cardRow({ id: "m1", title: "Blad 1", status: "done", column: "done" }), cardRow({ id: "m2", title: "Blad 2" })].map(toCardView);
    const s = squash(text(<TestsView data={{ kids, tests: [{ test, moments, doneCount: 1 }] }} onTick={() => undefined} />));
    expect(s).toContain("Toets breuken");
    expect(s).toContain("1/2 geoefend");
    expect(s).toContain("✓");
  });

  it("tapping an empty calendar day asks to plan on that date, a busy day does not", () => {
    const onPlanDay = vi.fn();
    const busy = toDateView(dateRow({ start: "2026-09-23" }));
    const tree = <CalendarView data={{ today: "2026-09-21", kids, dates: [busy] }} onPlanDay={onPlanDay} />;
    const days = findAll(tree, (p) => typeof p["aria-label"] === "string" && /afspraken$/.test(p["aria-label"] as string));
    const empty = days.find((p) => (p["aria-label"] as string).endsWith(", 0 afspraken"))!;
    (empty.onClick as () => void)();
    expect(onPlanDay).toHaveBeenCalledTimes(1);
    expect(onPlanDay.mock.calls[0]![0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const full = days.find((p) => (p["aria-label"] as string).endsWith(", 1 afspraken"))!;
    (full.onClick as () => void)();
    expect(onPlanDay).toHaveBeenCalledTimes(1);
  });

  it("passes the prefilled date to the plan component", () => {
    const custom = buildRegistry({ plan: { plan: ({ date }: { date?: string }) => <p>Plan {date}</p> } as never });
    expect(squash(text(<PlanSheet registry={custom} date="2026-10-05" onClose={() => undefined} />))).toContain("Plan 2026-10-05");
  });

  it("shows the login screen with the demo link only on localhost", () => {
    expect(squash(text(<LoginScreen />))).toContain("Inloggen met Google");
    expect(squash(text(<LoginScreen />))).not.toContain("Demo-account");
  });

  it("shows the Plan placeholder until a feature supplies the sheet", () => {
    const reg = buildRegistry({});
    expect(squash(text(<PlanSheet registry={reg} onClose={() => undefined} />))).toContain("Plannen komt eraan");
    const custom = buildRegistry({ plan: { plan: () => <p>Eigen plan</p> } as never });
    expect(squash(text(<PlanSheet registry={custom} onClose={() => undefined} />))).toContain("Eigen plan");
  });
});
