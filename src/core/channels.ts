// HC-38 (ADR 0017): which kind of item goes to which channel. One pure predicate shared by the planner, the wall, the print and both mails,
// plus one loader. Storage reuses calendar_settings: channel agenda = calendar 'family', wandscherm = 'wall', weekmail = 'weekmail';
// an absent row means the default (no backfill). The old HC-23 reader ignores the new values.
import type { Db } from "../platform/db";
import { CARD_TYPES, DATE_KINDS } from "./model";

export const CHANNELS = ["agenda", "wandscherm", "weekmail", "kanban"] as const;
export type Channel = (typeof CHANNELS)[number];
// Display order follows the PRD table (not DATE_KINDS, which is the model/schema order).
export const ROWS = ["study_day", "holiday", "birthday", "event", "test", "deadline", "other", "schedule", ...CARD_TYPES] as const satisfies readonly (typeof DATE_KINDS[number] | "schedule" | typeof CARD_TYPES[number])[];
export type Row = (typeof ROWS)[number];
export type ChannelSettings = Record<Channel, Record<Row, boolean>>;

/** The calendar_settings.calendar value that stores each channel. */
export const CHANNEL_CALENDAR: Record<Channel, string> = { agenda: "family", wandscherm: "wall", weekmail: "weekmail", kanban: "kanban" };

export const CHANNEL_LABELS: Record<Channel, string> = { agenda: "Agenda + uitnodiging", wandscherm: "Wandscherm", weekmail: "Weekmail", kanban: "Kanban" };
export const ROW_LABELS: Record<Row, string> = {
  study_day: "Studiedagen", holiday: "Vakanties", birthday: "Verjaardagen", event: "Afspraken", deadline: "Deadlines", test: "Toetsen", other: "Overig",
  schedule: "Schema", taak: "Taken", oefenen: "Oefenen", meenemen: "Meenemen",
};
export const rowGroup = (r: Row): "date" | "schedule" | "card" => ((DATE_KINDS as readonly string[]).includes(r) ? "date" : r === "schedule" ? "schedule" : "card");

export const isChannel = (v: unknown): v is Channel => (CHANNELS as readonly string[]).includes(v as string);
export const isRow = (v: unknown): v is Row => (ROWS as readonly string[]).includes(v as string);

/** Cards and schedule entries never become calendar events (HC-23), so Agenda only applies to date kinds. HC-51: Kanban is the opposite, it only applies to card rows (what mail triage may create). */
export const applicable = (ch: Channel, row: Row): boolean => ch === "agenda" ? rowGroup(row) === "date" : ch === "kanban" ? rowGroup(row) === "card" : true;

const AGENDA_ON: readonly Row[] = ["study_day", "holiday", "birthday", "event"];
const WALL_OFF: readonly Row[] = ["birthday", "deadline", "other"];
/** Today's behaviour (PRD rev 1, ADR 0017): nothing changes until a switch is flipped. */
export const defaultsFor = (ch: Channel, row: Row): boolean => (ch === "agenda" ? AGENDA_ON.includes(row) : ch === "wandscherm" ? !WALL_OFF.includes(row) : true);
export function buildDefaults(): ChannelSettings {
  const out = {} as ChannelSettings;
  for (const ch of CHANNELS) out[ch] = Object.fromEntries(ROWS.map((r) => [r, defaultsFor(ch, r)])) as Record<Row, boolean>;
  return out;
}
export const DEFAULTS: ChannelSettings = buildDefaults();

/** A switch is a kind gate only; each consumer keeps its own status, visibility, kid and attend rules. */
export const channelAllows = (s: ChannelSettings, ch: Channel, row: Row): boolean => applicable(ch, row) && s[ch][row];

const channelOfCalendar = (cal: string): Channel | null => CHANNELS.find((ch) => CHANNEL_CALENDAR[ch] === cal) ?? null;

/** Defaults overlaid with stored rows. Works without migration 0026 (it only adds the audit table). */
export async function loadChannelSettings(db: Db): Promise<ChannelSettings> {
  const out = buildDefaults();
  const { results } = await db.prepare("SELECT calendar, kind, enabled FROM calendar_settings").all<{ calendar: string; kind: string; enabled: number }>();
  for (const r of results) {
    const ch = channelOfCalendar(r.calendar);
    if (ch && isRow(r.kind) && applicable(ch, r.kind)) out[ch][r.kind] = r.enabled === 1;
  }
  return out;
}
