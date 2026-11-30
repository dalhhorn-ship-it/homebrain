// Saturday mail "de komende week" to Dan (HC-37 slice B, ADR 0016): slot decision and the mail builder. Pure.
// T18 (outbox content rule): every free-text field (kid name, schedule/date/card titles, day notes) passes sanitiseTitle(s, 80) when the
// mail model is built and is escaped again in HTML; all other text is a fixed template. No notes, no URLs except the APP_URL link, no tokens.
import { localParts } from "../../../platform/clock";
import { esc } from "../../digest/domain/digest-html";
import { lightPalette as L } from "../../../ui/tokens";
import { sanitiseTitle } from "../../delivery/domain/sanitise";
import { FREE_DAY, moreText, NO_TASKS, timeText } from "./print";
import type { MyWeek } from "./my-week";

/** Local hour (Europe/Amsterdam) in which the mail is queued, on a Saturday. One constant: the delivery run decides when it leaves (see RUNBOOK). */
export const WEEKMAIL_HOUR = 8;
export const JITTER_MINUTES = 45;

/** FNV-1a (32 bit) over the UTF-8 bytes of the lower-cased address. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(s.trim().toLowerCase())) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
/** Deterministic per-recipient minute inside the hour (0..44), so a 15-minute cron tick always lands on or after it. */
export const jitterMinute = (email: string): number => fnv1a(email) % JITTER_MINUTES;

/** The local Saturday (civil date) while the slot is open for this recipient (hour WEEKMAIL_HOUR, minute >= jitter), else null. DST-safe: wall clock. */
export function weekmailSlot(now: Date, email: string): string | null {
  const p = localParts(now);
  return p.weekday === 6 && p.hour === WEEKMAIL_HOUR && p.minute >= jitterMinute(email) ? p.date : null;
}

export interface WeekMail { subject: string; text: string; html: string }

const clean = (s: string) => sanitiseTitle(s, 80);
const WD = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
const dayText = (date: string, i: number) => `${WD[i]} ${Number(date.slice(8))}`;

/** Free text through sanitiseTitle once, here; nothing else in the mail comes from data. */
export function sanitiseWeek(w: MyWeek): MyWeek {
  return {
    ...w, kid: { ...w.kid, name: clean(w.kid.name) || "Kind" }, kids: [],
    days: w.days.map((d) => ({ ...d, note: d.note === null ? null : clean(d.note), blocks: d.blocks.map((b) => ({ ...b, title: clean(b.title) })) })),
    tasks: w.tasks.map((t) => ({ ...t, title: clean(t.title) })),
  };
}

export const weekmailSubject = (w: MyWeek) => `Week ${w.week.isoWeek}: ${w.week.label}`;

function textFor(w: MyWeek): string {
  const lines = [w.kid.name];
  w.days.forEach((d, i) => {
    lines.push(`  ${dayText(d.date, i)}${d.note ? ` (${d.note})` : ""}`);
    if (!d.blocks.length) lines.push(`    ${FREE_DAY}`);
    for (const b of d.blocks) lines.push(`    ${timeText(b) ? `${timeText(b)} ` : ""}${b.title} [${b.tag}]`);
  });
  lines.push(`  Weektaken${w.tasks.length ? ` (${w.progress.done} / ${w.progress.total} klaar)` : ""}`);
  if (!w.tasks.length) lines.push(`    ${NO_TASKS}`);
  for (const t of w.tasks) lines.push(`    [${t.done ? "x" : " "}] ${t.title}${t.late && !t.done ? " (te laat)" : ""}`);
  if (w.more) lines.push(`    ${moreText(w.more)}`);
  return lines.join("\n");
}

const FONT = "Arial,Helvetica,sans-serif";
const td = (style: string, inner: string) => `<td valign="top" style="${style}font-family:${FONT};font-size:13px;line-height:18px;color:${L["ink"]};">${inner}</td>`;

