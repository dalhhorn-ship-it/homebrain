// Reads the stored text of a mail summary (HC-32 criteria 43-45). Pure. The text is untrusted mail content: callers render the
// parts as text only, never as HTML.
export interface ParsedSummary { lead: string[]; bullets: string[]; did: string | null }

/** What replaces a link that triage removed from the mail text. */
export const LINK_NOTE = "(link in de mail)";
const PLACEHOLDER = /\[link verwijderd\]/gi;
const BULLET = /^[-•*]\s+/;
const DID = /^Wat we ermee deden:\s*/i;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const dutch = (line: string) => line
  .replace(/(\d+)\s+Dates?\b/gi, (_, n: string) => `${n} ${plural(Number(n), "datum", "data")}`)
  .replace(/(\d+)\s+Cards?\b/gi, (_, n: string) => `${n} ${plural(Number(n), "taak", "taken")}`)
  .replace(/\bNiets nieuws:\s*/i, "Niets nieuws: ");

export function parseSummary(text: string): ParsedSummary {
  const out: ParsedSummary = { lead: [], bullets: [], did: null };
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.replace(PLACEHOLDER, LINK_NOTE).replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (DID.test(line)) { out.did = dutch(line); continue; }
    if (BULLET.test(line)) { out.bullets.push(line.replace(BULLET, "").trim()); continue; }
    out.lead.push(line);
  }
  return out;
}

/** One short line for a proposal: the first bullet (or first line) of the summary. */
export function summaryLine(text: string | null | undefined, max = 140): string | null {
  if (!text) return null;
  const p = parseSummary(text);
  const first = p.bullets[0] ?? p.lead[0] ?? null;
  if (!first) return null;
  return first.length > max ? `${first.slice(0, max - 1)}…` : first;
}
