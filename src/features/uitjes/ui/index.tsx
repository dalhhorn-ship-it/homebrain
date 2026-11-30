// UI contribution of uitjes: the "Things to do" top tab. Renders the stored brief from the safe Markdown subset as elements (never as HTML);
// list items become idea cards with a "Bron" link and "+ Agenda" (HC-35, ADR 0015).
import type { ComponentChildren } from "preact";
import { usePoll } from "../../../ui/api";
import { Empty, Loading } from "../../../ui/components";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import { formatDay } from "../../../ui/format";
import { systemClock, todayLocal } from "../../../platform/clock";
import { ideasOf, prefillOf, type Idea, type Segment } from "../domain/ideas";
import { parseMarkdown, updatedLabel, type Block, type Inline } from "../domain/markdown";

const inline = (xs: Inline[]): ComponentChildren =>
  xs.map((x) => x.t === "text" ? x.v
    : x.t === "strong" ? <strong>{inline(x.c)}</strong>
    : x.t === "em" ? <em>{inline(x.c)}</em>
    : <a href={x.href} target="_blank" rel="noopener noreferrer">{inline(x.c)}</a>);

const block = (b: Block): ComponentChildren =>
  b.t === "h" ? (b.level <= 2 ? <h2>{inline(b.c)}</h2> : <h3>{inline(b.c)}</h3>)
  : b.t === "p" ? <p>{inline(b.c)}</p>
  : b.t === "ul" ? <ul>{b.items.map((i) => <li>{inline(i)}</li>)}</ul>
  : <ol>{b.items.map((i) => <li>{inline(i)}</li>)}</ol>;

/** One idea: the item as written, its date when it states one, a "Bron" link or an explicit "geen link", and "+ Agenda". */
export function IdeaCard({ idea, onPlan }: { idea: Idea; onPlan?: SectionProps["onPlan"] }) {
  return (
    <li class="idea card" data-idea="">
      <div class="grow">
        <span class="idea-text">{inline(idea.inline)}</span>
        <span class="idea-meta">
          {idea.date ? <span class="mono" data-idea-date="">{formatDay(idea.date)}</span> : null}
          {idea.href ? <a class="source" href={idea.href} target="_blank" rel="noopener noreferrer">Bron</a> : <span class="muted" data-no-link="">geen link</span>}
        </span>
      </div>
      {onPlan ? <button type="button" class="btn slim" onClick={() => onPlan(prefillOf(idea))}>+ Agenda</button> : null}
    </li>
  );
}

/** Headings and paragraphs as before; consecutive list items form one list of idea cards. */
export function BriefView({ text, today, onPlan }: { text: string; today: string; onPlan?: SectionProps["onPlan"] }) {
  const out: ComponentChildren[] = [];
  let run: Idea[] = [];
  const flush = () => { if (run.length) out.push(<ul class="rows ideas">{run.map((i, n) => <IdeaCard key={n} idea={i} onPlan={onPlan} />)}</ul>); run = []; };
  for (const s of ideasOf(parseMarkdown(text), today) as Segment[]) {
    if (s.t === "idea") run.push(s.idea);
    else { flush(); out.push(block(s.block)); }
  }
  flush();
  return <>{out}</>;
}

function Uitjes(p: SectionProps) {
  const { data, error, reload } = usePoll<{ brief: { text: string; updated_at: string } | null }>("/uitjes", p.onUnauthorized, 5 * 60_000);
  if (!data) return <div><Loading error={error} onRetry={reload} /></div>;
  if (!data.brief) return <Empty>Er is nog geen uitjesoverzicht. Zodra het dagelijkse overzicht binnen is, staat het hier.</Empty>;
  return (
    <div class="stack uitjes">
      <p class="muted">Bijgewerkt: {updatedLabel(data.brief.text, data.brief.updated_at)}</p>
      <BriefView text={data.brief.text} today={todayLocal(systemClock)} onPlan={p.onPlan} />
    </div>
  );
}

export const ui: UiContribution = {
  topTabs: [{ id: "uitjes", label: "Things to do", order: 70, component: Uitjes }],
};
