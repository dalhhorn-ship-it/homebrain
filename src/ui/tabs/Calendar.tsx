import { useState } from "preact/hooks";
import type { Kid, Visibility } from "../../core/model";
import { datesOnDay, filterDates, LAYERS, monthGrid, weekDays, type DateView } from "../../features/views/domain/views";
import { addDays } from "../../platform/clock";
import { DateItem, Empty, ErrorNote, Section } from "../components";
import { dayNumber, formatDay, formatLongDay, formatMonth, LAYER_LABELS, WEEKDAY_HEADS } from "../format";
import { usePoll } from "../api";
import type { SectionProps } from "../registry";

export interface CalendarData { today: string; kids: Kid[]; dates: DateView[] }
type Mode = "maand" | "week";

export function CalendarView({ data, onPlanDay }: { data: CalendarData; onPlanDay?: (day: string) => void }) {
  const [mode, setMode] = useState<Mode>("maand");
  const [anchor, setAnchor] = useState(data.today);
  const [selected, setSelected] = useState<string>(data.today);
  const [kidId, setKidId] = useState<string | null>(null);
  const [layers, setLayers] = useState<Visibility[]>([...LAYERS]);
  const dates = filterDates(data.dates, { kidId, layers });
  const year = Number(anchor.slice(0, 4));
  const month = Number(anchor.slice(5, 7));
  const step = (n: number) => setAnchor(mode === "week" ? addDays(anchor, 7 * n) : addDays(`${year}-${String(month).padStart(2, "0")}-15`, 30 * n));
  const toggleLayer = (l: Visibility) => setLayers(layers.includes(l) ? layers.filter((x) => x !== l) : [...layers, l]);
  const shown = datesOnDay(dates, selected);

  return (
    <div>
      <div class="filters" role="group" aria-label="Filters">
        <button type="button" class="chip" aria-pressed={kidId === null} onClick={() => setKidId(null)}>Alle kinderen</button>
        {data.kids.map((k) => <button type="button" key={k.id} class="chip" aria-pressed={kidId === k.id} onClick={() => setKidId(k.id)}>{k.name}</button>)}
        {LAYERS.map((l) => <button type="button" key={l} class="chip" aria-pressed={layers.includes(l)} onClick={() => toggleLayer(l)}>{LAYER_LABELS[l]}</button>)}
      </div>
      <div class="toolbar">
        <button type="button" class="btn" aria-label="Vorige" onClick={() => step(-1)}>{"‹"}</button>
        <h2>{mode === "maand" ? formatMonth(year, month) : `Week van ${formatDay(weekDays(anchor)[0]!)}`}</h2>
        <button type="button" class="btn" onClick={() => { setAnchor(data.today); setSelected(data.today); }}>Vandaag</button>
        <button type="button" class="btn" aria-label="Volgende" onClick={() => step(1)}>{"›"}</button>
        <button type="button" class="btn" aria-pressed={mode === "maand"} onClick={() => setMode("maand")}>Maand</button>
        <button type="button" class="btn" aria-pressed={mode === "week"} onClick={() => setMode("week")}>Week</button>
      </div>

      {mode === "maand" ? (
        <div class="cal" role="grid" aria-label={formatMonth(year, month)}>
          {WEEKDAY_HEADS.map((w) => <div key={w} class="dow">{w}</div>)}
          {monthGrid(year, month).map((day) => {
            const on = datesOnDay(dates, day);
            return (
              <button type="button" key={day} class={`day${Number(day.slice(5, 7)) !== month ? " out" : ""}${day === data.today ? " today" : ""}`} aria-pressed={day === selected} aria-label={`${formatLongDay(day)}, ${on.length} afspraken`} onClick={() => { setSelected(day); if (!on.length) onPlanDay?.(day); }}>
                <span class="num mono">{dayNumber(day)}</span>
                {on.length ? <span class="pill beacon n">{on.length}</span> : null}
                {on.slice(0, 3).map((d) => <span key={d.id} class="ev">{d.title}</span>)}
                {on.length > 3 ? <span class="ev muted">+{on.length - 3}</span> : null}
              </button>
            );
          })}
        </div>
      ) : (
        <div class="weekdays">
          {weekDays(anchor).map((day) => {
            const on = datesOnDay(dates, day);
            return (
              <Section key={day} title={formatDay(day)}>
                {on.length ? <ul class="rows card">{on.map((d) => <DateItem key={d.id} date={d} kids={data.kids} showDay={false} />)}</ul> : <Empty>Niets gepland.</Empty>}
              </Section>
            );
          })}
        </div>
      )}

      {mode === "maand" ? (
        <Section title={formatLongDay(selected)}>
          {shown.length ? <ul class="rows card">{shown.map((d) => <DateItem key={d.id} date={d} kids={data.kids} showDay={false} />)}</ul> : <Empty>Geen afspraken op deze dag.</Empty>}
        </Section>
      ) : null}
    </div>
  );
}

export function CalendarTab(p: SectionProps & { onPlanDay?: (day: string) => void }) {
  const { data, error } = usePoll<CalendarData>("/views/calendar", p.onUnauthorized);
  return <div><ErrorNote message={error} />{data ? <CalendarView data={data} onPlanDay={p.onPlanDay} /> : <p class="muted">Laden...</p>}</div>;
}
