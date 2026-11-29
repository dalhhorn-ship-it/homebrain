// What a run made, found through processed_mail (run -> message ids) and source_links (message id -> items).
// Titles and source refs only; mail bodies are never stored, so they cannot appear here.
import type { Db } from "../../platform/db";
import type { MadeItem, RunExtras, SenderCount } from "./domain/runs";

type Row = Record<string, unknown>;
const all = async (db: Db, sql: string, ...v: unknown[]): Promise<Row[]> => (await db.prepare(sql).bind(...v).all<Row>()).results;
const cap = (s: unknown) => String(s ?? "").slice(0, 120);

async function senders(db: Db, runId: string): Promise<SenderCount[]> {
  try { // processed_mail.sender is optional until triage records it
    const rows = await all(db, "SELECT sender, COUNT(*) AS n FROM processed_mail WHERE run_id = ? AND sender IS NOT NULL GROUP BY sender ORDER BY n DESC, sender", runId);
    return rows.map((r) => ({ sender: cap(r.sender), count: Number(r.n) }));
  } catch { return []; }
}

export async function runExtras(db: Db, runId: string): Promise<RunExtras> {
  const links = await all(db,
    `SELECT l.item_type AS type, l.item_id AS id, l.ref AS ref FROM source_links l
     JOIN processed_mail p ON p.message_id = l.ref WHERE p.run_id = ? AND l.kind = 'mail' ORDER BY l.id LIMIT 200`, runId);
  const items: MadeItem[] = [];
  for (const l of links) {
    const id = String(l.id);
    const type = l.type as "date" | "card" | "summary";
    const t = type === "date" ? "dates" : type === "card" ? "cards" : "summaries";
    const row = (await all(db, `SELECT ${type === "summary" ? "COALESCE(group_name, 'Samenvatting')" : "title"} AS title FROM ${t} WHERE id = ?`, id))[0];
    if (!row) continue;
    items.push({ type, title: cap(row.title), source: cap(l.ref) });
    for (const rv of await all(db, "SELECT reason FROM review_items WHERE target_type = ? AND target_id = ? ORDER BY created_at", type, id)) {
      items.push({ type: "review", title: `${cap(row.title)} (${cap(rv.reason)})`, source: cap(l.ref) });
    }
  }
  return { items, senders: await senders(db, runId) };
}
