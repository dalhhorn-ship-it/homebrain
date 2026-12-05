// UI contribution of schedule: the Schema top tab (Monday-to-Sunday week per kid, then the entry list; add, edit, end an entry; edit exception periods).
import { useState } from "preact/hooks";
import { api, usePoll } from "../../../ui/api";
import { Empty, ErrorNote, Loading } from "../../../ui/components";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import { DAY_PARTS, validityLabel, whenLabel, type ExceptionPeriod, type HolidaySpan, type Occurrence, type ScheduleEntry } from "../domain/schedule";
import { formatDay } from "../../../ui/format";
import { mondayOfWeek, weekGrid, type DwsDay, type KidWeek, type StudyDay } from "../domain/week";

const DAYS = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];
interface Kid { id: string; name: string }
const val = (e: Event) => (e.target as HTMLInputElement).value;

export function body(f: { kid_id: string; title: string; place: string; weekday: number; mode: string; start: string; end: string; part: string; from: string; until: string; skip: boolean; exceptions: ExceptionPeriod[] }) {
  return {
    kid_id: f.kid_id, title: f.title, place: f.place.trim() || null, weekday: f.weekday,
    start_time: f.mode === "time" ? f.start : null, end_time: f.mode === "time" ? f.end : null, day_part: f.mode === "time" ? null : f.part,
    valid_from: f.from, valid_until: f.until || null, skip_school_holidays: f.skip, exceptions: f.exceptions.filter((x) => x.from && x.until),
  };
}

