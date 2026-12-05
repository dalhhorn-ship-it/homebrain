// Schema (HC-28, ADR 0014), app zone: GET|POST /api/app/schedule, PUT|DELETE /api/app/schedule/:id.
// DELETE ends nothing silently: it removes the entry. Ending (valid_until) is a PUT. Auth: the same parent session guard as every app route.
import { readJsonCapped } from "../../platform/body";
import { Hono, type Context } from "hono";
import type { Db } from "../../platform/db";
import type { AppEnv, Feature } from "../../platform/feature";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import { entryInput, exceptionSchema, type ScheduleEntry } from "./domain/schedule";
import { dwsDays, holidaySpans, studyDays } from "./domain/week";
import { z } from "zod";

interface Row {
  id: string; kid_id: string; title: string; place: string | null; weekday: number; start_time: string | null; end_time: string | null;
  day_part: ScheduleEntry["day_part"]; valid_from: string; valid_until: string | null; skip_school_holidays: number; exceptions: string;
}
const toEntry = (r: Row): ScheduleEntry => {
  let exceptions: ScheduleEntry["exceptions"] = [];
  try { exceptions = z.array(exceptionSchema).parse(JSON.parse(r.exceptions)); } catch { /* corrupt JSON: treat as no exceptions */ }
  return { ...r, skip_school_holidays: r.skip_school_holidays === 1, exceptions };
};

/** All entries, ordered per kid then weekday then start. Other features (views, loui-week) feed this to occurrences(). */
export async function listEntries(db: Db): Promise<ScheduleEntry[]> {
  const rows = await db.prepare("SELECT * FROM schedule_entries ORDER BY kid_id, weekday, COALESCE(start_time, '99'), title").all<Row>();
  return rows.results.map(toEntry);
}

const app = new Hono<AppEnv>();
const readJson = (c: Context<AppEnv>): Promise<unknown> => readJsonCapped(c);

async function parse(c: Context<AppEnv>) {
  const p = entryInput.safeParse(await readJson(c));
  if (!p.success) return { error: c.json({ error: "invalid", issues: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, 400) };
  const kid = await c.get("db").prepare("SELECT id FROM kids WHERE id = ?").bind(p.data.kid_id).first();
  if (!kid) return { error: c.json({ error: "invalid", issues: ["kid_id: unknown kid"] }, 400) };
  return { v: p.data };
}
const binds = (v: z.infer<typeof entryInput>) => [
  v.kid_id, v.title, v.place ?? null, v.weekday, v.start_time ?? null, v.end_time ?? null, v.day_part ?? null,
  v.valid_from, v.valid_until ?? null, v.skip_school_holidays ? 1 : 0, JSON.stringify(v.exceptions),
];
const one = async (db: Db, id: string) => { const r = await db.prepare("SELECT * FROM schedule_entries WHERE id = ?").bind(id).first<Row>(); return r ? toEntry(r) : null; };

// Entries plus what the Schema week needs from the same fetch: school-holiday spans, today and the kids (ADR 0015).
app.get("/schedule", async (c) => {
  const store = createStore(c.get("db"), c.get("clock"));
  const [entries, dates, kids] = await Promise.all([listEntries(c.get("db")), store.listDates(), store.kids()]);
  return c.json({ entries, holidays: holidaySpans(dates), studyDays: studyDays(dates), dwsDays: dwsDays(dates), today: todayLocal(c.get("clock")), kids });
});

app.post("/schedule", async (c) => {
  const r = await parse(c);
  if (r.error) return r.error;
  const id = crypto.randomUUID();
  const now = c.get("clock").now().toISOString();
  await c.get("db").prepare(
    "INSERT INTO schedule_entries (kid_id, title, place, weekday, start_time, end_time, day_part, valid_from, valid_until, skip_school_holidays, exceptions, id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(...binds(r.v), id, now, now).run();
  return c.json({ entry: await one(c.get("db"), id) }, 201);
});

app.put("/schedule/:id", async (c) => {
  const id = c.req.param("id");
  if (!(await one(c.get("db"), id))) return c.json({ error: "not_found" }, 404);
  const r = await parse(c);
  if (r.error) return r.error;
  await c.get("db").prepare(
    "UPDATE schedule_entries SET kid_id = ?, title = ?, place = ?, weekday = ?, start_time = ?, end_time = ?, day_part = ?, valid_from = ?, valid_until = ?, skip_school_holidays = ?, exceptions = ?, updated_at = ? WHERE id = ?",
  ).bind(...binds(r.v), c.get("clock").now().toISOString(), id).run();
  return c.json({ entry: await one(c.get("db"), id) });
});

app.delete("/schedule/:id", async (c) => {
  const res = await c.get("db").prepare("DELETE FROM schedule_entries WHERE id = ?").bind(c.req.param("id")).run();
  return res.meta.changes ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});

export const feature: Feature = { routes: { app } };
