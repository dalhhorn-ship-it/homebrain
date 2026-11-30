// UI contribution of the views feature: the Schoolnieuws archive as a top tab (ADR 0015).
import type { Kid } from "../../../core/model";
import { Empty, ErrorNote, Loading, SummaryCard } from "../../../ui/components";
import { usePoll } from "../../../ui/api";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { SummaryView } from "../domain/views";

export interface NewsData { kids: Kid[]; news: SummaryView[] }

export function NewsArchiveView({ data }: { data: NewsData }) {
  if (!data.news.length) return <Empty>Nog geen Schoolnieuws. Samenvattingen van schoolmail verschijnen hier.</Empty>;
  return <ul class="rows card">{data.news.map((s) => <SummaryCard key={s.id} s={s} kids={data.kids} />)}</ul>;
}

function NewsArchive(p: SectionProps) {
  const { data, error, reload } = usePoll<NewsData>("/views/news", p.onUnauthorized);
  return <div><ErrorNote message={data ? error : null} />{data ? <NewsArchiveView data={data} /> : <Loading error={error} onRetry={reload} />}</div>;
}

export const ui: UiContribution = {
  topTabs: [{ id: "schoolnieuws", label: "Schoolnieuws", order: 60, component: NewsArchive }],
};
