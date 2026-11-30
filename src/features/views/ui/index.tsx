// UI contribution of the views feature: the Schoolnieuws archive in the "Meer" tab.
import type { Kid } from "../../../core/model";
import { Empty, ErrorNote, SummaryCard } from "../../../ui/components";
import { usePoll } from "../../../ui/api";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { SummaryView } from "../domain/views";

export interface NewsData { kids: Kid[]; news: SummaryView[] }

export function NewsArchiveView({ data }: { data: NewsData }) {
  if (!data.news.length) return <Empty>Nog geen Schoolnieuws. Samenvattingen van schoolmail verschijnen hier.</Empty>;
  return <ul class="rows card">{data.news.map((s) => <SummaryCard key={s.id} s={s} kids={data.kids} />)}</ul>;
}

function NewsArchive(p: SectionProps) {
  const { data, error } = usePoll<NewsData>("/views/news", p.onUnauthorized);
  return <div><ErrorNote message={error} />{data ? <NewsArchiveView data={data} /> : <p class="muted">Laden...</p>}</div>;
}

export const ui: UiContribution = {
  meerSections: [{ id: "schoolnieuws", title: "Schoolnieuws", order: 20, component: NewsArchive }],
};
