import type { Kid } from "../../core/model";
import type { TestView } from "../../features/views/domain/views";
import { api, usePoll } from "../api";
import { Empty, ErrorNote, KidTag, TabFrame, Tick } from "../components";
import { formatDay } from "../format";
import type { SectionProps } from "../registry";

export interface TestsData { kids: Kid[]; tests: TestView[] }

export function TestsView({ data, onTick }: { data: TestsData; onTick: (cardId: string, done: boolean) => void }) {
  if (!data.tests.length) return <TabFrame><Empty icon="✎">Geen toetsen in zicht. Zodra school een toets meldt, staat hij hier met oefenmomenten.</Empty></TabFrame>;
  return (
    <TabFrame><div class="grid cols">
      {data.tests.map((t) => (
        <section key={t.test.id} class="card">
          <h3 style={{ display: "flex", gap: "var(--space-2)", alignItems: "center", flexWrap: "wrap" }}>
            <span class="grow">{t.test.title}</span>
            <KidTag kids={data.kids} id={t.test.kidId} />
          </h3>
          <p class="muted mono">{formatDay(t.test.day)}{t.moments.length ? ` · ${t.doneCount}/${t.moments.length} geoefend` : ""}</p>
          {t.moments.length ? (
            <ul class="rows">
              {t.moments.map((m) => (
                <li key={m.id}>
                  <Tick done={m.done} label={`${m.title}${m.due ? `, ${formatDay(m.due)}` : ""}`} onToggle={() => onTick(m.id, !m.done)} />
                  <span class="grow" style={m.done ? { textDecoration: "line-through", color: "var(--ink-muted)" } : undefined}>{m.title}</span>
                  {m.due ? <span class="mono muted">{formatDay(m.due)}</span> : null}
                </li>
              ))}
            </ul>
          ) : <Empty>Nog geen oefenmomenten.</Empty>}
        </section>
      ))}
    </div></TabFrame>
  );
}

export function TestsTab(p: SectionProps) {
  const { data, error, reload } = usePoll<TestsData>("/views/tests", p.onUnauthorized);
  const tick = async (id: string, done: boolean) => { await api(`/views/cards/${id}/tick`, { method: "POST", body: { done } }).catch(() => undefined); await reload(); };
  return <div class="tab"><ErrorNote message={error} />{data ? <TestsView data={data} onTick={tick} /> : <p class="muted pad">Laden...</p>}</div>;
}
