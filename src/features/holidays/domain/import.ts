// Yearly import: reference holidays (data/holidays/holidays.json) and the school year calendar (pluggable source).
// AC9 (a newsletter date differing from an imported one goes to review) belongs to HC-6 triage, not here.
// Idempotent: each entry has a stable ref (source link kind "import"); re-import updates the Date it created.
import { z } from "zod";
import { dedupKey, isRealCivil, type DateInput, type Store } from "../../../core";
import type { Db } from "../../../platform/db";

const civil = z.string().refine(isRealCivil, "not a real date");
const id = z.string().min(1).max(100);

export const holidayFile = z.object({
  verified: z.boolean(),
  note: z.string().optional(),
  source: z.string().url(),
  retrieved: civil,
  region: z.string(),
  schoolHolidays: z.array(z.object({ id, schoolYear: z.string().regex(/^\d{4}-\d{2}$/), name: z.string().min(1), start: civil, end: civil }).strict()),
  nationalHolidays: z.array(z.object({ id, name: z.string().min(1), date: civil }).strict()),
}).strict();
export type HolidayFile = z.infer<typeof holidayFile>;

/** Data-file sanity (AC 11): start <= end, no overlap inside a school year, five periods per year. */
export function validateHolidayFile(f: HolidayFile): string[] {
  const errs: string[] = [];
  const byYear = new Map<string, HolidayFile["schoolHolidays"]>();
  for (const h of f.schoolHolidays) {
    if (h.start > h.end) errs.push(`${h.id}: start after end`);
    byYear.set(h.schoolYear, [...(byYear.get(h.schoolYear) ?? []), h]);
  }
  for (const [year, list] of byYear) {
    if (list.length !== 5) errs.push(`${year}: expected 5 school holidays, found ${list.length}`);
    const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i]!.start <= sorted[i - 1]!.end) errs.push(`${year}: ${sorted[i - 1]!.id} overlaps ${sorted[i]!.id}`);
    }
  }
  return errs;
}

export interface ImportResult { read: number; created: number; updated: number; skipped: number; errors: string[] }
const emptyResult = (): ImportResult => ({ read: 0, created: 0, updated: 0, skipped: 0, errors: [] });

interface Entry { ref: string; input: DateInput }

/** Creates the Date, or updates the one this ref created earlier; never duplicates. */
async function upsert(store: Store, db: Db, e: Entry, r: ImportResult, label: string): Promise<string | null> {
  try {
    const link = await db.prepare("SELECT item_id FROM source_links WHERE item_type = 'date' AND kind = 'import' AND ref = ?").bind(e.ref).first<{ item_id: string }>();
    const prev = link ? await store.getDate(link.item_id) : null;
    if (!prev) {
      const { date, created } = await store.createDate({ ...e.input, source: { kind: "import", ref: e.ref } });
      if (created) r.created++; else r.skipped++; // else: merged into an existing Date with the same de-dup key
      return date.id;
    }
    const v = e.input;
    const key = dedupKey({ kind: v.kind, title: v.title, start: v.start, kidId: v.kidId });
    const same = prev.title === v.title && prev.start === v.start && prev.end === (v.end ?? null) && prev.kid_id === (v.kidId ?? null)
      && prev.visibility === v.visibility && prev.status === v.status && prev.dedup_key === key;
    if (same) { r.skipped++; return prev.id; }
    await store.updateDate(prev.id, { title: v.title, start: v.start, end: v.end ?? null, kidId: v.kidId ?? null, visibility: v.visibility, status: v.status });
    r.updated++;
    return prev.id;
  } catch (err) {
    r.errors.push(`${label}: ${err instanceof Error ? err.message : "error"}`);
    return null;
  }
}

/** School holidays (work) and national holidays (family) from the reviewed data file. */
export async function importHolidays(store: Store, db: Db, file: HolidayFile): Promise<ImportResult> {
  const r = emptyResult();
  for (const h of file.schoolHolidays) {
    r.read++;
    await upsert(store, db, {
      ref: `holiday:${file.region}:${h.id}`,
      input: { title: h.name, start: h.start, end: h.end, allDay: true, kind: "holiday", visibility: "work", status: "confirmed" },
    }, r, h.id);
  }
  for (const h of file.nationalHolidays) {
    r.read++;
    await upsert(store, db, {
      ref: `holiday:national:${h.id}`,
      input: { title: h.name, start: h.date, allDay: true, kind: "holiday", visibility: "family", status: "confirmed" },
    }, r, h.id);
  }
  return r;
}

/** Interface the real school calendar reader implements once Dan supplies the file. */
export interface SchoolCalendarSource { name: string; read(): Promise<unknown[]> }

/** Stand-in source over in-memory rows (the fixture file or tests). */
export const fixtureSource = (name: string, rows: unknown[]): SchoolCalendarSource => ({ name, read: async () => rows });

const calendarRow = z.object({
  id, // stable per-row id: the ref that lets a moved study day update instead of duplicate
  date: civil,
  end: civil.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  group: z.string().trim().min(1).max(100).optional(),
}).strict();

/** Study days: group -> that kid; no group -> both kids (kid_id null); unknown group -> proposed + review item. */
export async function importSchoolCalendar(store: Store, db: Db, source: SchoolCalendarSource): Promise<ImportResult> {
  const r = emptyResult();
  const rows = await source.read();
  for (const [i, raw] of rows.entries()) {
    r.read++;
    const rawId = typeof raw === "object" && raw !== null ? (raw as { id?: unknown }).id : undefined;
    const label = `${source.name} ${typeof rawId === "string" && rawId ? `row ${rawId}` : `row ${i + 1}`}`;
    const p = calendarRow.safeParse(raw);
    if (!p.success) { r.errors.push(`${label}: ${p.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`); continue; }
    const row = p.data;
    if (row.end && row.end < row.date) { r.errors.push(`${label}: end before date`); continue; }
    try {
      const kid = row.group ? await store.resolveGroup(row.group) : null;
      const base = row.title ?? "Studiedag";
      const title = base; // group is carried by kid_id; a group-free title keeps the de-dup key equal to a newsletter Date
      const unknown = !!row.group && !kid;
      const dateId = await upsert(store, db, {
        ref: `schoolcal:${source.name}:${row.id}`,
        input: {
          title, start: row.date, end: row.end ?? null, allDay: true, kind: "study_day", kidId: kid?.id ?? null,
          visibility: "work", status: unknown ? "proposed" : "confirmed",
        },
      }, r, label);
      if (dateId) {
        const open = (await store.listReviewItems("open")).filter((x) => x.target_id === dateId && x.reason === "unknown_group");
        if (unknown && !open.length) await store.createReviewItem({ targetType: "date", targetId: dateId, reason: "unknown_group" });
        // The group resolves now: the question is answered, so the item must not linger in the review list.
        if (!unknown) for (const x of open) await store.setReviewState(x.id, "approved");
      }
    } catch (err) {
      r.errors.push(`${label}: ${err instanceof Error ? err.message : "error"}`);
    }
  }
  return r;
}
