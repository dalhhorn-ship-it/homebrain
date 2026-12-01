// UI contribution of runs: Meer, Automatisering (list of runs) and the Overzicht warning.
import { useState } from "preact/hooks";
import { Empty, ErrorNote, Loading, Pill } from "../../../ui/components";
import { usePoll } from "../../../ui/api";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { RunView, Watch } from "../domain/runs";

const when = (iso: string) => new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const tone = (s: string) => (s === "ok" ? "clear" : s === "error" ? "caution" : "advisory");

/** Internal codes in plain words: the default view never shows a mail id or a reason code (HC-32 criterion 46). */
const CODE_WORDS: Record<string, string> = {
  low_confidence: "onzeker", ambiguous_date: "datum onduidelijk", unknown_group: "onbekende groep", drive_source: "uit Drive-map",
  unresolved_date: "datum niet te bepalen", review_failed: "controle mislukt", parse_failed: "niet te lezen", invalid: "ongeldig",
};
const CODE = /\b[a-z]+(?:_[a-z]+)+\b/g;
export const plain = (t: string): string => t.replace(/\s*\(([a-z]+(?:_[a-z]+)+)\)/g, (_, c: string) => (CODE_WORDS[c] ? ` (${CODE_WORDS[c]})` : "")).replace(CODE, (c) => CODE_WORDS[c] ?? "onbekend").replace(/\bfx-[\w-]+/g, "").replace(/\s+/g, " ").trim();
/** A stored error reason may still be `<mail id>:<code>` (older data): say it in words. */
export const plainError = (e: string): string => { const code = /^[^\s:]+:([a-z0-9_]{1,40})$/.exec(e)?.[1]; return plain(code ? CODE_WORDS[code] ?? "Onbekende fout" : e); };

export function RunRow({ run }: { run: RunView }) {
  const [open, setOpen] = useState(run.expandedByDefault);
  const [tech, setTech] = useState(false);
  const panel = `run-${run.id}`;
  return (
    <li class="run-row">
      <button type="button" class="run-btn grow" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <span class="mono muted">{when(run.startedAt)}</span> {run.label} <Pill tone={tone(run.status)}>{run.statusLabel}</Pill>
      </button>
      <dl id={panel} class="muted run-report" hidden={!open}>
        <dt>Gelezen</dt><dd>{run.read} mails, {run.skipped} overgeslagen{run.senders.length ? ` (${run.senders.map((x) => `${x.sender}: ${x.count}`).join(", ")})` : ""}</dd>
        <dt>Gemaakt</dt>
        <dd>{run.made.dates} data, {run.made.cards} taken, {run.made.review} te controleren{run.made.created ? `, ${run.made.created} nieuw` : ""}{run.made.possibleDuplicates ? `, ${run.made.possibleDuplicates === 1 ? "1 mogelijke dubbeling" : `${run.made.possibleDuplicates} mogelijke dubbelingen`}` : ""}
          <ul>{run.items.map((i, k) => <li key={k}>{plain(i.title)}{tech && i.source ? <span class="mono muted"> mail {i.source}</span> : null}</li>)}</ul></dd>
        <dt>Weggelaten</dt><dd>{run.dropSplit.past} verleden, {run.dropSplit.boilerplate} standaardtekst{run.skippedBySetting ? `, ${run.skippedBySetting} overgeslagen door instelling` : ""}</dd>
        <dt>Doorgestuurd</dt><dd>{run.sentOn} uitnodigingen; tegengehouden door budget: {run.heldBackActive ? run.heldBack : "nog niet actief"}</dd>
        <dt>Kosten</dt><dd>{run.tokensIn} in, {run.tokensOut} uit (tokens){run.durationSeconds !== null ? `, ${run.durationSeconds} s` : ""}</dd>
        <dt>Fouten</dt><dd>{run.errorReasons.length ? run.errorReasons.map(plainError).join(" ") : "geen"}{tech && run.errors.length ? <span class="mono muted"> {run.errors.join(", ")}</span> : null}</dd>
      </dl>
      <div class="run-tech" hidden={!open}>
        <button type="button" class="btn" aria-pressed={tech} onClick={() => setTech(!tech)}>{tech ? "Technische details verbergen" : "Technische details tonen"}</button>
      </div>
    </li>
  );
}

export function RunsView({ runs }: { runs: RunView[] }) {
  if (!runs.length) return <Empty>Nog geen runs. Zodra een automatisering draait, zie je het hier.</Empty>;
  return <ul class="rows card">{runs.map((r) => <RunRow key={r.id} run={r} />)}</ul>;
}

function Automatisering(p: SectionProps) {
  const { data, error, reload } = usePoll<{ runs: RunView[] }>("/runs", p.onUnauthorized);
  return <div><ErrorNote message={data ? error : null} />{data ? <RunsView runs={data.runs} /> : <Loading error={error} onRetry={reload} />}</div>;
}

function MissedRunWarning(p: SectionProps) {
  const { data } = usePoll<Watch>("/runs/watch", p.onUnauthorized);
  return data?.warning ? <p class="error" role="alert">{data.message}</p> : null;
}

export const ui: UiContribution = {
  meerSections: [{ id: "automatisering", title: "Automatisering", order: 30, component: Automatisering }],
  tabsSections: { overzicht: [{ id: "run-watch", component: MissedRunWarning }] },
};
