// "Mijn week" on paper (HC-37 slice A, ADR 0016; HC-40, ADR 0018): server-rendered A4 landscape from the same MyWeek model as the wall, so screen and
// paper cannot differ. One page per kid, or both kids on one page (renderBothPage); black on white; no buttons at all, the bar with the back link is screen only.
import type { MyWeek } from "./my-week";

/** The only script on the page: opens the browser's print dialog once the page has loaded (the app's Print links open this page; no button on the paper). The route allows exactly this script by hash, so the app's `script-src 'self'` stays strict. */
export const PRINT_SCRIPT = "window.addEventListener('load',function(){window.print()});";
/** sha256 of PRINT_SCRIPT (a test pins it). */
export const PRINT_SCRIPT_HASH = "sha256-k8m007UhMIXqxYiEYBKPEv0H2JSzPwY7QayKqpmdxCc=";
export const PRINT_CSP = `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src '${PRINT_SCRIPT_HASH}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`;

/** Screen-only note on the bar: a print dialog set to "Margins: none" overrides @page, the page cannot force it (HC-49). */
export const PRINT_HINT = "Staat het afdrukvoorbeeld randloos? Kies bij Marges: Standaard en bij Schaal: 100%.";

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
    ? `<ul class="tasks">${w.tasks.map((t) => `<li><span class="box${t.done ? " on" : ""}">${t.done ? "✓" : ""}</span> <span class="${t.done ? "dn" : ""}">${esc(t.title)}</span>${t.late && !t.done ? ' <span class="tg">te laat</span>' : ""}</li>`).join("")}</ul>${w.more ? `<p class="more">${moreText(w.more)}</p>` : ""}`
    : `<p class="free">${NO_TASKS}</p>`;
  return `<section class="kid"><header><h1>Mijn week &ndash; ${esc(w.kid.name)}</h1><p>Week ${w.week.isoWeek}, ${esc(w.week.label)}</p></header><div class="grid">${days}</div><div class="wt"><h2>Weektaken${w.tasks.length ? ` <span class="pg">${w.progress.done} / ${w.progress.total} klaar</span>` : ""}</h2>${tasks}</div></section>`;
}

/** Blocks per day cell on the both-kids page: more than this shows the first CAP-1 blocks and "+N" (a fixed line budget, never silent clipping). */
export const BOTH_CAP = 8;

function bothCell(d: MyWeek["days"][number]): string {
  const cap = d.note ? BOTH_CAP - 1 : BOTH_CAP;
  const over = d.blocks.length > cap;
  const shown = over ? d.blocks.slice(0, cap - 1) : d.blocks;
  const rows = shown.map((b) => `<div class="b"><span class="tm">${esc(timeText(b))}</span> <span class="tg">${esc(b.tag)}</span><div class="tt">${esc(b.title)}</div></div>`).join("");
  return `${d.note ? `<p class="note">${esc(d.note)}</p>` : ""}${rows}${over ? `<p class="more">+${d.blocks.length - shown.length} meer</p>` : ""}${d.blocks.length ? "" : '<p class="free">Vrij</p>'}`;
}

/** Both kids on ONE A4 landscape page (HC-40, ADR 0018): a fixed-height sheet, kid rows x seven day columns, then the two task lists side by side. Kid 1 solid borders, kid 2 dashed, name in every row and panel. */
export function renderBothPage(weeks: [MyWeek, MyWeek] | MyWeek[]): string {
  const [a, b] = weeks as [MyWeek, MyWeek];
  const head = a.days.map((d, i) => `<div class="dh">${WD[i]} ${Number(d.date.slice(8))}${d.date === a.today ? " (vandaag)" : ""}</div>`).join("");
  const rows = [a, b].map((w, k) => `<div class="kn k${k}">${esc(w.kid.name)}</div>${w.days.map((d) => `<div class="cl k${k}">${bothCell(d)}</div>`).join("")}`).join("");
  const panel = (w: MyWeek, k: number) => `<div class="pn k${k}"><h2>${esc(w.kid.name)}${w.tasks.length ? ` <span class="pg">${w.progress.done} / ${w.progress.total} klaar</span>` : ""}${w.more ? ` <span class="pg"><b>${moreText(w.more)}</b></span>` : ""}</h2>`
    + (w.tasks.length
      ? `<ul class="tasks">${w.tasks.map((t) => `<li><span class="box${t.done ? " on" : ""}">${t.done ? "✓" : ""}</span> <span class="${t.done ? "dn" : ""}">${esc(t.title)}</span>${t.late && !t.done ? ' <span class="tg">te laat</span>' : ""}</li>`).join("")}</ul>`
      : `<p class="free">${NO_TASKS}</p>`) + "</div>";
  return `<section class="sheet"><header><h1>Mijn week &ndash; ${esc(a.kid.name)} en ${esc(b.kid.name)}</h1><p>Week ${a.week.isoWeek}, ${esc(a.week.label)}</p></header>`
    + `<div class="bgrid"><div class="dh"></div>${head}${rows}</div><div class="bt">${panel(a, 0)}${panel(b, 1)}</div></section>`;
}