function htmlFor(w: MyWeek): string {
  const cols = w.days.map((d, i) => {
    const parts = [
      d.note ? `<span style="display:block;font-weight:700;color:${L["caution"]};">${esc(d.note)}</span>` : "",
      ...d.blocks.map((b) => `<span style="display:block;margin:0 0 6px 0;padding:0 0 0 6px;border-left:3px solid ${L["advisory"]};">${timeText(b) ? `<b>${esc(timeText(b))}</b> ` : ""}${esc(b.title)} <span style="font-size:11px;color:${L["ink-muted"]};">${esc(b.tag)}</span></span>`),
      d.blocks.length ? "" : `<span style="display:block;color:${L["ink-muted"]};font-style:italic;">${esc(FREE_DAY)}</span>`,
    ].join("");
    return td(`width:14%;padding:6px;border:1px solid ${L["line-strong"]};`, `<span style="display:block;font-weight:700;border-bottom:1px solid ${L["line"]};margin:0 0 4px 0;">${esc(dayText(d.date, i))}</span>${parts}`);
  }).join("");
  const tasks = w.tasks.length
    ? w.tasks.map((t) => `<tr>${td("padding:3px 0;width:26px;", `<span style="display:inline-block;width:16px;height:16px;border:2px solid ${L["ink"]};text-align:center;line-height:16px;font-weight:700;">${t.done ? "&#10003;" : "&nbsp;"}</span>`)}${td("padding:3px 0;", `${t.done ? `<span style="text-decoration:line-through;">${esc(t.title)}</span>` : esc(t.title)}${t.late && !t.done ? ` <span style="font-size:11px;color:${L["warning"]};">te laat</span>` : ""}`)}</tr>`).join("")
      + (w.more ? `<tr>${td("padding:3px 0;", "")}${td("padding:3px 0;font-weight:700;", esc(moreText(w.more)))}</tr>` : "")
    : `<tr>${td("padding:3px 0;", esc(NO_TASKS))}</tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:1040px;table-layout:fixed;margin:0 0 24px 0;">`
    + `<tr><td style="padding:0 0 8px 0;font-family:${FONT};"><span style="display:block;font-size:20px;font-weight:700;color:${L["ink"]};">Mijn week &ndash; ${esc(w.kid.name)}</span>`
    + `<span style="display:block;font-size:14px;color:${L["ink-muted"]};">Week ${w.week.isoWeek}, ${esc(w.week.label)}</span></td></tr>`
    + `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;"><tr>${cols}</tr></table></td></tr>`
    + `<tr><td style="padding:10px 0 0 0;"><span style="display:block;font-family:${FONT};font-size:15px;font-weight:700;color:${L["ink"]};">Weektaken${w.tasks.length ? ` <span style="font-weight:400;font-size:13px;color:${L["ink-muted"]};">${w.progress.done} / ${w.progress.total} klaar</span>` : ""}</span>`
    + `<table role="presentation" cellpadding="0" cellspacing="0" border="0">${tasks}</table></td></tr></table>`;
}

/** Page break between two kids' sections: a table, not a div (the mail has tables only); the break sits between the sections' texts. */
const PAGE_BREAK = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="page-break-after:always;break-after:page;"><tr><td style="font-size:1px;line-height:1px;height:1px;">&nbsp;</td></tr></table>`;

/**
 * The mail for the week after the Saturday: one section per kid (page break between), then the print link. `appUrl` is "" unless
 * it is https (safeAppUrl), then there is no link at all. `weeks` hold already planned Monday-to-Sunday models, same order as kids.
 */
export function buildWeekmail(input: { weeks: MyWeek[]; appUrl: string }): WeekMail {
  const weeks = input.weeks.map(sanitiseWeek);
  const first = weeks[0]!;
  const subject = weekmailSubject(first);
  const printUrl = input.appUrl ? `${input.appUrl.replace(/\/+$/, "")}/api/app/my-week/print?kid=both&week=${first.week.monday}` : "";
  const text = [`${subject}`, "", ...weeks.map(textFor).flatMap((t) => [t, ""]), ...(printUrl ? [`Print in de app: ${printUrl}`] : ["Print de week in de app via Meer."])].join("\n");
  const link = printUrl
    ? `<p style="margin:0;font-family:${FONT};font-size:15px;"><a href="${esc(printUrl)}" style="color:${L["beacon"]};font-weight:700;text-decoration:none;">Print in de app</a></p>`
    : `<p style="margin:0;font-family:${FONT};font-size:14px;color:${L["ink-muted"]};">Print de week in de app via Meer.</p>`;
  const html = `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>${esc(subject)}</title></head>`
    + `<body style="margin:0;padding:0;background:${L["surface"]};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${L["surface"]};"><tr><td align="center" style="padding:16px 8px;">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:1040px;"><tr><td style="padding:0 0 12px 0;font-family:${FONT};font-size:22px;font-weight:800;color:${L["ink"]};">${esc(subject)}</td></tr><tr><td>`
    + weeks.map(htmlFor).join(PAGE_BREAK)
    + `</td></tr><tr><td style="padding:8px 0 0 0;">${link}</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}
