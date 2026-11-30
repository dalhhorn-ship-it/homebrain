// Meer sections "Week van Loui" / "Week van Edial": one screen with a kid switcher (the URL carries ?kid=), week picker, the 7 days,
// a Binnenkort block, a link to Schema and buttons that open the A4 print page of "Mijn week" (HC-37: one kid, or both kids on two pages).
import { useState } from "preact/hooks";
import { ErrorNote, Loading } from "../../../ui/components";
import { usePoll } from "../../../ui/api";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import { ICONS, SOON_EMPTY, type LineType, type LouiWeek, type WeekDay } from "../domain/week";

const KIDS = ["Loui", "Edial"];
const quiet = (d: WeekDay) => !d.school && !d.holiday && !d.schedule.length && !d.events.length && !d.tests.length && !d.practise.length && !d.bring.length;

function KidWeekSection({ start, ...p }: SectionProps & { start: string }) {
  const [kid, setKidState] = useState(start);
  const [week, setWeek] = useState("");
  const setKid = (k: string) => {
    setKidState(k);
    if (typeof history !== "undefined") history.replaceState(history.state, "", `?kid=${encodeURIComponent(k)}`);
  };
  const q = `?kid=${encodeURIComponent(kid)}${week ? `&week=${week}` : ""}`;
  const { data, error, reload } = usePoll<LouiWeek>(`/loui-week${q}&format=json`, p.onUnauthorized);
  const ic = (t: LineType) => (data?.icons ? <span class="wk-ic" aria-hidden="true">{ICONS[t]} </span> : null);
  return (
    <div>
      <ErrorNote message={data ? error : null} />
      <div class="filters" role="group" aria-label="Kind">
        {KIDS.map((k) => <button type="button" key={k} class="chip" aria-pressed={kid === k} onClick={() => setKid(k)}>{k}</button>)}
      </div>
      <div class="form">
        <label>Week van <input type="date" value={week || data?.weekStart || ""} onInput={(e) => setWeek((e.target as HTMLInputElement).value)} /></label>
        <div class="form-actions">
          <a class="btn" href={`/api/app/my-week/print${q}`} target="_blank" rel="noopener">Week afdrukken</a>
          <a class="btn" href={`/api/app/my-week/print?kid=both${week ? `&week=${week}` : ""}`} target="_blank" rel="noopener">Print beide</a>
          <button type="button" class="btn" onClick={() => p.onOpenSection?.("schema")}>Schema</button>
        </div>
      </div>
      {data ? (
        <>
          <ul class="rows card">
            {data.days.map((d) => (
              <li key={d.date} class={d.holiday ? "holiday" : ""}>
                <span class="mono muted" style={{ minWidth: "7em" }}>{d.weekday} {d.label}</span>
                <span class="grow">
                  {d.school ? <div>{ic("school")}{d.school}</div> : d.holiday ? <div>{d.holiday}</div> : null}
                  {d.schedule.map((e) => <div key={e.id}>{ic(e.type)}{e.text}</div>)}
                  {d.events.map((e) => <div key={e.id}>{e.time ? `${e.time} ` : ""}{e.title}</div>)}
                  {d.tests.map((t) => <div key={t.id}>{ic("toets")}Toets: {t.title}</div>)}
                  {d.practise.map((x, i) => <div key={`p${i}`}>{ic("oefenen")}Oefenen: {x}</div>)}
                  {d.bring.map((b, i) => <div key={`b${i}`}>{ic("meenemen")}Meenemen: {b}</div>)}
                  {quiet(d) ? <span class="muted">Niets bijzonders</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <h3 class="headline" style={{ margin: "var(--space-3) 0 var(--space-1)" }}>Binnenkort</h3>
          {data.soon.length ? (
            <ul class="rows card">
              {data.soon.map((s, i) => <li key={i}><span class="mono muted" style={{ minWidth: "7em" }}>{s.weekday} {s.label}</span><span class="grow">{s.title}</span></li>)}
              {data.soonMore ? <li><span class="muted">+{data.soonMore} meer</span></li> : null}
            </ul>
          ) : <p class="muted">{SOON_EMPTY}</p>}
        </>
      ) : <Loading error={error} onRetry={reload} />}
    </div>
  );
}

const fromUrl = (fallback: string) => {
  const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("kid") : null;
  return q && KIDS.includes(q) ? q : fallback;
};

export const ui: UiContribution = {
  meerSections: [
    { id: "loui-week", title: "Week van Loui", order: 30, component: (p) => <KidWeekSection {...p} start={fromUrl("Loui")} /> },
    { id: "edial-week", title: "Week van Edial", order: 31, component: (p) => <KidWeekSection {...p} start="Edial" /> },
  ],
};
