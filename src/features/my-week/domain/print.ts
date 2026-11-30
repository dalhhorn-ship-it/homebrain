// "Mijn week" on paper (HC-37 slice A, ADR 0016): server-rendered A4 landscape from the same MyWeek model as the wall, so screen and
// paper cannot differ. One section per kid with a page break between; black on white; no buttons in print media.
import type { MyWeek } from "./my-week";

/** The only script on the page (the Afdrukken button). The route allows exactly this script by hash, so the app's `script-src 'self'` stays strict. */
export const PRINT_SCRIPT = "document.getElementById('print').addEventListener('click',function(){window.print()});";
/** sha256 of PRINT_SCRIPT (a test pins it). */
export const PRINT_SCRIPT_HASH = "sha256-7FQr+HlYEk6BuAsQ25jhWlBXQUaaNKNhVedKFH06CUo=";
export const PRINT_CSP = `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src '${PRINT_SCRIPT_HASH}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`;

export const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

const WD = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
export const FREE_DAY = "Vrije dag, geen vaste blokken";
export const NO_TASKS = "Geen taken deze week";
export const timeText = (b: { start: string | null; end: string | null }) => (b.start ? (b.end ? `${b.start}-${b.end}` : b.start) : "");
export const moreText = (n: number) => `+${n} meer`;

/** One kid's page: header, seven columns, Weektaken with a box per task (ticked when done). */
export function renderKidPage(w: MyWeek): string {
  const days = w.days.map((d, i) => {
    const parts = [
      d.note ? `<p class="note">${esc(d.note)}</p>` : "",
      ...d.blocks.map((b) => `<div class="blk">${b.start ? `<span class="tm">${esc(timeText(b))}</span> ` : ""}<span class="tt">${esc(b.title)}</span> <span class="tg">${esc(b.tag)}</span></div>`),
      d.blocks.length ? "" : `<p class="free">${FREE_DAY}</p>`,
    ].filter(Boolean);
    return `<div class="day"><h3>${WD[i]} ${Number(d.date.slice(8))}${d.date === w.today ? " (vandaag)" : ""}</h3>${parts.join("")}</div>`;
  }).join("");
  const tasks = w.tasks.length
    ? `<ul class="tasks">${w.tasks.map((t) => `<li><span class="box${t.done ? " on" : ""}">${t.done ? "&#10003;" : ""}</span> <span class="${t.done ? "dn" : ""}">${esc(t.title)}</span>${t.late && !t.done ? ' <span class="tg">te laat</span>' : ""}</li>`).join("")}</ul>${w.more ? `<p class="more">${moreText(w.more)}</p>` : ""}`
    : `<p class="free">${NO_TASKS}</p>`;
  return `<section class="kid"><header><h1>Mijn week &ndash; ${esc(w.kid.name)}</h1><p>Week ${w.week.isoWeek}, ${esc(w.week.label)}</p></header><div class="grid">${days}</div><div class="wt"><h2>Weektaken${w.tasks.length ? ` <span class="pg">${w.progress.done} / ${w.progress.total} klaar</span>` : ""}</h2>${tasks}</div></section>`;
}

const STYLE = `@page{size:A4 landscape;margin:10mm}
*{box-sizing:border-box}body{margin:0;font:9pt/1.25 Arial,Helvetica,sans-serif;color:#000;background:#fff}
.kid{break-after:page;page-break-after:always;height:190mm;display:flex;flex-direction:column}.kid:last-of-type{break-after:auto;page-break-after:auto}
header{display:flex;align-items:baseline;gap:8mm;border-bottom:1.5px solid #000;margin-bottom:2mm}h1{font-size:16pt;margin:0}header p{margin:0;font-size:12pt}
.grid{flex:1;display:grid;grid-template-columns:repeat(7,1fr);gap:1.5mm;min-height:0}
.day{border:1px solid #000;padding:1mm 1.5mm;overflow:hidden}h3{font-size:9.5pt;margin:0 0 1mm;border-bottom:1px solid #000}
.blk{margin:0 0 1.2mm;padding-left:1mm;border-left:2px solid #000;break-inside:avoid}.tm{font-weight:bold}.tg{font-size:7pt;border:1px solid #000;padding:0 1mm;text-transform:uppercase}
.note{font-weight:bold;margin:0 0 1mm}.free{margin:0;color:#000;font-style:italic}
.wt{margin-top:2mm;border-top:1.5px solid #000}h2{font-size:11pt;margin:1mm 0}.pg{font-weight:normal;font-size:9pt}
.tasks{list-style:none;margin:0;padding:0;columns:2;column-gap:8mm}.tasks li{break-inside:avoid;margin:0 0 1.5mm;font-size:10pt}
.box{display:inline-block;width:4.5mm;height:4.5mm;border:1.5px solid #000;vertical-align:middle;text-align:center;line-height:4mm;font-weight:bold}.dn{text-decoration:line-through}.more{margin:1mm 0 0;font-weight:bold}
.bar{display:none}
@media screen{body{background:#f5f6f8;color:#15161a;padding:12px 16px;font-size:12pt}.kid{height:auto;background:#fff;border:1px solid #e3e5ea;padding:8px;margin:0 0 12px}
.bar{display:flex;gap:8px;align-items:center;margin-bottom:12px}.bar a,.bar button{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #83888f;border-radius:6px;background:#fff;color:#15161a;font:inherit;text-decoration:none;cursor:pointer}
.bar button{background:#4651d6;border-color:#4651d6;color:#fff;font-weight:600;margin-left:auto}.grid{grid-template-columns:repeat(7,minmax(110px,1fr));overflow-x:auto}}
@media print{.bar{display:none}}`;

/** The A4 page(s): one section per week model, in the given order. `title` names the page in the browser tab. */
export function renderPrint(weeks: MyWeek[], title = "Mijn week"): string {
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head>`
    + `<body><div class="bar"><a href="/#meer">&lsaquo; Meer</a><button type="button" id="print">Afdrukken</button></div>${weeks.map(renderKidPage).join("")}<script>${PRINT_SCRIPT}</script></body></html>`;
}
