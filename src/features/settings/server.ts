// HC-38 (ADR 0017): Instellingen "Wat gaat waarheen". App zone (parent session, 401 when signed out):
//   GET /settings/channels, PUT /settings/channels {row,channel,enabled}, POST /settings/channels/restore.
// Switches live in calendar_settings; each change plus its settings_audit entry is written in one batch. Without migration 0026
// only writing a change fails (503); reading works (the change log is then empty).
import { readJsonCapped } from "../../platform/body";
import { Hono } from "hono";
import { applicable, CHANNEL_CALENDAR, CHANNEL_LABELS, CHANNELS, DEFAULTS, isChannel, isRow, loadChannelSettings, ROW_LABELS, ROWS, rowGroup } from "../../core/channels";
import type { Db } from "../../platform/db";
import type { AppEnv, Feature } from "../../platform/feature";
import { currentParent } from "../auth/server";

export const AUDIT_LIMIT = 20;
const AUDIT_KEEP_DAYS = 365; // older change-log rows are pruned on the next write
interface AuditRow { at: string; by: string; action: string; row: string | null; channel: string | null; old: number | null; new: number | null }

async function loadAudit(db: Db): Promise<AuditRow[]> {
  try {
    const { results } = await db.prepare(`SELECT at, by, action, row, channel, old, new FROM settings_audit ORDER BY at DESC, rowid DESC LIMIT ${AUDIT_LIMIT}`).all<AuditRow>();
    return results;
  } catch { return []; } // migration 0026 not applied yet
}

async function matrix(db: Db) {
  const s = await loadChannelSettings(db);
  return {
    channels: CHANNELS.map((id) => ({ id, label: CHANNEL_LABELS[id] })),
    rows: ROWS.map((id) => ({
      id, label: ROW_LABELS[id], group: rowGroup(id),
      cells: Object.fromEntries(CHANNELS.map((ch) => [ch, { applicable: applicable(ch, id), value: applicable(ch, id) && s[ch][id], default: applicable(ch, id) && DEFAULTS[ch][id] }])),
    })),
    audit: (await loadAudit(db)).map((a) => ({ at: a.at, by: a.by, action: a.action, row: a.row, channel: a.channel, old: a.old === null ? null : a.old === 1, new: a.new === null ? null : a.new === 1 })),
  };
}

const app = new Hono<AppEnv>();
app.get("/settings/channels", async (c) => c.json(await matrix(c.get("db"))));

app.put("/settings/channels", async (c) => {
  const b = (await readJsonCapped(c)) as { row?: unknown; channel?: unknown; enabled?: unknown } | null;
  if (!isRow(b?.row) || !isChannel(b?.channel) || typeof b?.enabled !== "boolean" || !applicable(b.channel, b.row)) return c.json({ message: "Ongeldige instelling" }, 400);
  const { row, channel, enabled } = b as { row: typeof ROWS[number]; channel: typeof CHANNELS[number]; enabled: boolean };
  const db = c.get("db");
  const now = c.get("clock").now().toISOString();
  const by = currentParent(c)!.owner;
  const old = (await loadChannelSettings(db))[channel][row];
  if (old === enabled) return c.json(await matrix(db)); // nothing changes: no settings row, no change-log entry
  try {
    await db.batch([
      db.prepare("DELETE FROM settings_audit WHERE at < ?").bind(new Date(Date.parse(now) - AUDIT_KEEP_DAYS * 86_400_000).toISOString()),
      db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_by, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (calendar, kind) DO UPDATE SET enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = excluded.updated_at")
        .bind(CHANNEL_CALENDAR[channel], row, enabled ? 1 : 0, by, now),
      db.prepare("INSERT INTO settings_audit (id, at, by, action, row, channel, old, new) VALUES (?, ?, ?, 'set', ?, ?, ?, ?)").bind(crypto.randomUUID(), now, by, row, channel, old ? 1 : 0, enabled ? 1 : 0),
    ]);
  } catch { return c.json({ message: "Opslaan lukte niet" }, 503); }
  return c.json(await matrix(db));
});

app.post("/settings/channels/restore", async (c) => {
  const db = c.get("db");
  const now = c.get("clock").now().toISOString();
  const by = currentParent(c)!.owner;
  try {
    await db.batch([
      db.prepare("DELETE FROM calendar_settings WHERE calendar IN ('family', 'wall', 'weekmail')"),
      db.prepare("INSERT INTO settings_audit (id, at, by, action, row, channel, old, new) VALUES (?, ?, ?, 'restore', NULL, NULL, NULL, NULL)").bind(crypto.randomUUID(), now, by),
    ]);
  } catch { return c.json({ message: "Opslaan lukte niet" }, 503); }
  return c.json(await matrix(db));
});

export const feature: Feature = { routes: { app } };
