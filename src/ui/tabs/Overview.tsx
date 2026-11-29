import type { Kid } from "../../core/model";
import type { Overview } from "../../features/views/domain/views";
import { CardItem, DateItem, Empty, ErrorNote, Pill, Section } from "../components";
import { formatDay } from "../format";
import { usePoll } from "../api";
import type { SectionProps } from "../registry";

export type OverviewData = Overview & { kids: Kid[] };

export function OverviewView({ data, onOpenReview }: { data: OverviewData; onOpenReview?: () => void }) {
  const { kids, me } = data;
  return (
    <div>
      <p class="muted" style={{ marginBottom: "var(--space-3)" }}>Deze week en volgende week: {formatDay(data.range.from)} tot en met {formatDay(data.range.to)}</p>
      {data.reviewCount > 0 ? (
        <button type="button" class="btn" style={{ marginBottom: "var(--space-4)" }} onClick={onOpenReview}>
          <Pill tone="caution">{data.reviewCount}</Pill> {data.reviewCount === 1 ? "voorstel wacht op jouw check" : "voorstellen wachten op jouw check"}
        </button>
      ) : null}
      <div class="grid cols">
        <Section title="Agenda">
          {data.dates.length ? <ul class="rows card">{data.dates.map((d) => <DateItem key={d.id} date={d} kids={kids} />)}</ul>
            : <Empty>Geen afspraken deze twee weken. Nieuwe schoolmail verschijnt hier.</Empty>}
        </Section>
        <div>
          <Section title="Mijn taken">
            {data.myCards.length ? <ul class="rows card">{data.myCards.map((c) => <CardItem key={c.id} card={c} kids={kids} me={me} />)}</ul>
              : <Empty>Je hebt niets open staan.</Empty>}
          </Section>
          <Section title="Nog zonder eigenaar">
            {data.unassigned.length ? <ul class="rows card">{data.unassigned.map((c) => <CardItem key={c.id} card={c} kids={kids} me={me} />)}</ul>
              : <Empty>Alles heeft een eigenaar.</Empty>}
          </Section>
          <Section title="Nieuw uit Schoolnieuws">
            {data.news.length ? <ul class="rows card">{data.news.map((s) => <li key={s.id}><span class="grow">{s.text}{s.groupName ? <span class="muted"> ({s.groupName})</span> : null}</span></li>)}</ul>
              : <Empty>Geen nieuwe samenvattingen. Schoolnieuws verschijnt hier zodra het binnenkomt.</Empty>}
          </Section>
        </div>
      </div>
    </div>
  );
}

export function OverviewTab(p: SectionProps & { onOpenReview?: () => void }) {
  const { data, error } = usePoll<OverviewData>("/views/overview", p.onUnauthorized);
  return <div><ErrorNote message={error} />{data ? <OverviewView data={data} onOpenReview={p.onOpenReview} /> : <p class="muted">Laden...</p>}</div>;
}
