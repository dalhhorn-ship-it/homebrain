// Things to do (HC-35 slice 3, ADR 0015): list items of the stored brief become idea cards. Pure: parsed blocks in, segments out.
// Nothing is invented: a link is the first link the item already has, a date is only read when the item states one.
import { isRealCivil } from "../../../core/model";
import { addDays } from "../../../platform/clock";
import { safeHref, type Block, type Inline } from "./markdown";

export interface Idea {
  /** The item as parsed, rendered like any other inline Markdown. */
  inline: Inline[];
  /** Plain text, at most 120 characters. */
  title: string;
  /** http/https only; null shows "geen link". */
  href: string | null;
  /** Civil date read from the item, or null. */
  date: string | null;
}
export type Segment = { t: "block"; block: Block } | { t: "idea"; idea: Idea };

export const TITLE_CAP = 120;

const plain = (xs: Inline[]): string => xs.map((x) => (x.t === "text" ? x.v : plain(x.c))).join("");
const firstLink = (xs: Inline[]): { href: string; label: string } | null => {
  for (const x of xs) {
    if (x.t === "a") return { href: x.href, label: plain(x.c) };
    if (x.t === "strong" || x.t === "em") { const f = firstLink(x.c); if (f) return f; }
  }
  return null;
};
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** First link node, else the first bare token that safeHref accepts; nothing else becomes a link. */
function hrefOf(xs: Inline[]): string | null {
  const a = firstLink(xs);
  if (a) return a.href;
  for (const tok of plain(xs).split(/\s+/)) {
    const href = safeHref(tok.replace(/^[(<[]+/, "").replace(/[.,;:!?)\]>]+$/, ""));
    if (href) return href;
  }
  return null;
}

/** Text without link nodes (their label is not the idea's name). */
const plainNoLinks = (xs: Inline[]): string => xs.map((x) => (x.t === "text" ? x.v : x.t === "a" ? " " : plainNoLinks(x.c))).join("");
const trimEnds = (s: string) => clean(s).replace(/^[\s,;:.\-–—([]+|[\s,;:.\-–—)\]]+$/g, "");

const hostOf = (href: string | null): string => { try { return href ? new URL(href).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };

function titleOf(xs: Inline[]): string {
  const first = xs.find((x) => !(x.t === "text" && !x.v.trim()));
  let t = first?.t === "strong" ? clean(plain(first.c)) : "";
  if (!t && first?.t === "a") t = trimEnds(plain(first.c));
  if (!t) {
    const all = clean(plainNoLinks(xs).replace(/https?:\/\/\S+/gi, " ").replace(new RegExp(DUTCH.source, "iu"), " ").replace(ISO, " "));
    t = trimEnds(trimEnds(all).split(/ - |:\s/)[0] ?? all);
  }
  if (!t) t = trimEnds(firstLink(xs)?.label ?? "");
  if (!t) t = trimEnds(plain(xs).replace(/https?:\/\/\S+/gi, " ")) || hostOf(hrefOf(xs)) || clean(plain(xs));
  return t.slice(0, TITLE_CAP).trim();
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mrt: 3, maart: 3, mar: 3, apr: 4, mei: 5, jun: 6, juni: 6, jul: 7, juli: 7, aug: 8, sep: 9, sept: 9, okt: 10, nov: 11, dec: 12 };
const monthOf = (w: string): number | undefined => MONTHS[w.toLowerCase()] ?? MONTHS[w.toLowerCase().slice(0, 3)];
const DUTCH = /(?<![\p{L}\d])(?:(?:ma|di|wo|do|vr|za|zo)[\p{L}]*\.?\s+)?(\d{1,2})\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december|jan|feb|mrt|apr|jun|jul|aug|sept|sep|okt|nov|dec)\b\.?(?:\s+(\d{4})\b)?/iu;
const ISO = /(?<!\d)(\d{4}-\d{2}-\d{2})(?!\d)/;
const pad = (n: number) => String(n).padStart(2, "0");

/** ISO `YYYY-MM-DD`, or Dutch "[za] 12 dec[ 2026]". Without a year: this year, or next year when that date is over 31 days past `today`. */
export function readDate(raw: string, today: string): string | null {
  const text = raw.replace(/https?:\/\/\S+/gi, " "); // a link such as .../2026-12-12/ is not a stated date
  const iso = ISO.exec(text);
  if (iso && isRealCivil(iso[1]!)) return iso[1]!;
  const m = DUTCH.exec(text);
  if (!m) return null;
  const month = monthOf(m[2]!);
  if (!month) return null;
  const day = Number(m[1]);
  if (m[3]) { const d = `${m[3]}-${pad(month)}-${pad(day)}`; return isRealCivil(d) ? d : null; }
  const year = Number(today.slice(0, 4));
  const d = `${year}-${pad(month)}-${pad(day)}`;
  if (!isRealCivil(d)) return null;
  if (d < addDays(today, -31)) { const next = `${year + 1}-${pad(month)}-${pad(day)}`; return isRealCivil(next) ? next : null; }
  return d;
}

export function ideaOf(inline: Inline[], today: string): Idea {
  return { inline, title: titleOf(inline), href: hrefOf(inline), date: readDate(plain(inline), today) };
}

/** List items (bullet or numbered) become ideas; headings and paragraphs pass through unchanged. */
export function ideasOf(blocks: Block[], today: string): Segment[] {
  return blocks.flatMap((b): Segment[] => (b.t === "ul" || b.t === "ol" ? b.items.map((i) => ({ t: "idea" as const, idea: ideaOf(i, today) })) : [{ t: "block" as const, block: b }]));
}

/** What "+ Agenda" hands to the Plan sheet: the link goes into the notes (nothing is saved until the parent confirms). */
export function prefillOf(idea: Idea): { title: string; type: "uitje"; date?: string; notes: string } {
  const notes = idea.href && idea.href.length + 6 <= 1000 ? `Bron: ${idea.href}` : "";
  return { title: idea.title, type: "uitje", ...(idea.date ? { date: idea.date } : {}), notes };
}
