// Domain model types and validation (pure; zod at the boundary, ADR 0003 T2).
import { z } from "zod";
import { RFC_ID } from "./mail-link";

export const OWNERS = ["Dan", "Partner", "Unassigned"] as const;
export const VISIBILITIES = ["cockpit", "family", "work"] as const;
export const DATE_KINDS = ["study_day", "holiday", "birthday", "event", "deadline", "test", "other"] as const;
/** HC-59: "dws" (Day a Week School) is stored and shown but is not a user-pickable kind: mail, plan and settings keep the seven above. */
export const DWS_KIND = "dws" as const;
export const STORED_DATE_KINDS = [...DATE_KINDS, DWS_KIND] as const;
/** HC-59: "Day a Week School" (Loui goes to DWS instead of his own school). A mail or manual Date with this title is the same Date, whatever kind it came as. */
export const DWS_TITLE = "Day a Week School";
/** Only the canonical title (or exactly "DWS") names the DWS Date; a longer title that merely mentions it is some other Date. */
export const isDwsTitle = (t: string): boolean => /^(day a week school|dws)$/i.test(t.trim());

export const DATE_STATUSES = ["proposed", "confirmed", "rejected"] as const;
export const CARD_TYPES = ["taak", "oefenen", "meenemen"] as const;
export const SOURCE_KINDS = ["mail", "import", "plan"] as const;
export const REVIEW_STATES = ["open", "approved", "edited", "rejected"] as const;
export const ITEM_TYPES = ["date", "card", "summary"] as const;

export type Owner = (typeof OWNERS)[number];
export type Visibility = (typeof VISIBILITIES)[number];
export type DateKind = (typeof STORED_DATE_KINDS)[number];
export type DateStatus = (typeof DATE_STATUSES)[number];
export type CardType = (typeof CARD_TYPES)[number];
export type SourceKind = (typeof SOURCE_KINDS)[number];
export type ReviewState = (typeof REVIEW_STATES)[number];
export type ItemType = (typeof ITEM_TYPES)[number];

export interface SourceLink { kind: SourceKind; ref: string; rfcId?: string | null }
export interface Kid { id: string; name: string }

export interface DateRow {
  id: string; title: string; start: string; end: string | null; all_day: boolean; kind: DateKind;
  kid_id: string | null; visibility: Visibility; dedup_key: string; confidence: number | null;
  status: DateStatus; attend: boolean; created_at: string; /** Free plain-text notes (HC-35); "" when none. Optional in the type only so locked test fixtures that predate it still compile; the database always has it. */ notes?: string;
  /** HC-53: when the BSO/school approved this Date (ISO instant), or null. Optional in the type for old fixtures. */ approved_at?: string | null;
}
export interface CardRow {
  id: string; system_key: string | null; title: string; notes: string; due: string | null; owner: Owner;
  status: "open" | "done"; column: string; type: CardType; test_date_id: string | null; kid_id: string | null;
  created_at: string; position: number; prev_column?: string | null;
}
export interface SummaryRow { id: string; text: string; kid_id: string | null; group_name: string | null; created_at: string }
export interface ReviewItemRow {
  id: string; target_type: ItemType; target_id: string; reason: string; confidence: number | null;
  state: ReviewState; created_at: string;
  /** JSON text; only reason 'possible_duplicate' sets it (migration 0030, ADR 0020). */
  payload?: string | null;
}
export interface RunReportRow {
  id: string; automation: string; started_at: string; finished_at: string | null; status: string;
  counts: Record<string, number>; errors: string[]; tokens_in: number; tokens_out: number;
}

export class ValidationError extends Error {}

const civil = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const utcIso = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/);
/** Real calendar check: shape plus a round-trip through Date (rejects 2026-13-45, T25:00). */
export function isRealCivil(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export function isRealUtc(s: string): boolean {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?Z$/.exec(s);
  return !!m && isRealCivil(m[1]!) && Number(m[2]) < 24 && Number(m[3]) < 60 && Number(m[4] ?? 0) < 60;
}
const instant = (s: string): number => new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s).getTime();

const text = z.string().trim().min(1).max(500);
const source = z.object({ kind: z.enum(SOURCE_KINDS), ref: z.string().min(1).max(300), rfcId: z.string().regex(RFC_ID).nullish() });

export const dateInput = z.object({
  title: text,
  start: z.union([civil, utcIso]),
  end: z.union([civil, utcIso]).nullish(),
  allDay: z.boolean().default(false),
  kind: z.enum(STORED_DATE_KINDS),
  kidId: z.string().nullish(),
  visibility: z.enum(VISIBILITIES).default("cockpit"),
  confidence: z.number().min(0).max(1).nullish(),
  status: z.enum(DATE_STATUSES).default("proposed"),
  attend: z.boolean().default(false),
  notes: z.string().trim().max(1000).default(""),
  source: source.optional(),
}).strict().superRefine((v, ctx) => {
  const ok = (s: string | null | undefined) => s == null || (v.allDay ? isRealCivil(s) : isRealUtc(s));
  if (!ok(v.start) || !ok(v.end)) {
    ctx.addIssue({ code: "custom", message: "all-day dates are real civil dates; others are real UTC datetimes" });
  } else if (v.end != null && instant(v.end) < instant(v.start)) {
    ctx.addIssue({ code: "custom", message: "end before start" });
  }
});
export type DateInput = z.input<typeof dateInput>;

export const cardInput = z.object({
  title: text,
  notes: z.string().max(4000).default(""),
  due: civil.refine(isRealCivil, "not a real date").nullish(),
  owner: z.enum(OWNERS).default("Unassigned"),
  status: z.enum(["open", "done"]).default("open"),
  column: z.string().min(1).max(40).default("todo"),
  type: z.enum(CARD_TYPES).default("taak"),
  testDateId: z.string().nullish(),
  kidId: z.string().nullish(),
  systemKey: z.string().max(100).nullish(),
  source: source.optional(),
}).strict();
export type CardInput = z.input<typeof cardInput>;
// Explicit optional fields, no defaults: in zod 4 `.partial()` keeps `.default()`, so an
// absent key would be filled in and overwrite the stored value (owner, notes, column).
export const cardPatch = z.object({
  title: text.optional(),
  notes: z.string().max(4000).optional(),
  due: civil.refine(isRealCivil, "not a real date").nullish(),
  kidId: z.string().nullish(),
  owner: z.enum(OWNERS).optional(),
  column: z.string().min(1).max(40).optional(),
}).strict();
export type CardPatch = z.input<typeof cardPatch>;

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw new ValidationError(r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return r.data;
}

/** Visibility ladder: which audience a Date may reach. cockpit never leaves the app. */
export const canReachFamilyCalendar = (v: Visibility): boolean => v === "family" || v === "work";
export const canReachWorkCalendar = (v: Visibility): boolean => v === "work";
