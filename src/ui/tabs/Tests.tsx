import type { Kid } from "../../core/model";
import type { TestView } from "../../features/views/domain/views";
import { useRef, useState } from "preact/hooks";
import { api, newestPerKey, usePoll } from "../api";
import { Empty, ErrorNote, KidTag, Loading, MailAnchor, TabFrame, Tick, kidClass } from "../components";
import { formatDay } from "../format";
import type { SectionProps } from "../registry";

export interface TestsData { kids: Kid[]; tests: TestView[] }

export function TestsView({ data, onTick }: { data: TestsData; onTick: (cardId: string, done: boolean) => void }) {
  if (!data.tests.length) return <TabFrame><Empty icon="✎">Geen toetsen in zicht. Zodra school een toets meldt, staat hij hier met oefenmomenten.</Empty></TabFrame>;
  const groups = [...data.kids.map((k) => ({ key: k.id, name: k.name, kidId: k.id as string | null })), { key: "none", name: "Onbekend kind", kidId: null as string | null }]
    .map((g) => ({ ...g, tests: data.tests.filter((t) => (g.kidId === null ? !t.test.kidId || !data.kids.some((k) => k.id === t.test.kidId) : t.test.kidId === g.kidId)) }))
    .filter((g) => g.tests.length); // tests arrive in date order and keep it inside each group
  return (
    <TabFrame>{groups.map((g) => (
      <section key={g.key} class="test-group" aria-label={g.name}>
        <h2 style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          {g.kidId ? <span class={`dot ${kidClass(data.kids, g.kidId)}`} aria-hidden="true" /> : null}{g.name}
        </h2>
        {g.kidId === null ? <p class="muted">Kies bij elke toets een kind (via Controleren).</p> : null}
        <div class="grid cols">
          {g.tests.map((t) => (
            <section key={t.test.id} class="card">
              <div class="test-title" style={{ display: "flex", gap: "var(--space-2)", alignItems: "center", flexWrap: "wrap", fontWeight: 600 }}>
                <span class="grow">{t.test.title}</span>
                <KidTag kids={data.kids} id={t.test.kidId} />
              </div>
              <p class="muted mono">{formatDay(t.test.day)}{t.moments.length ? ` · ${t.doneCount}/${t.moments.length} geoefend` : ""}</p>
              {t.test.mail ? <p><MailAnchor link={t.test.mail} /></p> : null}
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
        </div>
      </section>
    ))}</TabFrame>
  );
}

/** What a tick shows before the server has answered: the new state on the moment, per practise moment. */
export function withTicks(data: TestsData, ticks: Record<string, boolean>): TestsData {
  if (!Object.keys(ticks).length) return data;
  return { ...data, tests: data.tests.map((t) => {
    const moments = t.moments.map((m) => (m.id in ticks ? { ...m, done: ticks[m.id]! } : m));
    return { ...t, moments, doneCount: moments.filter((m) => m.done).length };
  }) };
}

export function TestsTab(p: SectionProps) {
  const { data, error, reload } = usePoll<TestsData>("/views/tests", p.onUnauthorized);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const own = useRef(newestPerKey()); // the newest tap per card: an older tap's answer must not drop a newer tap's shown state
  const settle = (id: string, n: number) => { if (own.current.isNewest(id, n)) setTicks((t) => { const { [id]: _gone, ...rest } = t; return rest; }); };
  const tick = async (id: string, done: boolean) => {
    const n = own.current.take(id);
    setTicks((t) => ({ ...t, [id]: done })); // shown at once; reverted below when saving fails
    const ok = await api(`/views/cards/${id}/tick`, { method: "POST", body: { done } }).then(() => true, () => false);
    if (!ok) { settle(id, n); p.onNotice?.("Dat lukte niet. Het vinkje is teruggezet."); }
    await reload();
    settle(id, n);
  };
  return <div class="tab"><ErrorNote message={data ? error : null} />{data ? <TestsView data={withTicks(data, ticks)} onTick={tick} /> : <Loading error={error} onRetry={reload} />}</div>;
}
