import { useEffect, useState } from "preact/hooks";
import type { Kid, Visibility } from "../../core/model";
import { datesOnDay, filterDates, LAYERS, monthGrid, weekDays, type DateView } from "../../features/views/domain/views";
import { DateItem, Empty, ErrorNote, KIND_ICONS, Loading, Section, TabFrame } from "../components";
import { dayNumber, formatDay, formatLongDay, formatMonth, KIND_LABELS, LAYER_LABELS, WEEKDAY_HEADS } from "../format";
import { usePoll } from "../api";
import { useRowOps, type RowOps } from "../row-ops";
import type { CalMode } from "../range";
import type { SectionProps } from "../registry";

const isDws = (d: DateView) => d.kind === "dws";
const isBreak = (d: DateView) => d.kind === "holiday" || d.kind === "study_day";

/** Day markers (HC-33 criteria 53, 54): one glyph per kind on the day, never a number; a shape each, so colour is not the only signal. */
export const MARKER_KINDS = ["test", "deadline", "event", "birthday", "other"] as const;
export type MarkerKind = (typeof MARKER_KINDS)[number];
export function markerKinds(dates: DateView[]): MarkerKind[] {
  const kinds = new Set(dates.filter((d) => !isBreak(d)).map((d): MarkerKind => ((MARKER_KINDS as readonly string[]).includes(d.kind) ? (d.kind as MarkerKind) : "other")));
  return MARKER_KINDS.filter((k) => kinds.has(k));
}
/** Break days (holiday, study day) carry this glyph next to the tint; distinct from the per-kind glyphs. aria-hidden: the day's aria-label names the break. */
export const BREAK_GLYPH = "☰";
/** HC-53: an approved Date shows ✓ on its day instead of its kind marker. */
export const APPROVED_GLYPH = "✓";
export const markerGlyphs = (dates: DateView[]): { key: string; kind?: MarkerKind; glyph: string }[] => [
  ...(dates.some((d) => d.approvedAt) ? [{ key: "approved", glyph: APPROVED_GLYPH }] : []),
  ...markerKinds(dates.filter((d) => !d.approvedAt)).map((k) => ({ key: k, kind: k, glyph: KIND_ICONS[k] ?? "○" })),
];
/** The day button's accessible name: date, the break name when the day is in a holiday / study day, and the count. */
export const dayLabel = (day: string, count: number, breakName?: string | null): string => `${formatLongDay(day)}${breakName ? `, ${breakName}` : ""}, ${count} afspraken`;
/** A day outside the shown month that has not passed yet stays at normal strength (the end of a month shows the next days). */
export const isUpcomingOut = (day: string, month: number, today: string): boolean => Number(day.slice(5, 7)) !== month && day >= today;

export function Legend() {
  return (
    <div class="legend" role="group" aria-label="Legenda">
      <strong class="legend-title">Legenda</strong>
      <ul class="legend-list">
        {MARKER_KINDS.map((k) => <li key={k}><span class="mk" data-kind={k} aria-hidden="true">{KIND_ICONS[k]}</span> {KIND_LABELS[k]}</li>)}
        <li><span class="swatch holiday" aria-hidden="true" /> <span class="mk brk" aria-hidden="true">{BREAK_GLYPH}</span> Vakantie (groen vlak, met ☰ en de naam)</li>
        <li><span class="swatch study" aria-hidden="true" /> <span class="mk brk" aria-hidden="true">{BREAK_GLYPH}</span> Studiedag (paars vlak, met ☰ en de naam)</li>
      </ul>
    </div>
  );
}

export interface CalendarData { today: string; kids: Kid[]; dates: DateView[] }

export interface CalendarProps {
  data: CalendarData;
  /** HC-53: approve / un-approve a Date (the route call plus a reload). */
  onPlanDay?: (day: string, e?: Event) => void;
  /** Controlled by the top-bar switcher; falls back to local state (tests, standalone use). */
  anchor?: string;
  mode?: CalMode;
  onMode?: (m: CalMode) => void;
  /** A day to select (set by quick-jump). */
  focusDay?: string | null;
  /** HC-61: swipe, detail sheet and Delete key on the agenda rows. */
  rows?: RowOps;
}

