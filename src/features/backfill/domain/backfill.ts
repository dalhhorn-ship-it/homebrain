// Batch backfill flow (HC-7): feeds each parsed message through the existing triage contract exactly once.
// Reuses triage's startRun/submitMail/recordError/finishRun, so the allowlist, past-date drop, de-dup and
// review routing are the triage rules, not a copy. Idempotent per Message-ID (processed_mail), chunked by the
// per-run cap. The classifier is the model in production (see automation/backfill/RUNBOOK.md) and a recorded
// proposal in tests. No migration is needed: triage's processed_mail table (0006) carries the idempotency marker.
import { finishRun, MAX_MAILS_PER_RUN, recordError, startRun, submitMail, type TriageDeps } from "../../triage/domain/triage";
import type { ParsedMail } from "./eml";

export type Classifier = (mail: ParsedMail) => Promise<unknown | null> | unknown | null;

export interface BatchReport {
  total: number;
  /** Submitted and processed by triage (summary and any Dates/Cards). */
  processed: number;
  /** Not on the sender allowlist. */
  skipped: number;
  alreadyProcessed: number;
  /** Rejected input or classifier failure; retried on the next backfill run (never marked processed). */
  errors: number;
  /** Not submitted because the run limit was hit (should stay 0: chunking keeps within the cap). */
  leftOver: number;
  dates: number;
  cards: number;
  review: number;
  dropped: number;
  duplicates: number;
  runIds: string[];
}

export const emptyReport = (): BatchReport => ({
  total: 0, processed: 0, skipped: 0, alreadyProcessed: 0, errors: 0, leftOver: 0,
  dates: 0, cards: 0, review: 0, dropped: 0, duplicates: 0, runIds: [],
});

export function chunk<T>(items: T[], size = MAX_MAILS_PER_RUN): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Oldest first, so de-dup and "moved/cancelled" changes see earlier mails before later ones. */
const bySent = (a: ParsedMail, b: ParsedMail) => a.sentAt.localeCompare(b.sentAt);

export async function runBackfill(deps: TriageDeps, messages: ParsedMail[], classify: Classifier): Promise<BatchReport> {
  const report = emptyReport();
  const firstSeen = new Set<string>(); // keep the FIRST duplicate, consistent with the parser
  const unique = messages.filter((m) => !firstSeen.has(m.messageId) && firstSeen.add(m.messageId)).sort(bySent);
  report.total = unique.length;

  const pending: ParsedMail[] = [];
  for (const m of unique) {
    if (await deps.processed.isProcessed(m.messageId)) report.alreadyProcessed++;
    else pending.push(m);
  }

  for (const group of chunk(pending)) {
    const { runId } = await startRun(deps.store, "backfill");
    report.runIds.push(runId);
    let left = 0;
    for (const m of group) {
      let proposal: unknown;
      try { proposal = await classify(m); } catch { proposal = null; }
      if (proposal == null || !m.sentAt) {
        await recordError(deps.store, runId, m.messageId, "parse_failed");
        report.errors++;
        continue;
      }
      const r = await submitMail(deps, runId, { messageId: m.messageId, from: m.from, subject: m.subject, sentAt: m.sentAt, proposal });
      if (r.kind === "invalid") { await recordError(deps.store, runId, m.messageId, "invalid"); report.errors++; }
      else if (r.kind === "limit" || r.kind === "no_run") { left++; report.leftOver++; }
      else if (r.body.outcome === "skipped") report.skipped++;
      else if (r.body.outcome === "already_processed") report.alreadyProcessed++;
      else {
        report.processed++;
        if (m.dateFromForward) {
          // Date header missing: sentAt is the forward's date, so any relative date is unreliable. A human checks the summary.
          const link = await deps.db.prepare("SELECT item_id FROM source_links WHERE item_type = 'summary' AND kind = 'mail' AND ref = ?").bind(m.messageId).first<{ item_id: string }>();
          if (link) { await deps.store.createReviewItem({ targetType: "summary", targetId: link.item_id, reason: "date_from_forward" }); report.review++; }
        }
        report.dates += r.body.created.dates;
        report.cards += r.body.created.cards;
        report.review += r.body.review;
        report.dropped += r.body.dropped;
        report.duplicates += r.body.duplicates;
      }
    }
    await finishRun(deps.store, deps.clock, runId, { tokensIn: 0, tokensOut: 0, leftOver: left });
  }
  return report;
}
