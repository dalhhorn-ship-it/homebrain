// Uitjes (HC-31): the weekend brief. POST /api/automation/v1/uitjes (bearer token, the daily triage run) stores the Markdown text,
// GET /api/app/uitjes (parent session) returns it. One row: current + previous (rollback). Same hash = no-op. Nothing else reads it.
import { Hono } from "hono";
import type { AppEnv, Feature } from "../../platform/feature";

export const MAX_BYTES = 64 * 1024;
interface Row { text: string; hash: string; updated_at: string }

async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const app = new Hono<AppEnv>();
app.get("/uitjes", async (c) => {
  const r = await c.get("db").prepare("SELECT text, hash, updated_at FROM uitjes_brief WHERE id = 1").first<Row>();
  return c.json({ brief: r ? { text: r.text, updated_at: r.updated_at } : null });
});

const auto = new Hono<AppEnv>();
auto.post("/uitjes", async (c) => {
  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > MAX_BYTES + 1024) return c.json({ error: "too_large" }, 413);
  // Stream the body with a byte counter so the cap holds without Content-Length too.
  const reader = c.req.raw.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES + 1024) { await reader.cancel(); return c.json({ error: "too_large" }, 413); }
    chunks.push(value);
  }
  const raw = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) { raw.set(ch, off); off += ch.byteLength; }
  let text = new TextDecoder().decode(raw);
  if (/json/i.test(c.req.header("content-type") ?? "")) {
    try { const j = JSON.parse(text) as { text?: unknown }; text = typeof j?.text === "string" ? j.text : ""; } catch { text = ""; }
  }
  if (new TextEncoder().encode(text).length > MAX_BYTES) return c.json({ error: "too_large" }, 413);
  if (!text.trim()) return c.json({ error: "invalid" }, 400);
  const db = c.get("db");
  const hash = await sha256Hex(text);
  const cur = await db.prepare("SELECT text, hash, updated_at FROM uitjes_brief WHERE id = 1").first<Row>();
  if (cur?.hash === hash) return c.json({ status: "unchanged" });
  const now = c.get("clock").now().toISOString();
  if (!cur) {
    await db.prepare("INSERT INTO uitjes_brief (id, text, hash, updated_at, prev_text, prev_hash, prev_updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)").bind(text, hash, now, null, null, null).run();
    return c.json({ status: "stored" });
  }
  await db.prepare("UPDATE uitjes_brief SET text = ?, hash = ?, updated_at = ?, prev_text = ?, prev_hash = ?, prev_updated_at = ? WHERE id = 1").bind(text, hash, now, cur.text, cur.hash, cur.updated_at).run();
  return c.json({ status: "replaced" });
});

export const feature: Feature = { routes: { app, automation: auto } };
