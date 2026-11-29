// UI contribution of runs: Meer, Automatisering (list of runs) and the Overzicht warning.
import { useState } from "preact/hooks";
import { Empty, ErrorNote, Pill } from "../../../ui/components";
import { usePoll } from "../../../ui/api";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { RunView, Watch } from "../domain/runs";

const when = (iso: string) => new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const tone = (s: string) => (s === "ok" ? "clear" : s === "error" ? "caution" : "advisory");

export function RunRow({ run }: { run: RunView }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" class="grow" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="mono muted">{when(run.startedAt)}</span> {run.label} <Pill tone={tone(run.status)}>{run.statusLabel}</Pill>
      </button>
      {open ? (
        <dl class="muted">
          <dt>Gelezen</dt><dd>{run.read} mails, {run.skipped} overgeslagen</dd>
          <dt>Gemaakt</dt><dd>{run.made.dates} data, {run.made.cards} taken, {run.made.review} te controleren{run.made.created ? `, ${run.made.created} nieuw` : ""}</dd>
          <dt>Weggelaten</dt><dd>{run.dropped}</dd>
          <dt>Doorgestuurd</dt><dd>{run.sentOn} uitnodigingen, {run.heldBack} vastgehouden</dd>
          <dt>Kosten</dt><dd>{run.tokensIn} in, {run.tokensOut} uit (tokens){run.durationSeconds !== null ? `, ${run.durationSeconds} s` : ""}</dd>
          <dt>Fouten</dt><dd>{run.errors.length ? run.errors.join(", ") : "geen"}</dd>
        </dl>
      ) : null}
    </li>
  );
}

export function RunsView({ runs }: { runs: RunView[] }) {
  if (!runs.length) return <Empty>Nog geen runs. Zodra een automatisering draait, zie je het hier.</Empty>;
  return <ul class="rows card">{runs.map((r) => <RunRow key={r.id} run={r} />)}</ul>;
}

function Automatisering(p: SectionProps) {
  const { data, error } = usePoll<{ runs: RunView[] }>("/runs", p.onUnauthorized);
  return <div><ErrorNote message={error} />{data ? <RunsView runs={data.runs} /> : <p class="muted">Laden...</p>}</div>;
}

function MissedRunWarning(p: SectionProps) {
  const { data } = usePoll<Watch>("/runs/watch", p.onUnauthorized);
  return data?.warning ? <p class="error" role="alert">{data.message}</p> : null;
}

export const ui: UiContribution = {
  meerSections: [{ id: "automatisering", title: "Automatisering", order: 30, component: Automatisering }],
  tabsSections: { overzicht: [{ id: "run-watch", component: MissedRunWarning }] },
};