export function CalendarView({ data, onPlanDay, anchor: anchorProp, mode: modeProp, onMode, focusDay, rows }: CalendarProps) {
  const [localMode, setLocalMode] = useState<CalMode>("maand");
  const [selected, setSelected] = useState<string>(data.today);
  const [kidId, setKidId] = useState<string | null>(null);
  const [layers, setLayers] = useState<Visibility[]>([...LAYERS]);
  const [legend, setLegend] = useState(false);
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
      <div class="filters end" role="group" aria-label="Weergave">
        <button type="button" class="chip" aria-pressed={mode === "maand"} onClick={() => setMode("maand")}>Maand</button>
        <button type="button" class="chip" aria-pressed={mode === "week"} onClick={() => setMode("week")}>Week</button>
        {mode === "maand" ? <button type="button" class="chip" aria-expanded={legend} onClick={() => setLegend(!legend)}>Legenda</button> : null}
      </div>
      <div class="filters scroll" role="group" aria-label="Filters">
        <button type="button" class="chip" aria-pressed={kidId === null} onClick={() => setKidId(null)}>Alle kinderen</button>
        {data.kids.map((k) => <button type="button" key={k.id} class="chip" aria-pressed={kidId === k.id} onClick={() => setKidId(k.id)}>{k.name}</button>)}
        {LAYERS.map((l) => <button type="button" key={l} class="chip" aria-pressed={layers.includes(l)} onClick={() => toggleLayer(l)}>{LAYER_LABELS[l]}</button>)}
      </div>
    </>
  );

  return (
    <TabFrame sub={sub}>
      {legend && mode === "maand" ? <Legend /> : null}
      {mode === "maand" ? (
        <div class="cal" role="grid" aria-label={formatMonth(year, month)}>
          {WEEKDAY_HEADS.map((w) => <div key={w} class="dow">{w}</div>)}
          {monthGrid(year, month).map((day) => {
            const all = datesOnDay(dates, day);
            const brk = all.find(isBreak); // holiday / study day: the day is tinted, the name shows once per span (first day in this view)
            const name = brk && !named.has(brk.id) ? (named.add(brk.id), brk.title) : null;
            const on = all.filter((d) => !isBreak(d));
            return (
              <button type="button" key={day} class={`day${Number(day.slice(5, 7)) !== month ? (isUpcomingOut(day, month, data.today) ? " out soon" : " out") : ""}${day === data.today ? " today" : ""}${brk ? (brk.kind === "holiday" ? " holiday" : " study") : ""}`} aria-pressed={day === selected} aria-label={dayLabel(day, all.length, brk?.title)} onClick={() => setSelected(day)}>
                <span class="num mono">{dayNumber(day)}</span>
                {on.length || brk ? <span class="marks">{brk ? <span class="mk brk" aria-hidden="true">{BREAK_GLYPH}</span> : null}{on.some(isDws) ? <span class="mk dws" role="img" aria-label="DWS">◆</span> : null}{markerGlyphs(on.filter((d) => !isDws(d))).map((m) => <span key={m.key} class={`mk${m.kind ? "" : " approved"}`} data-kind={m.kind ?? "approved"} aria-hidden="true">{m.glyph}</span>)}</span> : null}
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
                {on.length ? <ul class="rows card">{on.map((d) => <DateItem key={d.id} date={d} kids={data.kids} showDay={false} today={data.today} rows={rows} />)}</ul> : <p class="muted">Niets gepland.</p>}
              </Section>
            );
          })}
        </div>
      )}

      {mode === "maand" ? (
        <Section title={formatLongDay(selected)}>
          {shown.length ? <ul class="rows card">{shown.map((d) => <DateItem key={d.id} date={d} kids={data.kids} showDay={false} today={data.today} rows={rows} />)}</ul> : <Empty>Geen afspraken op deze dag.</Empty>}
          <button type="button" class="btn plan-day" onClick={(e) => onPlanDay?.(selected, e)}>+ Plan op deze dag</button>
        </Section>
      ) : null}
    </TabFrame>
  );
}

export function CalendarTab(p: SectionProps & Omit<CalendarProps, "data">) {
  const { data, error, reload } = usePoll<CalendarData>("/views/calendar", p.onUnauthorized);
  const { hidden, ops } = useRowOps({ notify: p.onNotice, reload });
  const shown = data && hidden.size ? { ...data, dates: data.dates.filter((d) => !hidden.has(d.id)) } : data;
  return <div class="tab"><ErrorNote message={data ? error : null} />{shown ? <CalendarView data={shown} rows={ops} onPlanDay={p.onPlanDay} anchor={p.anchor} mode={p.mode} onMode={p.onMode} focusDay={p.focusDay} /> : <Loading error={error} onRetry={reload} />}</div>;
}
