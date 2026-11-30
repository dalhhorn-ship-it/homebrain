// Rough box layout for the HC-32 acceptance tests (slices 6 and 8): heights and vertical positions of rendered rows, from the shipped CSS
// via helpers.computed. NOT a browser: block flow, flex rows with wrap and grow, text lines estimated as characters x 0.55 x font-size.
// It exists so that criteria such as "agenda row <= 72 px" and "the first viewport shows ..." can be approximated in this renderer; the
// estimate is the same for the old and the new markup, so a real change in rows shows up as a change in the number.
import { computed, pathTo, px, textOf, type Mount, type N } from "./helpers";

export interface Box { top: number; h: number; w: number }
const INLINE = new Set(["inline", "inline-block", "inline-flex"]);
const len = (st: Record<string, string>, k: string, ctx: { w: number; fs: number }) => px(st[k], ctx);

export function layoutTree(m: Mount, root: N, vw: number, availW: number, top = 0): Map<N, Box> {
  const rec = new Map<N, Box>();
  const base = pathTo(m, root);
  const textW = (n: N | string, fs: number): number => (typeof n === "string" ? n.replace(/\s+/g, " ").length * fs * 0.55 : textOf(n).replace(/\s+/g, " ").trim().length * fs * 0.55);

  function lay(path: N[], avail: number, y: number, widthHint?: number): number {
    const n = path[path.length - 1]!;
    const st = computed(path, vw);
    if (st.display === "none" || n.props.hidden === true) { rec.set(n, { top: y, h: 0, w: 0 }); return 0; }
    const fs = px(st["font-size"], { w: vw, fs: 16 }) ?? 16; const ctx = { w: vw, fs };
    const lhRaw = st["line-height"]; const lh = !lhRaw || lhRaw === "normal" ? fs * 1.2 : /^[\d.]+$/.test(lhRaw) ? Number(lhRaw) * fs : px(lhRaw, ctx) ?? fs * 1.2;
    const p = (k: string) => len(st, k, ctx) ?? 0;
    const pt = p("padding-top"), pb = p("padding-bottom"), pl = p("padding-left"), pr = p("padding-right");
    const declaredW = st.width === "100%" ? avail : len(st, "width", ctx);
    const boxW = widthHint ?? declaredW ?? avail;
    const inner = Math.max(1, boxW - pl - pr);
    const disp = st.display ?? "block";
    const kids = n.kids.filter((k) => typeof k !== "string" || k.trim() !== "");
    let content = 0;
    const gap = len(st, "gap", ctx) ?? len(st, "column-gap", ctx) ?? 0;
    const rowGap = len(st, "row-gap", ctx) ?? gap;
    const gridCols = /^(?:inline-)?grid$/.test(disp) ? Number(/repeat\(\s*(\d+)/.exec(st["grid-template-columns"] ?? "")?.[1] ?? 1) : 0;
    const flexRow = (disp === "flex" || disp === "inline-flex") && !/column/.test(st["flex-direction"] ?? "row");
    if (gridCols > 0) {
      const cellW = (inner - gap * (gridCols - 1)) / gridCols;
      const rows = Math.ceil(kids.length / gridCols);
      let yy = 0;
      for (let r = 0; r < rows; r++) {
        let rowH = 0;
        for (const k of kids.slice(r * gridCols, (r + 1) * gridCols)) { if (typeof k !== "string") rowH = Math.max(rowH, lay([...path, k], cellW, y + pt + yy, cellW)); }
        yy += rowH + (r < rows - 1 ? rowGap : 0);
      }
      content = yy;
    } else if (flexRow) {
      type It = { node: N | string; path: N[]; basis: number; grow: number; min: number };
      const items: It[] = kids.map((k) => {
        if (typeof k === "string") return { node: k, path, basis: textW(k, fs), grow: 0, min: 0 };
        const kp = [...path, k]; const ks = computed(kp, vw); const kfs = px(ks["font-size"], { w: vw, fs: 16 }) ?? 16; const kc = { w: vw, fs: kfs };
        const kpad = (len(ks, "padding-left", kc) ?? 0) + (len(ks, "padding-right", kc) ?? 0);
        const grow = Number(ks["flex-grow"] ?? 0) || 0;
        const fb = ks["flex-basis"];
        const min = len(ks, "min-width", kc) ?? 0;
        let basis = fb === "100%" || ks.width === "100%" ? inner : fb !== undefined && fb !== "auto" ? (len(ks, "flex-basis", kc) ?? 0) : len(ks, "width", kc) ?? (grow ? 0 : Math.max(textW(k, kfs) + kpad, min));
        basis = Math.max(basis, min);
        return { node: k, path: kp, basis, grow, min };
      });
      const wrap = /^wrap/.test(st["flex-wrap"] ?? "");
      const lines: It[][] = [[]]; let used = 0;
      for (const it of items) {
        const cur = lines[lines.length - 1]!;
        if (wrap && cur.length && used + gap + it.basis > inner) { lines.push([it]); used = it.basis; } else { cur.push(it); used += (cur.length > 1 ? gap : 0) + it.basis; }
      }
      let yy = 0;
      lines.forEach((line, li) => {
        const sum = line.reduce((a, b) => a + b.basis, 0) + gap * Math.max(0, line.length - 1);
        const free = inner - sum; const growSum = line.reduce((a, b) => a + b.grow, 0);
        let lineH = 0;
        for (const it of line) {
          const wI = Math.max(it.min, it.basis + (free > 0 && growSum ? (free * it.grow) / growSum : 0));
          const hI = typeof it.node === "string" ? Math.ceil(textW(it.node, fs) / Math.max(1, wI)) * lh : lay(it.path, wI, y + pt + yy, wI);
          lineH = Math.max(lineH, hI);
        }
        yy += lineH + (li < lines.length - 1 ? rowGap : 0);
      });
      content = yy;
    } else {
      // block flow: runs of inline content form text lines, block children stack
      let run = 0; let yy = 0; const gapY = /column/.test(st["flex-direction"] ?? "") ? rowGap : 0;
      const flush = () => { if (run > 0) { yy += Math.max(1, Math.ceil(run / inner)) * lh; run = 0; } };
      let first = true;
      for (const k of kids) {
        if (typeof k === "string") { run += textW(k, fs); continue; }
        const kp = [...path, k]; const ks = computed(kp, vw);
        if (ks.display === "none") { rec.set(k, { top: y, h: 0, w: 0 }); continue; }
        if (INLINE.has(ks.display ?? "block") && ks.width !== "100%") {
          const kfs = px(ks["font-size"], { w: vw, fs: 16 }) ?? 16;
          const w = len(ks, "width", { w: vw, fs: kfs }) ?? textW(k, kfs) + (len(ks, "padding-left", { w: vw, fs: kfs }) ?? 0) + (len(ks, "padding-right", { w: vw, fs: kfs }) ?? 0);
          rec.set(k, { top: y + pt + yy, h: lineHOf(ks, kfs), w });
          run += w; continue;
        }
        flush();
        if (!first && gapY) yy += gapY;
        yy += lay(kp, inner, y + pt + yy); first = false;
      }
      flush();
      content = yy;
    }
    let h = content + pt + pb;
    const mh = len(st, "min-height", ctx); const xh = len(st, "max-height", ctx); const hh = len(st, "height", ctx);
    if (hh !== null && hh !== undefined) h = hh;
    if (mh) h = Math.max(h, mh);
    if (xh && (st["overflow-y"] === "hidden" || st["overflow"] === "hidden" || st["overflow-x"] === "hidden" || true)) h = Math.min(h, xh);
    rec.set(n, { top: y, h, w: boxW });
    return h;
  }
  const lineHOf = (st: Record<string, string>, fs: number) => { const l = st["line-height"]; return !l || l === "normal" ? fs * 1.2 : /^[\d.]+$/.test(l) ? Number(l) * fs : px(l, { w: vw, fs }) ?? fs * 1.2; };
  lay(base, availW, top);
  return rec;
}

/** Height of one element laid out alone at the given viewport width (content width = viewport minus 2 x 16 px page margin). */
export function heightOf(m: Mount, n: N, vw: number, avail = vw - 32): number {
  const path = pathTo(m, n);
  const parentPath = path.slice(0, -1);
  void parentPath;
  return layoutTree(m, n, vw, avail).get(n)?.h ?? 0;
}

/** Natural (max-content) width of an element in a row: text as characters x 0.55 x font size, flex rows summed, declared widths win. */
export function maxContent(m: Mount, n: N, vw: number): number {
  const walk = (path: N[]): number => {
    const el = path[path.length - 1]!; const st = computed(path, vw);
    if (st.display === "none") return 0;
    const fs = px(st["font-size"], { w: vw, fs: 16 }) ?? 16; const ctx = { w: vw, fs };
    const pad = (px(st["padding-left"], ctx) ?? 0) + (px(st["padding-right"], ctx) ?? 0);
    const declared = px(st.width, ctx);
    const min = px(st["min-width"], ctx) ?? 0;
    const kids = el.kids.filter((k) => typeof k !== "string" || k.trim() !== "");
    let w = 0;
    if (!kids.length) w = 0;
    else if ((st.display === "flex" || st.display === "inline-flex") && !/column/.test(st["flex-direction"] ?? "row")) {
      const gap = px(st.gap ?? st["column-gap"], ctx) ?? 0;
      w = kids.reduce((a, k) => a + (typeof k === "string" ? k.length * fs * 0.55 : walk([...path, k])), 0) + gap * Math.max(0, kids.length - 1);
    } else {
      let run = 0; let widest = 0;
      for (const k of kids) {
        if (typeof k === "string") { run += k.replace(/\s+/g, " ").length * fs * 0.55; continue; }
        const ks = computed([...path, k], vw);
        if (["inline", "inline-block", "inline-flex"].includes(ks.display ?? "block")) run += walk([...path, k]);
        else { widest = Math.max(widest, run, walk([...path, k])); run = 0; }
      }
      w = Math.max(widest, run);
    }
    return Math.max(declared ?? w + pad, min);
  };
  return walk(pathTo(m, n));
}
