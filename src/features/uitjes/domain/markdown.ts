// Safe Markdown subset for the Uitjes brief (HC-31). Pure: text in, a node tree out. The UI maps nodes to elements, so nothing is ever
// injected as HTML; anything outside the subset stays plain text. Backslash escapes (as Drive returns them) are unescaped.
export type Inline = { t: "text"; v: string } | { t: "strong"; c: Inline[] } | { t: "em"; c: Inline[] } | { t: "a"; href: string; c: Inline[] };
export type Block =
  | { t: "h"; level: 1 | 2 | 3; c: Inline[] }
  | { t: "p"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] };

const PUNCT = /[!-/:-@[-`{-~]/;
const isAlnum = (ch: string | undefined) => !!ch && /[A-Za-z0-9]/.test(ch);
const unescape = (s: string) => s.replace(/\\([!-/:-@[-`{-~])/g, "$1");

const MAX_PARA = 20000; // chars of one paragraph that are parsed; the rest renders as plain text
const MAX_URL = 2048; // link target lookahead
type Memo = Map<string, { from: number; res: number }>;

/** First index >= from where `marker` occurs unescaped, or -1. Memoised per call so repeated misses/hits stay linear (from only grows). */
function findClose(s: string, marker: string, from: number, memo: Memo): number {
  const m = memo.get(marker);
  if (m && from >= m.from && (m.res === -1 || from <= m.res)) return m.res;
  let res = -1;
  for (let i = from; i < s.length; i++) {
    if (s[i] === "\\") { i++; continue; }
    if (s.startsWith(marker, i)) { res = i; break; }
  }
  memo.set(marker, { from, res });
  return res;
}

export function safeHref(u: string): string | null {
  const url = unescape(u.trim());
  if (!/^https?:\/\/[^\s<>"']+$/i.test(url)) return null;
  try { new URL(url); } catch { return null; }
  return url;
}

export function parseInline(s: string, depth = 0): Inline[] {
  if (s.length > MAX_PARA) return [...parseInline(s.slice(0, MAX_PARA), depth), { t: "text", v: s.slice(MAX_PARA) }];
  const memo: Memo = new Map();
  const out: Inline[] = [];
  let buf = "";
  const flush = () => { if (buf) { out.push({ t: "text", v: buf }); buf = ""; } };
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (ch === "\\" && i + 1 < s.length && PUNCT.test(s[i + 1]!)) { buf += s[i + 1]; i += 2; continue; }
    if (depth < 6) {
      if (ch === "*" && s[i + 1] === "*") {
        const end = findClose(s, "**", i + 2, memo);
        if (end > i + 2) { flush(); out.push({ t: "strong", c: parseInline(s.slice(i + 2, end), depth + 1) }); i = end + 2; continue; }
      } else if ((ch === "*" || ch === "_") && s[i + 1] !== " " && !(ch === "_" && isAlnum(s[i - 1]))) {
        const end = findClose(s, ch, i + 1, memo);
        if (end > i + 1 && s[end - 1] !== " " && !(ch === "_" && isAlnum(s[end + 1]))) { flush(); out.push({ t: "em", c: parseInline(s.slice(i + 1, end), depth + 1) }); i = end + 1; continue; }
      } else if (ch === "[" && s[i - 1] !== "!") {
        const mid = findClose(s, "](", i + 1, memo);
        if (mid > i && /^\s*https?:\/\//i.test(s.slice(mid + 2, mid + 40))) { // safeHref only accepts http(s), so skip the target scan otherwise
          let j = mid + 2, open = 1;
          for (; j < s.length && open > 0 && j - mid < MAX_URL; j++) { const c = s.charCodeAt(j); if (c === 40) open++; else if (c === 41) open--; else if (c === 32 || c === 10) break; }
          if (open === 0) {
            const href = safeHref(s.slice(mid + 2, j - 1));
            if (href) { flush(); out.push({ t: "a", href, c: parseInline(s.slice(i + 1, mid), depth + 1) }); i = j; continue; }
          }
        }
      }
    }
    buf += ch; i++;
  }
  flush();
  return out;
}

const UL = /^\s*[-*+]\s+(.*)$/, OL = /^\s*\d{1,3}[.)]\s+(.*)$/, H = /^(#{1,3})\s+(.*?)\s*#*\s*$/;

export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { t: "ul" | "ol"; items: string[] } | null = null;
  const flushP = () => { if (para.length) blocks.push({ t: "p", c: parseInline(para.join(" ")) }); para = []; };
  const flushL = () => { if (list) blocks.push({ t: list.t, items: list.items.map((x) => parseInline(x)) }); list = null; };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) { flushP(); flushL(); continue; }
    const h = H.exec(line), ul = UL.exec(line), ol = OL.exec(line);
    if (h) { flushP(); flushL(); blocks.push({ t: "h", level: h[1]!.length as 1 | 2 | 3, c: parseInline(h[2]!) }); continue; }
    const item = ul ? { t: "ul" as const, v: ul[1]! } : ol ? { t: "ol" as const, v: ol[1]! } : null;
    if (item) {
      flushP();
      if (list && list.t !== item.t) flushL();
      (list ??= { t: item.t, items: [] }).items.push(item.v);
    } else if (list && /^\s/.test(line)) list.items[list.items.length - 1] += " " + line.trim();
    else { flushL(); para.push(line.trim()); }
  }
  flushP(); flushL();
  return blocks;
}

/** "Bijgewerkt" value: the brief's own "Updated ..." line, else the fetch time (Amsterdam). */
export function updatedLabel(text: string, fetchedAtIso: string): string {
  for (const line of text.split("\n").slice(0, 40)) {
    const m = /^\s*[*_]*\s*(Updated\b[^*_\n]*)/i.exec(line);
    if (m) return unescape(m[1]!.trim());
  }
  const d = new Date(fetchedAtIso);
  if (Number.isNaN(d.getTime())) return "onbekend";
  return new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
}
