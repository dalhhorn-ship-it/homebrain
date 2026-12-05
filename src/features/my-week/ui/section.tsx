// Top tab "Mijn week" (HC-48; was Meer > Mijn week, HC-40, ADR 0018; registered by loui-week/ui/index.tsx, see there): the wall's week view for the parent, read-only. Filter Loui | Edial | Allebei (saved on this device,
// ?kid= preselects), "<" "Vandaag" ">" within -4/+8 weeks, "Afdrukken (A4)". The wall link card and tick log are the Meer row "Wandscherm".
import { useEffect, useMemo, useState } from "preact/hooks";
import { PRINT_HINT } from "../print-hint";
import { api, usePoll } from "../../../ui/api";
import { ErrorNote, Loading } from "../../../ui/components";
import type { SectionProps } from "../../../ui/registry";
import { layoutFor } from "../../views/domain/views";
import { Board, weeksOf, type WeekAnswer } from "./board";
import { PhoneWeek } from "./phone-week";

const usePhone = (): boolean => {
  const [w, setW] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  useEffect(() => { const on = () => setW(window.innerWidth); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return layoutFor(w) === "phone";
};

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
  // Stable per data so PhoneWeek keeps its optimistic ticks across unrelated re-renders.
  const weeks = useMemo(() => (data ? weeksOf(data) : []), [data]);
  const [tickError, setTickError] = useState<string | null>(null);
  const first = weeks[0];
  // Remember the kids of the last answer; set in an effect, not during render (HC-40 review).
  const kidsKey = first ? first.kids.map((k) => `${k.id}:${k.name}`).join("|") : "";
  useEffect(() => { if (first) setSeen(first.kids); }, [kidsKey]);
  const kids = first?.kids ?? [];
  const picked = kids.find(match);
  const setChoice = (c: string) => { setChoiceState(c); setWeek(""); store((s) => s.setItem(KEY, c)); };
  const phone = usePhone();
  const printKid = kid === BOTH || !picked ? BOTH : picked.id;
  const printLink = first ? <a class="btn" href={`/api/app/my-week/print?kid=${encodeURIComponent(printKid)}&week=${first.week.monday}`} target="_blank" rel="noopener">Afdrukken (A4)</a> : null;
  return (
    <div>
      <ErrorNote message={tickError ?? (data ? error : null)} />
      <div class="filters" role="group" aria-label="Kind">
        {kids.map((k) => <button type="button" key={k.id} class="chip" aria-pressed={kid !== BOTH && match(k)} onClick={() => setChoice(k.id)}>{k.name}</button>)}
        {kids.length > 1 ? <button type="button" class="chip" aria-pressed={kid === BOTH} onClick={() => setChoice(BOTH)}>Allebei</button> : null}
      </div>
      <div class="form-actions" role="group" aria-label="Week">
        <button type="button" class="btn" aria-label="Vorige week" disabled={!first?.prev} onClick={() => first?.prev && setWeek(first.prev)}>&lt;</button>
        <button type="button" class="btn" onClick={() => setWeek("")}>Vandaag</button>
        <button type="button" class="btn" aria-label="Volgende week" disabled={!first?.next} onClick={() => first?.next && setWeek(first.next)}>&gt;</button>
        {first ? <span class="grow muted">Week {first.week.isoWeek} · {first.week.label}</span> : <span class="grow" />}
        {first && !phone ? printLink : null}
      </div>
      {first && !phone ? <p class="muted">{PRINT_HINT}</p> : null}
      {first ? phone ? <PhoneWeek weeks={weeks} onTick={(id, done) => api(`/views/cards/${id}/tick`, { method: "POST", body: { done } }).then(() => { setTickError(null); void reload(); return true; }, () => { setTickError("Aftikken is niet opgeslagen. Probeer het opnieuw."); return false; })} /> : <div class="board-scroll"><Board data={data!} /></div> : <Loading error={error} onRetry={reload} />}
      {first && phone ? <div class="pw-print">{printLink && <a class="pw-print-link" href={printLink.props.href} target="_blank" rel="noopener">Afdrukken (A4)</a>}<p class="muted">{PRINT_HINT}</p></div> : null}
    </div>
  );
}