function Form({ entry, kids, today, onDone }: { entry: ScheduleEntry | null; kids: Kid[]; today: string; onDone: (changed: boolean) => void }) {
  const [kid, setKid] = useState(entry?.kid_id ?? kids[0]?.id ?? "");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [place, setPlace] = useState(entry?.place ?? "");
  const [weekday, setWeekday] = useState(entry?.weekday ?? 1);
  const [mode, setMode] = useState(entry?.day_part ? "part" : "time");
  const [start, setStart] = useState(entry?.start_time ?? "16:00");
  const [end, setEnd] = useState(entry?.end_time ?? "17:00");
  const [part, setPart] = useState<string>(entry?.day_part ?? "middag");
  const [from, setFrom] = useState(entry?.valid_from ?? today);
  const [until, setUntil] = useState(entry?.valid_until ?? "");
  const [skip, setSkip] = useState(entry?.skip_school_holidays ?? false);
  const [exceptions, setExceptions] = useState<ExceptionPeriod[]>(entry?.exceptions ?? []);
  const [error, setError] = useState<string | null>(null);
  const setEx = (i: number, k: "from" | "until", v: string) => setExceptions(exceptions.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function save(ev: Event) {
    ev.preventDefault();
    try {
      const b = body({ kid_id: kid, title, place, weekday, mode, start, end, part, from, until, skip, exceptions });
      await api(entry ? `/schedule/${entry.id}` : "/schedule", { method: entry ? "PUT" : "POST", body: b });
      onDone(true);
    } catch { setError("Opslaan mislukt. Controleer de velden."); }
  }
  return (
    <form class="card form" onSubmit={save}>
      <ErrorNote message={error} />
      <label>Kind <select value={kid} onChange={(e) => setKid(val(e))}>{kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
      <label>Titel <input value={title} required maxLength={120} onInput={(e) => setTitle(val(e))} /></label>
      <label>Plaats (optioneel) <input value={place} maxLength={120} onInput={(e) => setPlace(val(e))} /></label>
      <label>Dag <select value={weekday} onChange={(e) => setWeekday(Number(val(e)))}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
      <label>Tijd <select value={mode} onChange={(e) => setMode(val(e))}><option value="time">Van - tot</option><option value="part">Dagdeel</option></select></label>
      {mode === "time"
        ? <><label>Van <input type="time" value={start} required onInput={(e) => setStart(val(e))} /></label><label>Tot <input type="time" value={end} required onInput={(e) => setEnd(val(e))} /></label></>
        : <label>Dagdeel <select value={part} onChange={(e) => setPart(val(e))}>{DAY_PARTS.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>}
      <label>Geldig vanaf <input type="date" value={from} required onInput={(e) => setFrom(val(e))} /></label>
      <label>Tot en met (leeg = doorlopend) <input type="date" value={until} min={from} onInput={(e) => setUntil(val(e))} /></label>
      <label class="check-row"><input type="checkbox" checked={skip} onChange={(e) => setSkip((e.target as HTMLInputElement).checked)} /> Niet in schoolvakanties</label>
      <fieldset>
        <legend>Uitzonderingen (geen afspraak)</legend>
        <p class="muted">Elk jaar: MM-DD (bijv. 12-24 t/m 01-01). Eenmalig: JJJJ-MM-DD.</p>
        {exceptions.map((x, i) => (
          <div key={i} class="form-card">
            <label>Uitzondering van <input value={x.from} placeholder="12-24" onInput={(e) => setEx(i, "from", val(e))} /></label>
            <label>Uitzondering tot en met <input value={x.until} placeholder="01-01" onInput={(e) => setEx(i, "until", val(e))} /></label>
            <button type="button" class="btn slim" onClick={() => setExceptions(exceptions.filter((_, j) => j !== i))}>Weggooien</button>
          </div>
        ))}
        <button type="button" class="btn slim" onClick={() => setExceptions([...exceptions, { from: "", until: "" }])}>+ Periode</button>
      </fieldset>
      <div class="form-actions"><button type="button" class="btn" onClick={() => onDone(false)}>Annuleren</button><button type="submit" class="btn primary">Opslaan</button></div>
    </form>
  );
}

export function SchemaList({ entries, kids, onEdit, onEnd }: { entries: ScheduleEntry[]; kids: Kid[]; onEdit: (e: ScheduleEntry) => void; onEnd: (e: ScheduleEntry) => void }) {
  if (!entries.length) return <Empty>Nog geen vaste afspraken.</Empty>;
  return (
    <div>
      {kids.map((k) => {
        const mine = entries.filter((e) => e.kid_id === k.id);
        return mine.length ? (
          <section key={k.id}>
            <h3>{k.name}</h3>
            <ul class="rows card">
              {mine.map((e) => (
                <li key={e.id}>
                  <span class="grow">{e.title}{e.place ? `, ${e.place}` : ""} <span class="muted">{DAYS[e.weekday - 1]} {whenLabel(e)} · {validityLabel(e)}</span></span>
                  <button type="button" class="btn slim" onClick={() => onEdit(e)}>Wijzig</button>
                  {e.valid_until ? null : <button type="button" class="btn slim" onClick={() => onEnd(e)}>Beëindig</button>}
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}

const itemLabel = (o: Occurrence) => `${o.title}${o.place ? ` (${o.place})` : ""} ${whenLabel({ start_time: o.start, end_time: o.end, day_part: o.dayPart })}`;

/** This week, Monday to Sunday, per kid. A day without anything says "Niets gepland". */
export function SchemaWeek({ grid, today, hasEntries, dws = [] }: { grid: KidWeek[]; today: string; hasEntries: boolean; dws?: DwsDay[] }) {
  return (
    <div class="schema-week">
      {hasEntries ? null : <p class="muted">Nog geen vaste afspraken. Voeg School toe met + Afspraak.</p>}
      {grid.map((k) => (
        <section key={k.kidId} aria-label={`Week van ${k.name}`}>
          <h3>{k.name}</h3>
          <ul class="rows card">
            {k.days.map((d) => {
              const day = dws.find((x) => x.day === d.date && x.kidId === k.kidId); // HC-59: DWS replaces that day's School (weekGrid already hid it)
              return (
              <li key={d.date} data-day={d.date} aria-current={d.date === today ? "date" : undefined} class={day ? "dws-day" : undefined} data-dws={day ? "true" : undefined}>
                <strong class="day-name">{d.weekday}</strong>
                {day ? <span class="grow"><span class="week-item dws-item"><span class="dws-tag"><span aria-hidden="true">⚑</span> DWS</span> Day a Week School{day.from ? ` ${day.from}${day.until ? `-${day.until}` : ""}` : ""}</span>{d.items.map((o, i) => <span key={`${o.entryId}-${i}`} class="week-item">{itemLabel(o)}</span>)}</span> : null}
                {day ? null : d.items.length
                  ? <span class="grow">{d.items.map((o, i) => <span key={`${o.entryId}-${i}`} class="week-item">{itemLabel(o)}</span>)}</span>
                  : <span class="grow muted">Niets gepland</span>}
              </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** HC-59: every DWS date as one chip ("Op andere dagen naar DWS"); past dates stay but dimmed. */
export function DwsDates({ dws, today }: { dws: DwsDay[]; today: string }) {
  if (!dws.length) return null;
  return (
    <section class="dws-dates" aria-label="Op andere dagen naar DWS">
      <h3>Op andere dagen naar DWS</h3>
      <ul class="chips">
        {dws.map((x) => <li key={`${x.kidId}-${x.day}`} class={`chip dws-chip${x.day < today ? " past" : ""}`} data-date={x.day} data-past={x.day < today ? "true" : "false"}><span aria-hidden="true">⚑</span> DWS {formatDay(x.day)}</li>)}
      </ul>
    </section>
  );
}

function Schema(p: SectionProps) {
  const { data, error, reload } = usePoll<{ entries: ScheduleEntry[]; holidays?: HolidaySpan[]; studyDays?: StudyDay[]; dwsDays?: DwsDay[]; today?: string; kids?: Kid[] }>("/schedule", p.onUnauthorized, 60_000);
  // Today and the kids come with /schedule; an older answer without them falls back to the calendar view
  // (kept: locked acceptance fixtures answer /schedule without them and serve /views/calendar).
  const complete = !!data?.today && !!data.kids;
  const { data: calData, error: calError, reload: reloadCal } = usePoll<{ kids: Kid[]; today: string }>(data && !complete ? "/views/calendar" : null, p.onUnauthorized, 60_000);
  const cal = data?.today && data.kids ? { today: data.today, kids: data.kids } : calData;
  const [editing, setEditing] = useState<ScheduleEntry | "new" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!data || !cal) return <div><ErrorNote message={data ? error : null} /><Loading error={error ?? calError} onRetry={() => { void reload(); void reloadCal(); }} /></div>;
  async function end(e: ScheduleEntry) {
    const until = cal!.today > e.valid_from ? cal!.today : e.valid_from;
    try {
      await api(`/schedule/${e.id}`, { method: "PUT", body: body({ kid_id: e.kid_id, title: e.title, place: e.place ?? "", weekday: e.weekday, mode: e.day_part ? "part" : "time", start: e.start_time ?? "", end: e.end_time ?? "", part: e.day_part ?? "", from: e.valid_from, until, skip: e.skip_school_holidays, exceptions: e.exceptions }) });
      setNote(null); await reload();
    } catch { setNote("Beëindigen mislukt."); }
  }
  if (editing) return <Form entry={editing === "new" ? null : editing} kids={cal.kids} today={cal.today} onDone={(changed) => { setEditing(null); if (changed) void reload(); }} />;
  return (
    <div>
      <ErrorNote message={error ?? note} />
      <SchemaWeek grid={weekGrid(data.entries, data.holidays ?? [], mondayOfWeek(cal.today), cal.kids, data.studyDays ?? [])} today={cal.today} hasEntries={data.entries.length > 0} dws={data.dwsDays ?? []} />
      <h2 class="section-title">Alle afspraken</h2>
      <p><button type="button" class="btn" onClick={() => setEditing("new")}>+ Afspraak</button></p>
      <SchemaList entries={data.entries} kids={cal.kids} onEdit={setEditing} onEnd={end} />
      <DwsDates dws={data.dwsDays ?? []} today={cal.today} />
    </div>
  );
}

export const ui: UiContribution = {
  topTabs: [{ id: "schema", label: "Schema", order: 30, component: Schema }],
};
