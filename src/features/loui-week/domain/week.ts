// A kid's printable week (HC-14, HC-28): pure read model + A4 HTML. Only that kid's own tests, practise moments, things to bring, Schema
// entries and family events. Never includes parent cards, owners, summaries, mail text or other kids' items.
import type { CardRow, DateRow, Kid } from "../../../core/model";
import { addDays, localParts } from "../../../platform/clock";
import { isSchoolTitle, occurrences, whenLabel, type HolidaySpan, type ScheduleEntry } from "../../schedule/domain/schedule";

export type LineType = "school" | "sport" | "bso" | "toets" | "oefenen" | "meenemen";
/** A test sits on its own day; its practise moments are listed on the days they are due (with a tick box), never repeated here. */
export interface WeekTest { id: string; title: string }
export interface WeekEvent { id: string; title: string; time: string | null }
export interface WeekEntry { id: string; text: string; type: "sport" | "bso" }
export interface WeekDay {
  date: string; weekday: string; label: string; school: string | null; holiday: string | null; /** HC-59: Day a Week School replaces the School line on this day (text, e.g. "08:45-14:45"). */ dwsText?: string | null;
  schedule: WeekEntry[]; tests: WeekTest[]; practise: string[]; bring: string[]; events: WeekEvent[];
}
export interface SoonItem { date: string; weekday: string; label: string; title: string; type: "toets" | "oefenen" | "deadline" }
export interface WeekKid { id: string; name: string }
export interface LouiWeek {
  weekStart: string; weekEnd: string; prev: string; next: string; days: WeekDay[]; empty: boolean;
  kid: WeekKid | null; kids: WeekKid[]; icons: boolean; soon: SoonItem[]; soonMore: number;
}

const DAYS = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];
const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
export const SOON_CAP = 6;
export const SOON_EMPTY = "Niets belangrijks de 2 weken erna";
export const ICONS: Record<LineType, string> = { school: "🏫", sport: "⚽", bso: "🏠", toets: "📝", oefenen: "✏️", meenemen: "🎒" };

export const isCivil = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** Monday of the week containing the civil date. */
export function mondayOf(date: string): string {
  return addDays(date, 1 - localParts(new Date(`${date}T12:00:00Z`)).weekday);
}

export const dayLabel = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const weekdayName = (date: string) => DAYS[localParts(new Date(`${date}T12:00:00Z`)).weekday - 1]!;

export function louiKid(kids: Kid[]): Kid | undefined {
  return kids.find((k) => k.name.toLowerCase() === "loui"); // no fallback: never guess a child
}
/** The kid named by ?kid= (id or name, any case); no value = Loui; null = unknown kid. */
export function pickKid(kids: Kid[], q: string | undefined): Kid | undefined | null {
  if (q === undefined || q === "") return louiKid(kids);
  return kids.find((k) => k.id === q || k.name.toLowerCase() === q.toLowerCase()) ?? null;
}

const dateOf = (d: DateRow) => (d.all_day ? d.start.slice(0, 10) : localParts(new Date(d.start)).date);
const endOf = (d: DateRow) => (d.end ? (d.all_day ? d.end.slice(0, 10) : localParts(new Date(d.end)).date) : dateOf(d));
const timeOf = (d: DateRow) => (d.all_day ? null : localParts(new Date(d.start)).time);

export interface WeekInput { monday: string; dates: DateRow[]; cards: CardRow[]; kid: string | undefined; name?: string; kids?: Kid[]; entries?: ScheduleEntry[] }

