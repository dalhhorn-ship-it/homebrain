// Run reports read model (pure). Counts, titles and links only: never email bodies (ADR 0003).
import type { RunReportRow } from "../../../core/model";

export const WATCH_HOURS = 36;
export const LIST_LIMIT = 50;
const HOUR = 3_600_000;

export const AUTOMATION_LABELS: Record<string, string> = { triage: "Triage", invites: "Uitnodigingen", digest: "Weekoverzicht", backfill: "Backfill", "holiday-import": "Feestdagen", delivery: "Delivery", weekmail: "Weekmail" };
export const STATUS_LABELS: Record<string, string> = { ok: "gelukt", partial: "gedeeltelijk mislukt", error: "mislukt", running: "bezig" };
export const labelOf = (automation: string): string => AUTOMATION_LABELS[automation] ?? automation;

export const ERROR_REASONS: Record<string, string> = {
  bad_json: "Het antwoord van de assistent was geen geldige JSON.",
  parse_failed: "De mail kon niet worden gelezen.",
  fetch_failed: "De mail kon niet worden opgehaald.",
  timeout: "De verwerking duurde te lang.",
  too_long: "De mail was te lang om te verwerken.",
  rate_limited: "Er waren te veel verzoeken tegelijk.",
  drive_skipped: "Het Drive-bestand kon niet worden gelezen.",
  token_cap: "De tokenlimiet van de run was bereikt.",
};
export const reasonOf = (code: string): string => ERROR_REASONS[code] ?? "Onbekende fout";

export interface MadeItem { type: "date" | "card" | "summary" | "review"; title: string; source: string | null }
export interface SenderCount { sender: string; count: number }
export interface RunExtras { items: MadeItem[]; senders: SenderCount[] }

export interface RunView {
  id: string; automation: string; label: string; startedAt: string; finishedAt: string | null;
  durationSeconds: number | null; status: string; statusLabel: string;
  read: number; skipped: number; made: { dates: number; cards: number; review: number; created: number; possibleDuplicates: number };
  skippedBySetting: number; dropped: number; dropSplit: { past: number; boilerplate: number }; sentOn: number; heldBack: number; heldBackActive: boolean;
  items: MadeItem[]; senders: SenderCount[]; expandedByDefault: boolean; errorReasons: string[]; counts: Record<string, number>;
  tokensIn: number; tokensOut: number; errors: string[];
}

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Triage errors are stored as `<messageId>:<code>`; show the code only. Free text never leaves the server. */
export function cleanError(e: string): string {
  const m = /^[^\s:]+:([a-z0-9_]{1,40})$/.exec(e);
  return m ? m[1]! : "unknown";
}

export function toRunView(r: RunReportRow, extras: RunExtras = { items: [], senders: [] }): RunView {
  const c = r.counts;
  const dur = r.finished_at ? Math.max(0, Math.round((Date.parse(r.finished_at) - Date.parse(r.started_at)) / 1000)) : null;
  return {
    id: r.id, automation: r.automation, label: labelOf(r.automation), startedAt: r.started_at, finishedAt: r.finished_at,
    durationSeconds: dur, status: r.status, statusLabel: STATUS_LABELS[r.status] ?? r.status,
    read: n(c.mails) + n(c.read), skipped: n(c.skipped),
    made: { dates: n(c.dates), cards: n(c.cards), review: n(c.review), created: n(c.created), possibleDuplicates: n(c.possibleDuplicates) },
    skippedBySetting: n(c.skippedBySetting), dropped: n(c.dropped), dropSplit: { boilerplate: n(c.droppedBoilerplate), past: n(c.droppedPast) || Math.max(0, n(c.dropped) - n(c.droppedBoilerplate)) },
    sentOn: n(c.sent), heldBack: n(c.heldBack), heldBackActive: "heldBack" in c,
    items: extras.items, senders: extras.senders, expandedByDefault: r.status === "error" || r.status === "partial",
    errorReasons: r.errors.slice(0, 20).map((e) => reasonOf(cleanError(e))),
    counts: Object.fromEntries(Object.entries(c).filter(([, v]) => typeof v === "number")),
    tokensIn: r.tokens_in, tokensOut: r.tokens_out, errors: r.errors.slice(0, 20).map(cleanError),
  };
}

/** Newest first, capped. */
export function buildRunList(rows: RunReportRow[], extras: Record<string, RunExtras> = {}): RunView[] {
  // Rows arrive oldest first; reversing before a stable sort puts the newer of two equal timestamps first (ids are random).
  return [...rows].reverse().sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, LIST_LIMIT).map((r) => toRunView(r, extras[r.id]));
}

export interface Watch { warning: "missed" | "failed" | null; message: string | null; lastFinishedAt: string | null; hoursSince: number | null }

/**
 * Overzicht warning. "missed": triage has run before but none finished in the last 36 h.
 * "failed": the latest finished triage run ended in error. Never having run raises nothing.
 */
export function watchStatus(rows: RunReportRow[], now: Date): Watch {
  const done = rows.filter((r) => r.automation === "triage" && r.finished_at).sort((a, b) => b.finished_at!.localeCompare(a.finished_at!));
  const last = done[0];
  if (!last) return { warning: null, message: null, lastFinishedAt: null, hoursSince: null };
  const hours = (now.getTime() - Date.parse(last.finished_at!)) / HOUR;
  const base = { lastFinishedAt: last.finished_at, hoursSince: Math.floor(hours) };
  if (hours > WATCH_HOURS) return { ...base, warning: "missed", message: "Triage heeft al meer dan 36 uur niet gedraaid." };
  if (last.status === "error") return { ...base, warning: "failed", message: "De laatste triage-run is mislukt. Zie Meer, Automatisering." };
  return { ...base, warning: null, message: null };
}

const count = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

/** One line per automation for the runs started within the last `days` days. */
export function weeklyLines(rows: RunReportRow[], now: Date, days = 7): string[] {
  const from = now.getTime() - days * 24 * HOUR;
  const by = new Map<string, RunView[]>();
  for (const r of rows) {
    const t = Date.parse(r.started_at);
    if (t < from || t > now.getTime()) continue;
    by.set(r.automation, [...(by.get(r.automation) ?? []), toRunView(r)]);
  }
  return [...by.keys()].sort().map((a) => {
    const v = by.get(a)!;
    const sum = (f: (r: RunView) => number) => v.reduce((t, r) => t + f(r), 0);
    const parts = [count(v.length, "run", "runs")];
    if (a === "holiday-import") {
      parts.push(`${sum((r) => r.read)} gelezen`, `${sum((r) => r.made.created)} nieuw`);
    } else if (a === "delivery") {
      const k = (key: string) => sum((r) => r.counts[key] ?? 0);
      parts.push(`${k("delivered")} bezorgd`, `${k("refused")} geweigerd`);
    } else {
      parts.push(count(sum((r) => r.read), "mail", "mails"), `${sum((r) => r.made.dates)} data`, count(sum((r) => r.made.cards), "taak", "taken"), `${sum((r) => r.made.review)} te controleren`);
    }
    const bad = v.filter((r) => r.status === "error" || r.errors.length).length;
    if (bad) parts.push(`${bad} met fouten`);
    return `${labelOf(a)}: ${parts.join(", ")}`;
  });
}
