// UI contribution of uitjes: Meer, Uitjes. Renders the stored brief from the safe Markdown subset as elements (never as HTML).
import type { ComponentChildren } from "preact";
import { usePoll } from "../../../ui/api";
import { Empty, ErrorNote } from "../../../ui/components";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import { parseMarkdown, updatedLabel, type Block, type Inline } from "../domain/markdown";

const inline = (xs: Inline[]): ComponentChildren =>
  xs.map((x) => x.t === "text" ? x.v
    : x.t === "strong" ? <strong>{inline(x.c)}</strong>
    : x.t === "em" ? <em>{inline(x.c)}</em>
    : <a href={x.href} target="_blank" rel="noopener noreferrer">{inline(x.c)}</a>);

const block = (b: Block): ComponentChildren =>
  b.t === "h" ? (b.level === 1 ? <h1>{inline(b.c)}</h1> : b.level === 2 ? <h2>{inline(b.c)}</h2> : <h3>{inline(b.c)}</h3>)
  : b.t === "p" ? <p>{inline(b.c)}</p>
  : b.t === "ul" ? <ul>{b.items.map((i) => <li>{inline(i)}</li>)}</ul>
  : <ol>{b.items.map((i) => <li>{inline(i)}</li>)}</ol>;

function Uitjes(p: SectionProps) {
  const { data, error } = usePoll<{ brief: { text: string; updated_at: string } | null }>("/uitjes", p.onUnauthorized, 5 * 60_000);
  if (!data) return <div><ErrorNote message={error} /><p class="muted">Laden...</p></div>;
  if (!data.brief) return <Empty>Er is nog geen uitjesoverzicht. Zodra het dagelijkse overzicht binnen is, staat het hier.</Empty>;
  return (
    <div class="stack uitjes">
      <p class="muted">Bijgewerkt: {updatedLabel(data.brief.text, data.brief.updated_at)}</p>
      {parseMarkdown(data.brief.text).map(block)}
    </div>
  );
}

export const ui: UiContribution = {
  meerSections: [{ id: "uitjes", title: "Uitjes", order: 30, component: Uitjes }],
};
