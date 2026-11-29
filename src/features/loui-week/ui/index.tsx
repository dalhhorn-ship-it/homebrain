// Meer section "Loui's week": week picker plus a button that opens the A4 print page.
import { useState } from "preact/hooks";
import { Empty, ErrorNote } from "../../../ui/components";
import { usePoll } from "../../../ui/api";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { LouiWeek } from "../domain/week";

function LouiWeekSection(p: SectionProps) {
  const [week, setWeek] = useState("");
  const q = week ? `?week=${week}` : "";
  const { data, error } = usePoll<LouiWeek>(`/loui-week${q}${q ? "&" : "?"}format=json`, p.onUnauthorized);
  return (
    <div>
      <ErrorNote message={error} />
      <p>
        <label>Week van <input type="date" value={week || data?.weekStart || ""} onInput={(e) => setWeek((e.target as HTMLInputElement).value)} /></label>{" "}
        <a class="btn" href={`/api/app/loui-week/print${q}`} target="_blank" rel="noopener">Print week</a>
      </p>
      {data ? (data.empty ? <Empty>Geen toetsen of afspraken deze week</Empty> : (
        <ul class="rows card">
          {data.days.filter((d) => d.tests.length || d.bring.length || d.events.length).map((d) => (
            <li key={d.date}><span class="mono muted" style={{ minWidth: "7em" }}>{d.weekday} {d.label}</span>
              <span class="grow">{[...d.events.map((e) => e.title), ...d.tests.map((t) => `Toets: ${t.title}`), ...d.bring.map((b) => `Meenemen: ${b}`)].join(", ")}</span></li>
          ))}
        </ul>
      )) : <p class="muted">Laden...</p>}
    </div>
  );
}

export const ui: UiContribution = {
  meerSections: [{ id: "loui-week", title: "Loui's week", order: 30, component: LouiWeekSection }],
};
