// Fixture rows for the ipad-kanban UI suites (invented data). Today is Wednesday 2026-11-25 (Amsterdam).
import { buildOverview, toCardView, toDateView } from "../../../src/features/views/domain/views";
import type { CardRow, DateRow } from "../../../src/core/model";
import { fixtures } from "./harness";

export const TODAY = "2026-11-25";
export const kids = [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }];
export const dateRow = (o: Partial<DateRow>): DateRow => ({
  id: "d", title: "Studiedag", start: "2026-12-03", end: null, all_day: true, kind: "study_day", kid_id: null, visibility: "family",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-11-01T00:00:00Z", ...o,
});
export const cardRow = (o: Partial<CardRow>): CardRow => ({
  id: "c", system_key: null, title: "Taak", notes: "", due: null, owner: "Dan", status: "open", column: "todo",
  type: "taak", test_date_id: null, kid_id: null, created_at: "2026-11-01T00:00:00Z", ...o,
} as CardRow); // cast: no position by default (type-only; src/ui tests now type-check this file)

export const CARDS: CardRow[] = [
  cardRow({ id: "c1", title: "Zwemspullen meenemen", owner: "Dan", column: "todo", type: "meenemen", kid_id: "loui", due: "2026-12-03" }),
  cardRow({ id: "c2", title: "Lunchgeld overmaken", owner: "Unassigned", column: "inbox", due: "2026-11-20" }),
  cardRow({ id: "c3", title: "Briefje tekenen", owner: "Dan", column: "doing" }),
  cardRow({ id: "c4", title: "Breuken oefenen", owner: "Partner", column: "todo", type: "oefenen", kid_id: "edial" }),
  cardRow({ id: "c5", title: "Boeken terugbrengen", owner: "Dan", column: "done", status: "done" }),
  cardRow({ id: "c6", title: "Oud kaartje", owner: "Dan", column: "weird" }),
  cardRow({ id: "c7", title: "Ballen halen", owner: "Unassigned", column: "doing" }),
];
export const DATES: DateRow[] = [
  dateRow({ id: "d1", title: "Studiedag", start: "2026-12-03", kind: "study_day" }),
  dateRow({ id: "d2", title: "Ouderavond groep 6B", start: "2026-11-30T13:30:00Z", all_day: false, kind: "event", kid_id: "loui", status: "proposed", attend: true }),
];
export const NEWS = [{ id: "s1", text: "Er is een studiedag.", group_name: "Groep 6B", kid_id: null, created_at: "2026-11-24T10:00:00Z" }];

/** Fill the usePoll fixtures for every views endpoint. */
export function load(o: { news?: typeof NEWS; dates?: DateRow[]; cards?: CardRow[] } = {}) {
  const cards = o.cards ?? CARDS; const dates = o.dates ?? DATES;
  const overview = { ...buildOverview({ me: "Dan", today: TODAY, dates, cards, summaries: o.news ?? NEWS, reviewOpen: 0 }), kids };
  for (const k of Object.keys(fixtures)) delete fixtures[k];
  fixtures["/views/overview"] = overview;
  fixtures["/views/tasks"] = { me: "Dan", kids, cards: cards.map((c) => ({ ...toCardView(c), position: 1, source: c.id === "c1" ? { kind: "mail", label: "Klassenbrief 4" } : null })) };
  fixtures["/views/calendar"] = { me: "Dan", today: TODAY, kids, dates: dates.map((d) => toDateView(d)) };
  fixtures["/views/tests"] = { me: "Dan", kids, tests: [] };
  fixtures["/views/news"] = { me: "Dan", kids, news: (o.news ?? NEWS).map((s) => ({ id: s.id, text: s.text, kidId: s.kid_id, groupName: s.group_name, createdAt: s.created_at })) };
  return overview;
}