export function buildLouiWeek(input: WeekInput): LouiWeek {
  const { monday, dates, cards, kid } = input;
  const sun = addDays(monday, 6);
  const name = input.name ?? "Loui";
  const mine = (k: string | null) => k === kid || k === null;
  const live = (d: DateRow) => d.status === "confirmed";
  const breaks = dates.filter((d) => (d.kind === "holiday" || d.kind === "study_day") && d.status !== "rejected" && d.visibility !== "work");
  const holidayOn = (day: string) => breaks.find((d) => dateOf(d) <= day && endOf(d) >= day)?.title ?? null;
  const spans: HolidaySpan[] = breaks.filter((d) => d.kind === "holiday").map((d) => ({ from: dateOf(d), until: endOf(d) }));
  const days: WeekDay[] = DAYS.map((weekday, i) => {
    const date = addDays(monday, i);
    const holiday = holidayOn(date);
    const dwsDate = kid ? dates.find((d) => d.kind === "dws" && live(d) && d.visibility !== "work" && d.kid_id === kid && dateOf(d) === date) : undefined;
    const dws = dwsDate ? `Day a Week School${dwsDate.all_day ? "" : ` ${timeOf(dwsDate)}${dwsDate.end ? `-${localParts(new Date(dwsDate.end)).time}` : ""}`}` : null;
    const school = i < 5 && !dws ? (holiday ?? (i === 2 ? "School (korte dag)" : "School")) : null;
    return { date, weekday, label: dayLabel(date), school, dwsText: dws, holiday, schedule: [], tests: [], practise: [], bring: [], events: [] };
  });
  const at = (date: string) => days.find((d) => d.date === date);

  for (const d of dates) {
    if (!live(d) || !kid) continue;
    const day = at(dateOf(d));
    if (!day) continue;
    if (d.kind === "test") {
      if (d.kid_id !== kid) continue;
      day.tests.push({ id: d.id, title: d.title });
    } else if (d.visibility === "family" && mine(d.kid_id) && d.kind === "event" && d.attend) {
      day.events.push({ id: d.id, title: d.title, time: timeOf(d) });
    }
  }
  for (const c of cards) {
    if (!c.due || !kid || c.kid_id !== kid || c.status === "done") continue; // must be the kid's own: kid-less cards may be parent-only
    if (c.type === "meenemen") at(c.due)?.bring.push(c.title);
    else if (c.type === "oefenen") at(c.due)?.practise.push(c.title);
  }
  const mineEntries = (input.entries ?? []).filter((e) => e.kid_id === kid);
  const byId = new Map(mineEntries.map((e) => [e.id, e]));
  for (const o of occurrences(mineEntries, monday, sun, spans)) {
    if (isSchoolTitle(o.title)) continue; // the day's own "School" line above already says it (the seeded School entries would repeat it)
    const e = byId.get(o.entryId)!;
    const text = `${o.title}${o.place ? ` (${o.place})` : ""} - ${whenLabel(e)}`;
    at(o.date)?.schedule.push({ id: o.entryId, text, type: o.dayPart || /^bso\b/i.test(o.title) ? "bso" : "sport" });
  }
  for (const d of days) d.events.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const empty = days.every((d) => !d.tests.length && !d.bring.length && !d.events.length && !d.practise.length && !d.schedule.length);

  // Binnenkort: the kid's important items in the 2 weeks after this week (tests, deadlines, practise moments of a test).
  const from = addDays(sun, 1), to = addDays(sun, 14);
  const soonAll: SoonItem[] = [];
  const push = (date: string, title: string, type: SoonItem["type"]) => { if (date >= from && date <= to) soonAll.push({ date, weekday: weekdayName(date), label: dayLabel(date), title, type }); };
  if (kid) {
    for (const d of dates) if (live(d) && d.kid_id === kid && (d.kind === "test" || d.kind === "deadline")) push(dateOf(d), d.title, d.kind === "test" ? "toets" : "deadline");
    for (const c of cards) if (c.type === "oefenen" && c.test_date_id && c.kid_id === kid && c.due && c.status !== "done") push(c.due, c.title, "oefenen");
  }
  const rank = { deadline: 0, oefenen: 1, toets: 2 };
  soonAll.sort((a, b) => a.date.localeCompare(b.date) || rank[a.type] - rank[b.type] || a.title.localeCompare(b.title));
  return {
    weekStart: monday, weekEnd: sun, prev: addDays(monday, -7), next: addDays(monday, 7), days, empty,
    kid: kid ? { id: kid, name } : null, kids: (input.kids ?? []).map((k) => ({ id: k.id, name: k.name })),
    icons: name.toLowerCase() === "edial", soon: soonAll.slice(0, SOON_CAP), soonMore: Math.max(0, soonAll.length - SOON_CAP),
  };
}

/** The only script on the page (the Afdrukken button). The route allows exactly this script by hash, so the app's `script-src 'self'` stays strict. */
export const PRINT_SCRIPT = "document.getElementById('print').addEventListener('click',function(){window.print()});";
export const PRINT_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'sha256-7FQr+HlYEk6BuAsQ25jhWlBXQUaaNKNhVedKFH06CUo='; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

export const weekTitle = (w: LouiWeek) => `Week van ${w.kid?.name ?? "Loui"}`;

