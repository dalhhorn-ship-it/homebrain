// HC-23: per-calendar choice of which date kinds become invites. Defaults equal the former fixed list; rows in calendar_settings override.
import { DATE_KINDS, type DateKind } from "../../../core/model";
import type { Db } from "../../../platform/db";

export const SETTING_CALENDARS = ["family", "dan", "partner"] as const;
export type SettingCalendar = (typeof SETTING_CALENDARS)[number];
export type KindSettings = Record<SettingCalendar, Record<DateKind, boolean>>;

export const DEFAULT_ENABLED: readonly DateKind[] = ["study_day", "holiday", "birthday", "event"];
/** "gezin" is accepted as an alias of the family calendar. */
export const parseCalendar = (v: unknown): SettingCalendar | null => {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  return s === "gezin" ? "family" : (SETTING_CALENDARS as readonly string[]).includes(s) ? (s as SettingCalendar) : null;
};
export const parseKind = (v: unknown): DateKind | null => ((DATE_KINDS as readonly string[]).includes(v as string) ? (v as DateKind) : null);
/** A parent may edit the shared calendar, and only their own personal one. */
export const mayEdit = (owner: string, cal: SettingCalendar): boolean => cal === "family" || (cal === "dan" && owner === "Dan") || (cal === "partner" && owner === "Partner");

export async function loadSettings(db: Db): Promise<KindSettings> {
  const out = {} as KindSettings;
  for (const c of SETTING_CALENDARS) out[c] = Object.fromEntries(DATE_KINDS.map((k) => [k, DEFAULT_ENABLED.includes(k)])) as Record<DateKind, boolean>;
  const { results } = await db.prepare("SELECT calendar, kind, enabled FROM calendar_settings").all<{ calendar: string; kind: string; enabled: number }>();
  for (const r of results) { const c = parseCalendar(r.calendar); const k = parseKind(r.kind); if (c && k) out[c][k] = r.enabled === 1; }
  return out;
}

export async function saveSetting(db: Db, now: Date, cal: SettingCalendar, kind: DateKind, enabled: boolean, by: string): Promise<void> {
  await db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_by, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (calendar, kind) DO UPDATE SET enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = excluded.updated_at")
    .bind(cal, kind, enabled ? 1 : 0, by, now.toISOString()).run();
}
