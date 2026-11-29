// Client-side quick-jump search (HC-24): filters already fetched dates and open tasks by title. No server round trip.
import type { CardView, DateView } from "../features/views/domain/views";

export const MIN_QUERY = 2;
export const MAX_RESULTS = 8;

export type SearchHit =
  | { kind: "datum"; id: string; title: string; day: string }
  | { kind: "taak"; id: string; title: string };

export function searchItems(query: string, dates: DateView[], cards: CardView[]): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < MIN_QUERY) return [];
  const hit = (title: string) => title.toLowerCase().includes(q);
  const found: SearchHit[] = [
    ...dates.filter((d) => d.status !== "rejected" && hit(d.title)).map((d) => ({ kind: "datum" as const, id: d.id, title: d.title, day: d.day })),
    ...cards.filter((c) => !c.done && hit(c.title)).map((c) => ({ kind: "taak" as const, id: c.id, title: c.title })),
  ];
  return found.slice(0, MAX_RESULTS);
}
