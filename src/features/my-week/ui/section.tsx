// Meer > "Mijn week" (HC-40, ADR 0018; registered by loui-week/ui/index.tsx, see there): the wall's week view for the parent, read-only. Filter Loui | Edial | Allebei (saved on this device,
// ?kid= preselects), "<" "Vandaag" ">" within -4/+8 weeks, "Afdrukken (A4)", then the wall link card and the tick log (moved here from "Wandscherm").
import { useEffect, useState } from "preact/hooks";
import { usePoll } from "../../../ui/api";
import { ErrorNote, Loading } from "../../../ui/components";
import type { SectionProps } from "../../../ui/registry";
import { WallSection } from "../../wall/ui";
import { Board, weeksOf, type WeekAnswer } from "./board";

const KEY = "app.myweek.kid";
const BOTH = "both";
const store = (f: (s: Storage) => string | null | void): string | null => { try { return (f(localStorage) as string | null) ?? null; } catch { return null; } };
const initialChoice = (): string => {
  const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("kid") : null;
  return q || store((s) => s.getItem(KEY)) || BOTH;
};

export function MyWeekSection(p: SectionProps) {
  const [choice, setChoiceState] = useState(initialChoice);
  const [week, setWeek] = useState("");
  const [seen, setSeen] = useState<{ id: string; name: string }[] | null>(null);
  const match = (k: { id: string; name: string }) => k.id === choice || k.name.toLowerCase() === choice.toLowerCase();
  // A saved or linked kid that is not in the data (any more) means Allebei.
  const kid = choice === BOTH ? BOTH : seen && !seen.some(match) ? BOTH : choice;
  const q = `?kid=${encodeURIComponent(kid)}${week ? `&week=${week}` : ""}`;
  const { data, error, reload } = usePoll<WeekAnswer>(`/my-week/week${q}`, p.onUnauthorized);
  const weeks = data ? weeksOf(data) : [];
  const first = weeks[0];
  // Remember the kids of the last answer; set in an effect, not during render (HC-40 review).
  const kidsKey = first ? first.kids.map((k) => `${k.id}:${k.name}`).join("|") : "";
  useEffect(() => { if (first) setSeen(first.kids); }, [kidsKey]);
  const kids = first?.kids ?? [];
  const picked = kids.find(match);
  const setChoice = (c: string) => { setChoiceState(c); setWeek(""); store((s) => s.setItem(KEY, c)); };
  const printKid = kid === BOTH || !picked ? BOTH : picked.id;
  return (
    <div>
      <ErrorNote message={data ? error : null} />
      <div class="filters" role="group" aria-label="Kind">
        {kids.map((k) => <button type="button" key={k.id} class="chip" aria-pressed={kid !== BOTH && match(k)} onClick={() => setChoice(k.id)}>{k.name}</button>)}
        {kids.length > 1 ? <button type="button" class="chip" aria-pressed={kid === BOTH} onClick={() => setChoice(BOTH)}>Allebei</button> : null}
      </div>
      <div class="form-actions" role="group" aria-label="Week">
        <button type="button" class="btn" aria-label="Vorige week" disabled={!first?.prev} onClick={() => first?.prev && setWeek(first.prev)}>&lt;</button>
        <button type="button" class="btn" onClick={() => setWeek("")}>Vandaag</button>
        <button type="button" class="btn" aria-label="Volgende week" disabled={!first?.next} onClick={() => first?.next && setWeek(first.next)}>&gt;</button>
        {first ? <span class="grow muted">Week {first.week.isoWeek} · {first.week.label}</span> : <span class="grow" />}
        {first ? <a class="btn" href={`/api/app/my-week/print?kid=${encodeURIComponent(printKid)}&week=${first.week.monday}`} target="_blank" rel="noopener">Afdrukken (A4)</a> : null}
      </div>
      {first ? <div class="board-scroll"><Board data={data!} /></div> : <Loading error={error} onRetry={reload} />}
      <h3 class="headline" style={{ margin: "var(--space-4) 0 var(--space-2)" }}>Wandscherm</h3>
      <WallSection {...p} />
    </div>
  );
}
