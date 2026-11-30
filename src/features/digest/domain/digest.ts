// Sunday digest (HC-13): schedule decision and the pure builder. Dutch, plain text plus simple HTML.
// Newsletter text is shown only as a short inert headline; nothing here can add recipients or actions (ADR 0003).
import type { CardRow, DateRow, Owner, SummaryRow } from "../../../core/model";
import { addDays, localParts } from "../../../platform/clock";
import { sanitiseTitle } from "../../delivery/domain/sanitise";

export type Me = "Dan" | "Partner";
export const QUIET_WEEK = "Rustige week, niets bijzonders";
export const SEND_HOUR = 7;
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
}

export interface Digest { subject: string; text: string; html: string }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ownerName = (o: Owner) => (o === "Unassigned" ? "Niemand" : o);

export function buildDigest(i: DigestInput): Digest {
  const monday = addDays(i.slotDate, 1);
  const sunday = addDays(i.slotDate, 7);
  const base = i.appUrl.replace(/\/+$/, "");
  const sections: { title: string | null; lines: string[] }[] = [];

  const open = i.cards.filter((c) => c.status === "open");
  const byDue = (a: CardRow, b: CardRow) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.title.localeCompare(b.title);
  const mine = open.filter((c) => c.owner === i.me).sort(byDue);
  const other = open.filter((c) => c.owner !== i.me && c.owner !== "Unassigned").sort(byDue);
  const unassigned = open.filter((c) => c.owner === "Unassigned").sort(byDue);
  const cardLine = (c: CardRow) => `${ownerName(c.owner)}: ${sanitiseTitle(c.title)}${c.due ? ` (voor ${dutchDate(c.due)})` : ""}`;
  if (mine.length || other.length) sections.push({ title: "Taken", lines: [...mine, ...other].map(cardLine) });

  const day = (d: DateRow) => (d.all_day ? d.start.slice(0, 10) : localParts(new Date(d.start)).date);
  const week = i.dates
    .filter((d) => d.status !== "rejected" && d.visibility !== "work" && day(d) >= monday && day(d) <= sunday)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  const dateLines = week.map((d) => {
    const t = d.all_day ? "" : ` ${localParts(new Date(d.start)).time}`;
    return `${shortDay(day(d))}${t}: ${sanitiseTitle(d.title)}${d.kind === "test" ? " (toets)" : ""}`;
  });
  sections.push({ title: "Komende week", lines: dateLines.length ? dateLines : [QUIET_WEEK] });

  if (unassigned.length) sections.push({ title: "Nog open (nog niemand)", lines: unassigned.map(cardLine) });

  if (i.summaries.length) {
    sections.push({
      title: "Schoolnieuws",
      lines: [...i.summaries].sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((s) => `${headline(s.text)} - ${base}/#/nieuws?id=${encodeURIComponent(s.id)}`),
    });
  }
  if (i.reviewOpen > 0) {
    sections.push({ title: null, lines: [`${i.reviewOpen} ${i.reviewOpen === 1 ? "item wacht" : "items wachten"} op controle: ${base}/#/review`] });
  }
  if (i.runs.length) {
    sections.push({
      title: "Automatiseringen",
      lines: i.runs.map((r) => (r.failed ? `FOUT ${r.line}${r.errorSummary ? ` (${r.errorSummary})` : ""}` : r.line) + (r.tokens ? `, ${r.tokens} tokens` : "")),
    });
  }

  const subject = `Parent OS: week van ${dutchDate(monday)}`;
  const link = `Overzicht: ${base}/`;
  if (sections.length === 1 && !dateLines.length) {
    return { subject, text: `${QUIET_WEEK}\n\n${link}\n`, html: `<p>${QUIET_WEEK}</p><p><a href="${esc(base)}/">Overzicht</a></p>` };
  }
  const text = sections.map((s) => `${s.title ? `${s.title}\n` : ""}${s.lines.map((l) => `- ${l}`).join("\n")}`).join("\n\n");
  const html = sections.map((s) => `${s.title ? `<h3>${esc(s.title)}</h3>` : ""}<ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`).join("")
    + `<p><a href="${esc(base)}/">Overzicht</a></p>`;
  return { subject, text: `${text}\n\n${link}\n`, html };
}
