// What a run made, found through processed_mail (run -> message ids) and source_links (message id -> items).
// Titles and source refs only; mail bodies are never stored, so they cannot appear here.
import type { Db } from "../../platform/db";
import type { MadeItem, RunExtras, SenderCount } from "./domain/runs";

type Row = Record<string, unknown>;
const all = async (db: Db, sql: string, ...v: unknown[]): Promise<Row[]> => (await db.prepare(sql).bind(...v).all<Row>()).results;
const cap = (s: unknown) => String(s ?? "").slice(0, 120);

async function senders(db: Db, runId: string): Promise<SenderCount[]> {
  const rows = await all(db, "SELECT sender, COUNT(*) AS n FROM processed_mail WHERE run_id = ? AND sender IS NOT NULL GROUP BY sender ORDER BY n DESC, sender", runId);
  return rows.map((r) => ({ sender: cap(r.sender), count: Number(r.n) }));
}

export async function runExtras(db: Db, runId: string): Promise<RunExtras> {
  const links = await all(db,
    `SELECT l.item_type AS type, l.item_id AS id, l.ref AS ref FROM source_links l
     JOIN processed_mail p ON p.message_id = l.ref WHERE p.run_id = ? AND l.kind = 'mail' ORDER BY l.id LIMIT 200`, runId);
  // One IN-list query per type and chunk (not three per link); D1 allows at most 100 bound values per statement.
  const CHUNK = 50;
  const TABLE = { date: "dates", card: "cards", summary: "summaries" } as const;
  const titles = new Map<string, string>();
  const reasons = new Map<string, string[]>();
  for (const type of ["date", "card", "summary"] as const) {
    const ids = [...new Set(links.filter((l) => l.type === type).map((l) => String(l.id)))];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = ids.slice(i, i + CHUNK);
      const marks = part.map(() => "?").join(", ");
      for (const r of await all(db, `SELECT id, ${type === "summary" ? "COALESCE(group_name, 'Samenvatting')" : "title"} AS title FROM ${TABLE[type]} WHERE id IN (${marks})`, ...part)) {
        titles.set(`${type}:${r.id}`, cap(r.title));
      }
      for (const r of await all(db, `SELECT target_id, reason FROM review_items WHERE target_type = ? AND target_id IN (${marks}) ORDER BY created_at`, type, ...part)) {
        const k = `${type}:${r.target_id}`;
        reasons.set(k, [...(reasons.get(k) ?? []), cap(r.reason)]);
      }
    }
  }
  const items: MadeItem[] = [];
  for (const l of links) {
    const type = l.type as "date" | "card" | "summary";
    const k = `${type}:${l.id}`;
    const title = titles.get(k);
    if (title === undefined) continue;
    items.push({ type, title, source: cap(l.ref) });
    for (const reason of reasons.get(k) ?? []) items.push({ type: "review", title: `${title} (${reason})`, source: cap(l.ref) });
  }
  return { items, senders: await senders(db, runId) };
}
