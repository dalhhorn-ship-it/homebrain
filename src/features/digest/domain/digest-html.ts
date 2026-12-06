// HC-30: email-safe HTML for the Sunday digest. Table layout, inline styles (light), a prefers-color-scheme block (dark),
// system fonts, no images/scripts/external resources. Colours come from src/ui/tokens.ts only. Every string is escaped.
import { darkPalette, lightPalette, type Palette } from "../../../ui/tokens";

export interface MailWeekItem { day: string; time: string; title: string; kind: string; kid: string | null }
export interface MailTask { owner: string; title: string; due: string | null }
export interface MailLink { text: string; href: string | null }
export interface MailRun { line: string; failed: boolean }
export interface MailModel {
  weekLabel: string;
  base: string; // "" = no links, no button
  week: MailWeekItem[];
  quiet: string | null; // shown when there is nothing at all but the footer
  tasks: MailTask[];
  tests: { kid: string; items: MailWeekItem[] }[];
  open: MailLink[];
  news: MailLink[];
  newsMore: number;
  runs: MailRun[];
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
// Mirrors the app's agenda-card kind colours (public/app.css).
const KIND_TOKEN: Record<string, string> = {
  study_day: "beacon-strong", holiday: "clear", birthday: "kid-3", event: "advisory", deadline: "caution", test: "kid-2",
};
const kindToken = (kind: string) => KIND_TOKEN[kind] ?? "ink-muted";
const kidToken = (kid: string) => `kid-${(([...kid].reduce((h, c) => h + c.charCodeAt(0), 0)) % 5) + 1}`;

const darkCss = (): string => {
  const rules: string[] = [
    `.pb{background:${darkPalette["bg"]} !important}`,
    `.pc{background:${darkPalette["surface"]} !important;border-color:${darkPalette["line"]} !important}`,
    `.pi{color:${darkPalette["ink"]} !important}`,
    `.pm{color:${darkPalette["ink-muted"]} !important}`,
    `.pl{border-color:${darkPalette["line"]} !important}`,
    `.pbtn{background:${darkPalette["beacon"]} !important}.pbtn a{color:${darkPalette["on-beacon"]} !important}`,
    `.a{color:${darkPalette["beacon"]} !important}.pw{color:${darkPalette["warning"]} !important}`, // HC-64: links and failed runs stay readable in dark
  ];
  for (const t of new Set([...Object.values(KIND_TOKEN), "ink-muted", "kid-1", "kid-2", "kid-3", "kid-4", "kid-5"])) {
    rules.push(`.c-${t}{background:${darkPalette[t]} !important;color:${darkPalette["on-kid"]} !important}.k-${t}{color:${darkPalette[t]} !important}`);
  }
  return `@media (prefers-color-scheme: dark){${rules.join("")}}`;
};

/** HC-64: every light-mode layout/colour style is inline (Gmail app and others strip <style>); the head block keeps only dark mode. */
const inlineStyles = (L: Palette) => ({
  row: `padding:6px 16px;font-family:${FONT};font-size:15px;line-height:21px;color:${L["ink"]}`,
  title: `padding:14px 16px 6px 16px;font-family:${FONT};font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${L["ink"]}`,
  run: `padding:3px 16px;font-family:${FONT};font-size:13px;line-height:18px;color:${L["ink-muted"]}`,
  chip: (t: string) => `display:inline-block;min-width:54px;padding:2px 8px;margin-right:8px;border-radius:6px;background:${L[t]};background-color:${L[t]};color:${L["on-kid"]};font-size:12px;font-weight:700;text-align:center;white-space:nowrap`,
  muted: `color:${L["ink-muted"]}`,
  kid: (t: string) => `font-weight:600;color:${L[t]}`,
  link: `color:${L["beacon"]};text-decoration:none`,
});

export function renderDigestHtml(m: MailModel, preheader: string): string {
  const L: Palette = lightPalette;
  const S = inlineStyles(L);
  const link = (path: string) => `${m.base}${path}`;
  const kidTag = (kid: string | null) => {
    if (!kid) return "";
    const t = kidToken(kid);
    return ` <span class="k-${t}" style="${S.kid(t)}">${esc(kid)}</span>`;
  };
  const card = (title: string, rows: string[]) =>
    `<tr><td style="padding:0 0 12px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="pc" style="background:${L["surface"]};border:1px solid ${L["line"]};border-radius:12px;padding:4px">`
    + `<tr><td class="pi" style="${S.title}">${esc(title)}</td></tr>`
    + rows.join("") + `<tr><td style="font-size:0;line-height:8px;height:8px">&nbsp;</td></tr></table></td></tr>`;
  const row = (inner: string) => `<tr><td class="pi" style="${S.row}">${inner}</td></tr>`;
  const chip = (it: MailWeekItem) => {
    const t = kindToken(it.kind);
    return `<span class="c-${t}" style="${S.chip(t)}">${esc(it.day)}</span>&nbsp;`;
  };
  const weekRow = (it: MailWeekItem) => row(`${chip(it)}${it.time ? `<span class="pm" style="${S.muted}">${esc(it.time)} </span>` : ""}${esc(it.title)}${kidTag(it.kid)}`);
  const linkOr = (l: MailLink) => (l.href ? `<a href="${esc(l.href)}" class="a" style="${S.link}">${esc(l.text)}</a>` : esc(l.text));

  const sections: string[] = [];
  if (m.week.length) sections.push(card("Komende week", m.week.map(weekRow)));
  if (m.tasks.length) {
    sections.push(card("Taken", m.tasks.map((t) => row(
      `<span class="pm" style="${S.muted};font-weight:600">${esc(t.owner)}</span> ${esc(t.title)}${t.due ? ` <span class="pm" style="${S.muted}">(voor ${esc(t.due)})</span>` : ""}`))));
  }
  if (m.tests.length) {
    const rows: string[] = [];
    for (const g of m.tests) {
      rows.push(row(`<strong>${esc(g.kid)}</strong>`));
      for (const it of g.items) rows.push(row(`${chip(it)}${esc(it.title)}`));
    }
    sections.push(card("Toetsen", rows));
  }
  if (m.open.length) sections.push(card("Nog open", m.open.map((o) => row(linkOr(o)))));
  if (m.news.length) {
    const rows = m.news.map((n) => row(linkOr(n)));
    if (m.newsMore > 0) rows.push(row(`<span class="pm" style="${S.muted}">+${m.newsMore} meer in de app</span>`));
    sections.push(card("Schoolnieuws", rows));
  }
  sections.push(card("Automatiseringen", m.runs.length
    ? m.runs.map((r) => `<tr><td class="${r.failed ? "pw" : "pm"}" style="${S.run}${r.failed ? `;color:${L["warning"]}` : ""}">${esc(r.line)}</td></tr>`)
    : [`<tr><td class="pm" style="${S.run}">Geen automatiseringen gedraaid.</td></tr>`]));

  const button = m.base
    ? `<tr><td align="center" style="padding:4px 0 16px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="pbtn" style="background:${L["beacon"]};border-radius:8px">`
      + `<a href="${esc(link("/"))}" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:15px;font-weight:700;color:${L["on-beacon"]};text-decoration:none">Open Parent OS</a></td></tr></table></td></tr>`
    : "";
  const quiet = m.quiet ? `<tr><td class="pi" style="padding:0 0 12px 0;font-family:${FONT};font-size:15px;color:${L["ink"]}">${esc(m.quiet)}</td></tr>` : "";

  return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>Parent OS</title>`
    + `<style>${darkCss()}</style></head>`
    + `<body class="pb" style="margin:0;padding:0;background:${L["bg"]}">`
    + `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${L["bg"]}">${esc(preheader)}</div>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="pb" style="background:${L["bg"]}"><tr><td align="center" style="padding:16px 8px">`
    + `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">`
    + `<tr><td style="padding:8px 4px 16px 4px;font-family:${FONT}"><div class="pi" style="font-size:22px;font-weight:800;color:${L["ink"]}">Parent OS</div>`
    + `<div class="pm" style="font-size:14px;color:${L["ink-muted"]}">${esc(m.weekLabel)}</div></td></tr>`
    + quiet + sections.join("") + button
    + `</table></td></tr></table></body></html>`;
}
