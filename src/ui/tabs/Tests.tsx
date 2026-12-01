import type { Kid } from "../../core/model";
import type { TestView } from "../../features/views/domain/views";
import { usePoll } from "../api";
import { Empty, ErrorNote, KidTag, Loading, MailAnchor, TabFrame, kidClass } from "../components";
import { formatDay } from "../format";
import type { SectionProps } from "../registry";

export interface TestsData { kids: Kid[]; tests: TestView[] }

/** The Toetsen tab is a deadline list (HC-52): one row per test, no practice moments; those live on Taken, Mijn week and the wall. */
export function TestsView({ data }: { data: TestsData }) {
  if (!data.tests.length) return <TabFrame><Empty icon="✎">Geen toetsen in zicht. Zodra school een toets meldt, staat hij hier.</Empty></TabFrame>;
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
        <ul class="rows card">
          {g.tests.map((t) => (
            <li key={t.test.id} style={{ flexWrap: "wrap" }}>
              <span class="mono muted">{formatDay(t.test.day)}</span>
              <span class="grow test-title" style={{ fontWeight: 600 }}>{t.test.title}</span>
              <KidTag kids={data.kids} id={t.test.kidId} />
              {t.test.mail ? <MailAnchor link={t.test.mail} /> : null}
            </li>
          ))}
        </ul>
      </section>
    ))}</TabFrame>
  );
}

export function TestsTab(p: SectionProps) {
  const { data, error, reload } = usePoll<TestsData>("/views/tests", p.onUnauthorized);
  return <div class="tab"><ErrorNote message={data ? error : null} />{data ? <TestsView data={data} /> : <Loading error={error} onRetry={reload} />}</div>;
}
