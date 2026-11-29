// Loui's printable week (HC-14): pure read model + A4 HTML. Only Loui's own tests, practise boxes, things to bring and family events.
// Never includes parent cards, owners, summaries, mail text or other kids' items.
import type { CardRow, DateRow, Kid } from "../../../core/model";
import { addDays, localParts } from "../../../platform/clock";

export interface WeekTest { id: string; title: string; boxes: string[] }
export interface WeekEvent { id: string; title: string; time: string | null }
export interface WeekDay { date: string; weekday: string; label: string; tests: WeekTest[]; bring: string[]; events: WeekEvent[] }
export interface LouiWeek { weekStart: string; weekEnd: string; prev: string; next: string; days: WeekDay[]; empty: boolean }

const DAYS = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];
const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

export const isCivil = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** Monday of the week containing the civil date. */
export function mondayOf(date: string): string {
  return addDays(date, 1 - localParts(new Date(`${date}T12:00:00Z`)).weekday);
}

export const dayLabel = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

export function louiKid(kids: Kid[]): Kid | undefined {
  return kids.find((k) => k.name.toLowerCase() === "loui"); // no fallback: never guess a child
}

const dateOf = (d: DateRow) => (d.all_day ? d.start.slice(0, 10) : localParts(new Date(d.start)).date);
const timeOf = (d: DateRow) => (d.all_day ? null : localParts(new Date(d.start)).time);

export function buildLouiWeek(input: { monday: string; dates: DateRow[]; cards: CardRow[]; loui: string | undefined }): LouiWeek {
  const { monday, dates, cards, loui } = input;
  const sun = addDays(monday, 6);
  const mine = (kid: string | null) => kid === loui || kid === null;
  const days: WeekDay[] = DAYS.map((weekday, i) => ({ date: addDays(monday, i), weekday, label: dayLabel(addDays(monday, i)), tests: [], bring: [], events: [] }));
  const at = (date: string) => days.find((d) => d.date === date);

  for (const d of dates) {
    if (d.status !== "confirmed" || !loui) continue;
    const day = at(dateOf(d));
    if (!day) continue;
    if (d.kind === "test") {
      if (d.kid_id !== loui) continue;
      const own = cards.filter((c) => c.type === "oefenen" && c.test_date_id === d.id && c.kid_id === loui);
      const boxes = own.slice(0, 3).map((c) => c.title);
      while (boxes.length < 2) boxes.push("");
      day.tests.push({ id: d.id, title: d.title, boxes });
    } else if (d.visibility === "family" && mine(d.kid_id)) {
      const school = d.kind === "study_day" || d.kind === "holiday" || (d.kind === "event" && d.attend);
      if (school) day.events.push({ id: d.id, title: d.title, time: timeOf(d) });
    }
  }
  for (const c of cards) {
    if (c.type !== "meenemen" || c.status === "done" || !c.due || !loui || c.kid_id !== loui) continue; // bring items must be Loui's own: kid-less meenemen cards may be parent-only (coordinator decision)
    at(c.due)?.bring.push(c.title);
  }
  for (const d of days) d.events.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const empty = days.every((d) => !d.tests.length && !d.bring.length && !d.events.length);
  return { weekStart: monday, weekEnd: sun, prev: addDays(monday, -7), next: addDays(monday, 7), days, empty };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

/** One A4 page, large black-and-white type; weekend days only when they have items. */
export function renderPrint(w: LouiWeek): string {
  const shown = w.days.filter((d, i) => i < 5 || d.tests.length || d.bring.length || d.events.length);
  const body = w.empty
    ? `<p class="empty">Geen toetsen of afspraken deze week</p>`
    : shown.map((d) => {
      const parts = [
        ...d.events.map((e) => `<p class="ev">${e.time ? `${esc(e.time)} ` : ""}${esc(e.title)}</p>`),
        ...d.tests.map((t) => `<div class="test"><p><b>Toets:</b> ${esc(t.title)}</p><ul>${t.boxes.map((b) => `<li>☐ ${esc(b) || "&nbsp;"}</li>`).join("")}</ul></div>`),
        ...d.bring.map((b) => `<p class="bring">Meenemen: ${esc(b)}</p>`),
      ];
      return `<section><h2>${d.weekday} ${d.label}</h2>${parts.join("")}</section>`;
    }).join("");
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Loui's week</title>
<style>@page{size:A4;margin:12mm}body{font:20pt/1.3 Arial,sans-serif;color:#000;background:#fff;margin:0}
h1{font-size:28pt;margin:0 0 6mm}h2{font-size:22pt;border-bottom:2px solid #000;margin:4mm 0 2mm}p,ul{margin:1mm 0}ul{list-style:none;padding:0}
.test{break-inside:avoid;page-break-inside:avoid}section{break-inside:avoid-page}.empty{font-size:24pt;margin-top:20mm}</style></head>
<body><h1>Loui's week ${dayLabel(w.weekStart)} - ${dayLabel(w.weekEnd)}</h1>${body}</body></html>`;
}