const STYLE = `@page{size:A4 landscape;margin:10mm}
*{box-sizing:border-box}body{margin:0;font:9pt/1.25 Arial,Helvetica,sans-serif;color:#000;background:#fff}
.kid{height:189mm;display:flex;flex-direction:column;overflow:hidden}
header{display:flex;align-items:baseline;gap:8mm;border-bottom:1.5px solid #000;margin-bottom:2mm}h1{font-size:16pt;margin:0}header p{margin:0;font-size:12pt}
.grid{flex:1;display:grid;grid-template-columns:repeat(7,1fr);gap:1.5mm;min-height:0}
.day{border:1px solid #000;padding:1mm 1.5mm;overflow:hidden}h3{font-size:9.5pt;margin:0 0 1mm;border-bottom:1px solid #000}
.blk{margin:0 0 1.2mm;padding-left:1mm;border-left:2px solid #000;break-inside:avoid}.tm{font-weight:bold}.tg{font-size:7pt;border:1px solid #000;padding:0 1mm;text-transform:uppercase}
.note{font-weight:bold;margin:0 0 1mm}.free{margin:0;color:#000;font-style:italic}
.wt{margin-top:2mm;border-top:1.5px solid #000}h2{font-size:11pt;margin:1mm 0}.pg{font-weight:normal;font-size:9pt}
.tasks{list-style:none;margin:0;padding:0;columns:2;column-gap:8mm}.tasks li{break-inside:avoid;margin:0 0 1.5mm;font-size:10pt}
.box{display:inline-block;width:4.5mm;height:4.5mm;border:1.5px solid #000;vertical-align:middle;text-align:center;line-height:4mm;font-weight:bold}.dn{text-decoration:line-through}.more{margin:1mm 0 0;font-weight:bold}
.sheet{height:189mm;overflow:hidden;display:flex;flex-direction:column;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}.sheet header{flex:none;height:9mm;margin-bottom:1mm}.sheet h1{font-size:14pt}.sheet header p{font-size:11pt}
.bgrid{flex:1;min-height:0;display:grid;grid-template-columns:18mm repeat(7,minmax(0,1fr));grid-template-rows:5mm minmax(0,1fr) minmax(0,1fr);gap:1mm}
.dh{font-weight:bold;font-size:10pt;text-align:center;border-bottom:1px solid #000}.kn{font-weight:bold;font-size:12pt;padding:1mm;overflow-wrap:anywhere}
.cl{overflow:hidden;padding:.8mm 1mm;font-size:10pt;line-height:1.2}.k0{border:1.5px solid #000}.k1{border:1.5px dashed #000;background-image:repeating-linear-gradient(135deg,#fff 0 1.2mm,#ddd 1.2mm 1.5mm)}.cl .free{font-size:10pt}
.b{margin:0 0 .9mm;padding-left:.8mm;border-left:1.5px solid #000;background:#fff}.b .tm{font-weight:bold}.b .tg{font-size:8pt;padding:0 .6mm}.b .tt{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.cl .more{font-weight:bold;margin:0}
.bt{flex:none;height:58mm;margin-top:1.5mm;display:grid;grid-template-columns:1fr 1fr;gap:3mm}.pn{overflow:hidden;padding:1mm 2mm;background:#fff}.pn h2{font-size:10.5pt;margin:0 0 1mm}.pn .tasks li{font-size:11pt;margin:0 0 1mm}.pn .box{width:3.8mm;height:3.8mm;line-height:3.2mm}
.bar{display:none}
@media screen{body{background:#f5f6f8;color:#15161a;padding:12px 16px;font-size:12pt}.kid{height:auto;background:#fff;border:1px solid #e3e5ea;padding:8px;margin:0 0 12px}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}.bar a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #83888f;border-radius:6px;background:#fff;color:#15161a;font:inherit;text-decoration:none;cursor:pointer}
.grid{grid-template-columns:repeat(7,minmax(110px,1fr));overflow-x:auto}}
@media print{.bar{display:none}}
.hint{margin:0;font-size:10pt;color:#15161a}`;

/** The A4 page(s): two week models = ONE page for both kids; otherwise one page per week model. `title` names the page in the browser tab. */
export function renderPrint(weeks: MyWeek[], title = "Mijn week"): string {
  const pages = weeks.length === 2 ? renderBothPage(weeks) : weeks.map(renderKidPage).join("");
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head>`
    + `<body><div class="bar"><a href="/#mijn-week">&lsaquo; Mijn week</a><p class="hint">${PRINT_HINT}</p></div>${pages}<script>${PRINT_SCRIPT}</script></body></html>`;
}
