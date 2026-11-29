// Run reports read model (pure). Counts, titles and links only: never email bodies (ADR 0003).
import type { RunReportRow } from "../../../core/model";

export const WATCH_HOURS = 36;
export const LIST_LIMIT = 50;
const HOUR = 3_600_000;

export const AUTOMATION_LABELS: Record<string, string> = { triage: "Triage", backfill: "Backfill", "holiday-import": "Feestdagen" };
export const STATUS_LABELS: Record<string, string> = { ok: "gelukt", partial: "deels gelukt", error: "mislukt", running: "bezig" };
export const labelOf = (automation: string): string => AUTOMATION_LABELS[automation] ?? automation;

export interface RunView {
  id: string; automation: string; label: string; startedAt: string; finishedAt: string | null;
  durationSeconds: number | null; status: string; statusLabel: string;
  read: number; skipped: number; made: { dates: number; cards: number; review: number; created: number };
  dropped: number; sentOn: number; heldBack: number; counts: Record<string, number>;
  tokensIn: number; tokensOut: number; errors: string[];
}

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Triage errors are stored as `<messageId>:<code>`; show the code only. Everything is length capped. */
export function cleanError(e: string): string {
  const m = /^[^\s:]+:([A-Za-z_]+)$/.exec(e);
  return (m ? m[1]! : e).slice(0, 120);
}

export function toRunView(r: RunReportRow): RunView {
  const c = r.counts;
  const dur = r.finished_at ? Math.max(0, Math.round((Date.parse(r.finished_at) - Date.parse(r.started_at)) / 1000)) : null;
  return {
    id: r.id, automation: r.automation, label: labelOf(r.automation), startedAt: r.started_at, finishedAt: r.finished_at,
    durationSeconds: dur, status: r.status, statusLabel: STATUS_LABELS[r.status] ?? r.status,
    read: n(c.mails) + n(c.read), skipped: n(c.skipped),
    made: { dates: n(c.dates), cards: n(c.cards), review: n(c.review), created: n(c.created) },
    dropped: n(c.dropped), sentOn: n(c.sent), heldBack: n(c.heldBack),
    counts: Object.fromEntries(Object.entries(c).filter(([, v]) => typeof v === "number")),
    tokensIn: r.tokens_in, tokensOut: r.tokens_out, errors: r.errors.slice(0, 20).map(cleanError),
  };
}

/** Newest first, capped. */
export function buildRunList(rows: RunReportRow[]): RunView[] {
  return [...rows].sort((a, b) => b.started_at.localeCompare(a.started_at) || b.id.localeCompare(a.id)).slice(0, LIST_LIMIT).map(toRunView);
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
  if (hours > WATCH_HOURS) return { ...base, warning: "missed", message: `Triage is al ${Math.floor(hours)} uur niet gedraaid. Controleer de geplande taak.` };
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
    } else {
      parts.push(count(sum((r) => r.read), "mail", "mails"), `${sum((r) => r.made.dates)} data`, count(sum((r) => r.made.cards), "taak", "taken"), `${sum((r) => r.made.review)} te controleren`);
    }
    const bad = v.filter((r) => r.status === "error" || r.errors.length).length;
    if (bad) parts.push(`${bad} met fouten`);
    return `${labelOf(a)}: ${parts.join(", ")}`;
  });
}