/** One A4 page, readable black-and-white type, all 7 days and the Binnenkort block. */
export function renderPrint(w: LouiWeek): string {
  const ic = (t: LineType) => (w.icons ? `<span class="ic" aria-hidden="true">${ICONS[t]}</span> ` : "");
  const body = w.days.map((d) => {
    const parts = [
      d.dwsText ? `<p class="dws"><span class="dwsbox">DWS</span> ${esc(d.dwsText)}</p>` : "",
      d.school ? `<p class="${d.holiday ? "hol" : "sch"}">${ic("school")}${esc(d.school)}</p>` : d.holiday ? `<p class="hol">${esc(d.holiday)}</p>` : "",
      ...d.schedule.map((e) => `<p class="ev">${ic(e.type)}${esc(e.text)}</p>`),
      ...d.events.map((e) => `<p class="ev">${e.time ? `${esc(e.time)} ` : ""}${esc(e.title)}</p>`),
      ...d.tests.map((t) => `<div class="test"><p>${ic("toets")}<b>Toets:</b> ${esc(t.title)}</p></div>`),
      ...d.practise.map((p) => `<p class="prac"><span class="box" aria-hidden="true">☐</span> ${ic("oefenen")}Oefenen: ${esc(p)}</p>`),
      ...d.bring.map((b) => `<p class="bring">${ic("meenemen")}Meenemen: ${esc(b)}</p>`),
    ].filter(Boolean);
    if (!parts.length) parts.push(`<p class="quiet">Niets bijzonders</p>`);
    return `<section><h2>${d.weekday} ${d.label}</h2>${parts.join("")}</section>`;
  }).join("");
  const soon = w.soon.length
    ? `<ul class="soon">${w.soon.map((s) => `<li>${ic(s.type === "toets" ? "toets" : "oefenen")}${s.weekday} ${s.label}: ${esc(s.title)}</li>`).join("")}${w.soonMore ? `<li>+${w.soonMore} meer</li>` : ""}</ul>`
    : `<p class="quiet">${SOON_EMPTY}</p>`;
  const kidNav = w.kids.length > 1
    ? `<nav>${w.kids.map((k) => `<a href="/api/app/loui-week/print?kid=${encodeURIComponent(k.name)}&amp;week=${w.weekStart}"${k.id === w.kid?.id ? ' aria-current="page"' : ""}>${esc(k.name)}</a>`).join(" ")}</nav>`
    : "";
  // On screen only (hidden in print): back to the app's Meer menu, the kid switcher and the print action.
  const nav = `<div class="noprint bar"><a class="back" href="/#meer">‹ Meer</a>${kidNav}<button type="button" id="print">Afdrukken</button></div>`;
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(weekTitle(w))}</title>
<style>@page{size:A4;margin:10mm}body{font:13pt/1.25 Arial,sans-serif;font-family:Arial,sans-serif;color:#000;background:#fff;margin:0}
h1{font-size:20pt;margin:0 0 3mm}h2{font-size:15pt;border-bottom:1.5px solid #000;margin:2.5mm 0 1mm}h3{font-size:15pt;margin:3mm 0 1mm}p,ul{margin:.5mm 0}ul{list-style:none;padding:0}
.dwsbox{border:1.5px solid #000;padding:0 1.5mm;font-weight:bold}.test{break-inside:avoid;page-break-inside:avoid}section{break-inside:avoid}.hol{font-weight:bold}.quiet{color:#444}.noprint{margin-bottom:2mm}.ic{font-size:13pt}.box{font-size:14pt}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.bar nav{display:flex;gap:6px;flex:1}
@media screen{body{background:#f5f6f8;color:#15161a;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:16px;padding:12px 16px;max-width:760px;margin:0 auto}
h1{font-size:22px}h2{font-size:16px;border-bottom:1px solid #e3e5ea}h3{font-size:16px}.quiet{color:#5a5f6a}.bar{margin-bottom:12px}
.bar a,.bar button{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #83888f;border-radius:6px;background:#fff;color:#15161a;font:inherit;text-decoration:none;cursor:pointer}
.bar a[aria-current]{background:#eceeff;border-color:#4651d6;color:#363fb8}.bar button{background:#4651d6;border-color:#4651d6;color:#fff;font-weight:600;margin-left:auto}
section{background:#fff;border:1px solid #e3e5ea;border-radius:8px;padding:6px 12px;margin:8px 0}}
@media print{.noprint{display:none}}</style></head>
<body>${nav}<h1>${esc(weekTitle(w))} ${dayLabel(w.weekStart)} - ${dayLabel(w.weekEnd)}</h1>${body}<h3>Binnenkort</h3>${soon}<script>${PRINT_SCRIPT}</script></body></html>`;
}
