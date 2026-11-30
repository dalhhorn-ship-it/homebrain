import { useEffect, useState } from "preact/hooks";
import type { Kid, Visibility } from "../../core/model";
import { datesOnDay, filterDates, LAYERS, monthGrid, weekDays, type DateView } from "../../features/views/domain/views";
import { DateItem, Empty, ErrorNote, Loading, Section, TabFrame } from "../components";
import { dayNumber, formatDay, formatLongDay, formatMonth, LAYER_LABELS, WEEKDAY_HEADS } from "../format";
import { usePoll } from "../api";
import type { CalMode } from "../range";
import type { SectionProps } from "../registry";

const isBreak = (d: DateView) => d.kind === "holiday" || d.kind === "study_day";

export interface CalendarData { today: string; kids: Kid[]; dates: DateView[] }

export interface CalendarProps {
  data: CalendarData;
  onPlanDay?: (day: string) => void;
  /** Controlled by the top-bar switcher; falls back to local state (tests, standalone use). */
  anchor?: string;
  mode?: CalMode;
  onMode?: (m: CalMode) => void;
  /** A day to select (set by quick-jump). */
  focusDay?: string | null;
}

export function CalendarView({ data, onPlanDay, anchor: anchorProp, mode: modeProp, onMode, focusDay }: CalendarProps) {
  const [localMode, setLocalMode] = useState<CalMode>("maand");
  const [selected, setSelected] = useState<string>(data.today);
  const [kidId, setKidId] = useState<string | null>(null);
  const [layers, setLayers] = useState<Visibility[]>([...LAYERS]);
  useEffect(() => { if (focusDay) setSelected(focusDay); }, [focusDay]);
  const mode = modeProp ?? localMode;
  const setMode = onMode ?? setLocalMode;
  const anchor = anchorProp ?? data.today;
  const dates = filterDates(data.dates, { kidId, layers });
  const year = Number(anchor.slice(0, 4));
  const month = Number(anchor.slice(5, 7));
  const toggleLayer = (l: Visibility) => setLayers(layers.includes(l) ? layers.filter((x) => x !== l) : [...layers, l]);
  const shown = datesOnDay(dates, selected);
  const named = new Set<string>();

  const sub = (
    <>
      <div class="filters" role="group" aria-label="Filters">
        <button type="button" class="chip" aria-pressed={kidId === null} onClick={() => setKidId(null)}>Alle kinderen</button>
        {data.kids.map((k) => <button type="button" key={k.id} class="chip" aria-pressed={kidId === k.id} onClick={() => setKidId(k.id)}>{k.name}</button>)}
        {LAYERS.map((l) => <button type="button" key={l} class="chip" aria-pressed={layers.includes(l)} onClick={() => toggleLayer(l)}>{LAYER_LABELS[l]}</button>)}
      </div>
      <div class="filters end" role="group" aria-label="Weergave">
        <button type="button" class="chip" aria-pressed={mode === "maand"} onClick={() => setMode("maand")}>Maand</button>
        <button type="button" class="chip" aria-pressed={mode === "week"} onClick={() => setMode("week")}>Week</button>
      </div>
    </>
  );

  return (
    <TabFrame sub={sub}>
      {mode === "maand" ? (
        <div class="cal" role="grid" aria-label={formatMonth(year, month)}>
          {WEEKDAY_HEADS.map((w) => <div key={w} class="dow">{w}</div>)}
          {monthGrid(year, month).map((day) => {
            const all = datesOnDay(dates, day);
            const brk = all.find(isBreak); // holiday / study day: the day is tinted, the name shows once per span (first day in this view)
            const name = brk && !named.has(brk.id) ? (named.add(brk.id), brk.title) : null;
            const on = all.filter((d) => !isBreak(d));
            return (
              <button type="button" key={day} class={`day${Number(day.slice(5, 7)) !== month ? " out" : ""}${day === data.today ? " today" : ""}${brk ? (brk.kind === "holiday" ? " holiday" : " study") : ""}`} aria-pressed={day === selected} aria-label={`${formatLongDay(day)}, ${all.length} afspraken`} onClick={() => { setSelected(day); if (!all.length) onPlanDay?.(day); }}>
                <span class="num mono">{dayNumber(day)}</span>
                {all.length ? <span class="pill beacon n">{all.length}</span> : null}
                {name ? <span class="ev hol-name">{name}</span> : null}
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
              <Section key={day} title={formatDay(day)} tint={on.some(isBreak) ? (on.find(isBreak)!.kind === "holiday" ? "holiday" : "study") : undefined}>
                {on.length ? <ul class="rows card">{on.map((d) => <DateItem key={d.id} date={d} kids={data.kids} showDay={false} today={data.today} />)}</ul> : <p class="muted">Niets gepland.</p>}
              </Section>
            );
          })}
        </div>
      )}

      {mode === "maand" ? (
        <Section title={formatLongDay(selected)}>
          {shown.length ? <ul class="rows card">{shown.map((d) => <DateItem key={d.id} date={d} kids={data.kids} showDay={false} today={data.today} />)}</ul> : <Empty>Geen afspraken op deze dag.</Empty>}
        </Section>
      ) : null}
    </TabFrame>
  );
}

export function CalendarTab(p: SectionProps & Omit<CalendarProps, "data">) {
  const { data, error, reload } = usePoll<CalendarData>("/views/calendar", p.onUnauthorized);
  return <div class="tab"><ErrorNote message={data ? error : null} />{data ? <CalendarView data={data} onPlanDay={p.onPlanDay} anchor={p.anchor} mode={p.mode} onMode={p.onMode} focusDay={p.focusDay} /> : <Loading error={error} onRetry={reload} />}</div>;
}
