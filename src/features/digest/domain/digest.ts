// Sunday digest (HC-13): schedule decision and the pure builder. Dutch, plain text plus simple HTML.
// Newsletter text is shown only as a short inert headline; nothing here can add recipients or actions (ADR 0003).
import type { Row } from "../../../core/channels";
import type { CardRow, DateRow, Owner, SummaryRow } from "../../../core/model";
import { addDays, localParts } from "../../../platform/clock";
import { sanitiseTitle } from "../../delivery/domain/sanitise";
import { renderDigestHtml, type MailLink, type MailModel, type MailWeekItem } from "./digest-html";

export type Me = "Dan" | "Partner";
export const QUIET_WEEK = "Rustige week, niets bijzonders";
export const SEND_HOUR = 7;
export const NEWS_CAP = 8;
const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const DAYS = ["ma", "di", "wo", "do", "vr", "za", "zo"];

/** Local Sunday date while the 07:xx Amsterdam hour is running (DST-safe: wall clock, not UTC), else null. */
export function digestSlot(now: Date): string | null {
  const p = localParts(now);
  return p.weekday === 7 && p.hour === SEND_HOUR ? p.date : null;
}

export function dutchDate(civil: string): string {
  const [y, m, d] = civil.split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]} ${y}`;
}
const shortDay = (civil: string) => {
  const [y, m, d] = civil.split("-").map(Number);
  return `${DAYS[(new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() + 6) % 7]} ${d}/${m}`;
};

/** First sentence or line of a summary, capped; the full text stays behind the link. */
export function headline(text: string, max = 100): string {
  const first = sanitiseTitle((text.trim().split(/\n|(?<=[.!?])\s/)[0] ?? "").replace(/^[-*•]\s+/, ""), 400); // T18: no marker text, no control characters
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}

export interface RunLine { line: string; failed: boolean; errorSummary?: string; tokens: number }

export interface DigestInput {
  me: Me;
  slotDate: string; // the Sunday
  cards: CardRow[];
  dates: DateRow[];
  summaries: SummaryRow[]; // already limited to those since the last digest
  reviewOpen: number;
  runs: RunLine[];
  appUrl: string;
  /** HC-38 Weekmail kind gate per row (default: everything shows). Applies to open cards by type and week dates by kind. */
  allow?: (row: Row) => boolean;
}

export interface Digest { subject: string; text: string; html: string }

const kidLabel = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
const ownerName = (o: Owner) => (o === "Unassigned" ? "Niemand" : o);

export function buildDigest(i: DigestInput): Digest {
  const monday = addDays(i.slotDate, 1);
  const sunday = addDays(i.slotDate, 7);
  const base = i.appUrl.replace(/\/+$/, "");
  const sections: { title: string | null; lines: string[] }[] = [];

  const allow = i.allow ?? (() => true);
  // HC-64: a deadline before the send day (the Sunday) is not nagged about in the mail; no due date or due on/after it stays.
  const open = i.cards.filter((c) => c.status === "open" && allow(c.type) && !(c.due && c.due.slice(0, 10) < i.slotDate));
  const byDue = (a: CardRow, b: CardRow) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.title.localeCompare(b.title);
  const mine = open.filter((c) => c.owner === i.me).sort(byDue);
  const other = open.filter((c) => c.owner !== i.me && c.owner !== "Unassigned").sort(byDue);
  const unassigned = open.filter((c) => c.owner === "Unassigned").sort(byDue);
  const cardLine = (c: CardRow) => `${ownerName(c.owner)}: ${sanitiseTitle(c.title)}${c.due ? ` (voor ${dutchDate(c.due)})` : ""}`;
  if (mine.length || other.length) sections.push({ title: "Taken", lines: [...mine, ...other].map(cardLine) });

  const day = (d: DateRow) => (d.all_day ? d.start.slice(0, 10) : localParts(new Date(d.start)).date);
  const week = i.dates
    .filter((d) => d.status !== "rejected" && d.visibility !== "work" && (d.kind === "dws" || allow(d.kind)) && day(d) >= monday && day(d) <= sunday)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  const tests = week.filter((d) => d.kind === "test"); // HC-64: tests only under Toetsen
  const nonTests = week.filter((d) => d.kind !== "test");
  const dateLines = nonTests.map((d) => {
    const t = d.all_day ? "" : ` ${localParts(new Date(d.start)).time}`;
    return `${shortDay(day(d))}${t}: ${sanitiseTitle(d.title)}`;
  });
  const testLines = tests.map((d) => `${shortDay(day(d))}: ${sanitiseTitle(d.title)}${d.kid_id ? ` (${kidLabel(d.kid_id)})` : ""}`);
  if (dateLines.length || !testLines.length) sections.push({ title: "Komende week", lines: dateLines.length ? dateLines : [QUIET_WEEK] });
  if (testLines.length) sections.push({ title: "Toetsen", lines: testLines });

  if (unassigned.length) sections.push({ title: "Nog open (nog niemand)", lines: unassigned.map(cardLine) });

  const sortedNews = [...i.summaries].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)); // newest first (Dan, 2026-11-30)
  const news = sortedNews.slice(0, NEWS_CAP);
  const newsMore = sortedNews.length - news.length;
  const newsHref = (id: string) => (base ? `${base}/#/nieuws?id=${encodeURIComponent(id)}` : null);
  if (news.length) {
    const lines = news.map((s) => `${headline(s.text)}${newsHref(s.id) ? ` - ${newsHref(s.id)}` : ""}`);
    if (newsMore > 0) lines.push(`+${newsMore} meer in de app`);
    sections.push({ title: "Schoolnieuws", lines });
  }
  if (i.reviewOpen > 0) {
    sections.push({ title: null, lines: [`${i.reviewOpen} ${i.reviewOpen === 1 ? "item wacht" : "items wachten"} op controle${base ? `: ${base}/#/review` : ""}`] });
  }
  if (i.runs.length) {
    sections.push({
      title: "Automatiseringen",
      lines: i.runs.map((r) => (r.failed ? `FOUT ${r.line}${r.errorSummary ? ` (${r.errorSummary})` : ""}` : r.line) + (r.tokens ? `, ${r.tokens} tokens` : "")),
    });
  }

  const subject = `Parent OS: week van ${dutchDate(monday)}`;
  const link = base ? `Overzicht: ${base}/\n` : "";
  const item = (d: DateRow): MailWeekItem => ({
    day: shortDay(day(d)), time: d.all_day ? "" : localParts(new Date(d.start)).time, title: sanitiseTitle(d.title), kind: d.kind, kid: d.kid_id ? kidLabel(d.kid_id) : null,
  });
  const weekItems = nonTests.map(item);
  const testItems = tests.map(item);
  const kids = new Map<string, MailWeekItem[]>();
  for (const it of testItems) kids.set(it.kid ?? "Algemeen", [...(kids.get(it.kid ?? "Algemeen") ?? []), it]);
  const openItems: MailLink[] = unassigned.map((c) => ({ text: cardLine(c), href: null }));
  if (i.reviewOpen > 0) openItems.push({ text: `${i.reviewOpen} ${i.reviewOpen === 1 ? "item wacht" : "items wachten"} op controle`, href: base ? `${base}/#/review` : null });
  const model: MailModel = {
    weekLabel: `Week van ${dutchDate(monday)}`, base, week: weekItems,
    quiet: !weekItems.length && !testItems.length && !mine.length && !other.length && !openItems.length && !news.length ? QUIET_WEEK : null,
    tasks: [...mine, ...other].map((c) => ({ owner: ownerName(c.owner), title: sanitiseTitle(c.title), due: c.due ? dutchDate(c.due) : null })),
    tests: [...kids].map(([kid, items]) => ({ kid, items })), open: openItems,
    news: news.map((s) => ({ text: headline(s.text), href: newsHref(s.id) })), newsMore,
    runs: i.runs.map((r) => ({ line: (r.failed ? `FOUT ${r.line}${r.errorSummary ? ` (${r.errorSummary})` : ""}` : r.line) + (r.tokens ? `, ${r.tokens} tokens` : ""), failed: r.failed })),
  };
  const first = week.length ? item(week[0]!) : undefined; // the preheader may still use a test
  const pre = first ? `${first.day}: ${first.title}` : model.tasks[0] ? `${model.tasks[0].owner}: ${model.tasks[0].title}` : QUIET_WEEK;
  const html = renderDigestHtml(model, pre);
  if (sections.length === 1 && !dateLines.length && !testLines.length) return { subject, text: `${QUIET_WEEK}\n\n${link}`, html };
  const text = sections.map((s) => `${s.title ? `${s.title}\n` : ""}${s.lines.map((l) => `- ${l}`).join("\n")}`).join("\n\n");
  return { subject, text: link ? `${text}\n\n${link}` : `${text}\n`, html };
}
