// Local, deterministic Dutch parser for the quick-plan smart bar (HC-29). Pure: the caller supplies today's date and the clock.
// It only suggests values; unrecognised text stays in the title. No network, no LLM.

export interface QuickContext {
  today: string; // civil day YYYY-MM-DD
  now: string; // wall clock HH:MM (decides whether "today" is still ahead)
  kids: { id: string; name: string }[];
  types: string[]; // ids of known plan types
}
export interface QuickResult { title: string; date?: string; time?: string; kidId?: string; type?: string }

const WEEKDAYS = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const MONTHS: [string, number][] = [
  ["januari", 1], ["februari", 2], ["maart", 3], ["april", 4], ["mei", 5], ["juni", 6], ["juli", 7], ["augustus", 8], ["september", 9],
  ["oktober", 10], ["november", 11], ["december", 12], ["jan", 1], ["feb", 2], ["mrt", 3], ["apr", 4], ["jun", 6], ["jul", 7],
  ["aug", 8], ["sept", 9], ["sep", 9], ["okt", 10], ["nov", 11], ["dec", 12],
];
const KEYWORDS: [string, string][] = [["toets", "toets"], ["verjaardag", "verjaardag"], ["studiedag", "studiedag"]];

const pad = (n: number) => String(n).padStart(2, "0");
const parseDay = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y!, m! - 1, d!); };
const fmtDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (s: string, n: number) => fmtDay(parseDay(s) + n * 86400000);
const weekday = (s: string) => new Date(parseDay(s)).getUTCDay();
const validDay = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Next occurrence (today included) of day/month. */
function nextOccurrence(today: string, m: number, d: number): string | undefined {
  const y = Number(today.slice(0, 4));
  for (const yy of [y, y + 1, y + 2, y + 3, y + 4]) if (validDay(yy, m, d) && `${yy}-${pad(m)}-${pad(d)}` >= today) return `${yy}-${pad(m)}-${pad(d)}`;
  return undefined;
}

export function parseQuick(input: string, ctx: QuickContext): QuickResult {
  let rest = ` ${input} `;
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(rest);
    if (m) rest = rest.slice(0, m.index) + " " + rest.slice(m.index + m[0].length);
    return m;
  };
  const out: QuickResult = { title: "" };

  // Time: half N, 14:00 / 14.00, 14u / 14u30.
  const half = take(/(?<![\w:.])half\s+(\d{1,2})(?![\w:.])/i);
  if (half) {
    const h = Number(half[1]);
    if (h >= 1 && h <= 6) out.time = `${pad(h + 11)}:30`;
    else rest = restore(rest, half[0]); // 7-11 is ambiguous (am/pm): leave as typed
  }
  if (!out.time) {
    const t = take(/(?<![\w:.])(\d{1,2})[:.](\d{2})(?![\w:.])/);
    if (t) {
      const h = Number(t[1]), mi = Number(t[2]);
      if (h < 24 && mi < 60) out.time = `${pad(h)}:${pad(mi)}`;
      else rest = restore(rest, t[0]);
    }
  }
  if (!out.time) {
    // "14u", "3 uur", "3u30", "om 3": a bare hour 1-6 is afternoon (like "half 3"), 7-11 is ambiguous and stays unparsed.
    const monthWords = MONTHS.map(([n]) => n).join("|");
    const t = take(/(?<![\w:.])(\d{1,2})\s?u(?:ur)?(\d{2})?(?![\w])/i) ?? take(new RegExp(`(?<![\\w:.])om\\s+(\\d{1,2})(?![\\w:.\\-/])(?!\\s*(?:${monthWords})\\b)`, "i"));
    if (t) {
      const raw = Number(t[1]), mi = Number(t[2] ?? 0);
      const h = raw >= 1 && raw <= 6 ? raw + 12 : raw;
      if ((raw >= 7 && raw <= 11) || h >= 24 || mi >= 60) rest = restore(rest, t[0]);
      else out.time = `${pad(h)}:${pad(mi)}`;
    }
  }

  // Date: explicit day+month, then relative words, then weekdays.
  const monthRe = new RegExp(`(?<![\\w])(\\d{1,2})\\s*(${MONTHS.map(([n]) => n).join("|")})\\b\\.?`, "i");
  const dm = take(monthRe);
  if (dm) {
    const mo = MONTHS.find(([n]) => n === dm[2]!.toLowerCase())![1];
    out.date = nextOccurrence(ctx.today, mo, Number(dm[1]));
    if (!out.date) rest = restore(rest, dm[0]);
  }
  if (!out.date) {
    const nm = take(/(?<![\w:.\-/])(\d{1,2})[-/](\d{1,2})(?![\w:.\-/])/);
    if (nm) {
      out.date = nextOccurrence(ctx.today, Number(nm[2]), Number(nm[1]));
      if (!out.date) rest = restore(rest, nm[0]);
    }
  }
  const dayRe = WEEKDAYS.join("|");
  if (!out.date) {
    const vw = take(new RegExp(`(?<![\\w])volgende\\s+week(?:\\s+(${dayRe}))?(?![\\w])`, "i"));
    if (vw) {
      const monday = addDays(ctx.today, 8 - (weekday(ctx.today) || 7));
      const wd = vw[1] ? WEEKDAYS.indexOf(vw[1].toLowerCase()) : 1;
      out.date = addDays(monday, (wd + 6) % 7);
    }
  }
  if (!out.date) {
    const rel = take(/(?<![\w])(overmorgen|morgen|vandaag)(?![\w])/i);
    if (rel) out.date = addDays(ctx.today, { overmorgen: 2, morgen: 1, vandaag: 0 }[rel[1]!.toLowerCase() as "morgen"]);
  }
  if (!out.date) {
    const w = take(new RegExp(`(?<![\\w])(${dayRe})(?![\\w])`, "i"));
    if (w) {
      const target = WEEKDAYS.indexOf(w[1]!.toLowerCase());
      let delta = (target - weekday(ctx.today) + 7) % 7;
      if (delta === 0 && out.time && out.time <= ctx.now) delta = 7;
      out.date = addDays(ctx.today, delta);
    }
  }

  // People and kind words.
  for (const k of ctx.kids) {
    const m = take(new RegExp(`(?<![\\w])${escape(k.name)}(?![\\w])`, "i"));
    if (m) { out.kidId = k.id; break; }
  }
  for (const [word, type] of KEYWORDS) {
    if (!ctx.types.includes(type)) continue;
    if (take(new RegExp(`(?<![\\w])${word}(?![\\w])`, "i"))) { out.type = type; break; }
  }

  out.title = rest.replace(/\s+/g, " ").trim();
  return out;
}

/** Put an unusable match back (appended: its position is lost, which is fine for a title). */
function restore(rest: string, text: string): string { return `${rest} ${text} `; }
