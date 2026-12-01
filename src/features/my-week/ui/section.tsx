// Top tab "Mijn week" (HC-48; was Meer > Mijn week, HC-40, ADR 0018; registered by loui-week/ui/index.tsx, see there): the wall's week view for the parent, read-only. Filter Loui | Edial | Allebei (saved on this device,
// ?kid= preselects), "<" "Vandaag" ">" within -4/+8 weeks, "Afdrukken (A4)". The wall link card and tick log are the Meer row "Wandscherm".
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { PRINT_HINT } from "../print-hint";
import { usePoll } from "../../../ui/api";
import { ErrorNote, Loading } from "../../../ui/components";
import type { SectionProps } from "../../../ui/registry";
import { onThemeChange, readTheme, setTheme, THEME_CHOICES, type ThemeChoice } from "../../../ui/theme";
import { Board, weeksOf, type WeekAnswer } from "./board";

const KEY = "app.myweek.kid";
const BOTH = "both";
const KIDCLS = ["kid-a", "kid-b"];
const svg = (d: string) => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>;
/** Monitor, sun, moon (16px, decorative: the button carries aria-label). */
const ICONS: Record<ThemeChoice, ComponentChildren> = {
  system: svg("M2 3h12v8H2zM6 14h4M8 11v3"),
  light: svg("M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3 3l1.1 1.1M11.9 11.9L13 13M13 3l-1.1 1.1M4.1 11.9L3 13"),
  dark: svg("M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"),
};
const store = (f: (s: Storage) => string | null | void): string | null => { try { return (f(localStorage) as string | null) ?? null; } catch { return null; } };
const initialChoice = (): string => {
  const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("kid") : null;
  return q || store((s) => s.getItem(KEY)) || BOTH;
};

export function MyWeekSection(p: SectionProps) {
  const [choice, setChoiceState] = useState(initialChoice);
  const [theme, setThemeState] = useState<ThemeChoice>(readTheme);
  useEffect(() => onThemeChange(setThemeState), []); // same setting as Meer > Instellingen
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
      <div class="week-bar">
        <div class="filters" role="group" aria-label="Kind">
          {kids.length > 1 ? <button type="button" class="chip" aria-pressed={kid === BOTH} onClick={() => setChoice(BOTH)}>Allebei</button> : null}
          {kids.map((k, i) => <button type="button" key={k.id} class={`chip ${KIDCLS[i] ?? ""}`} aria-pressed={kid !== BOTH && match(k)} onClick={() => setChoice(k.id)}>{k.name}</button>)}
        </div>
        <div class="nav-group" role="group" aria-label="Week">
          <button type="button" class="btn sq" aria-label="Vorige week" disabled={!first?.prev} onClick={() => first?.prev && setWeek(first.prev)}>&lt;</button>
          <button type="button" class="btn" onClick={() => setWeek("")}>Vandaag</button>
          <button type="button" class="btn sq" aria-label="Volgende week" disabled={!first?.next} onClick={() => first?.next && setWeek(first.next)}>&gt;</button>
        </div>
        {first ? <span class="week-label" title={`Week ${first.week.isoWeek} · ${first.week.label}`}>Week {first.week.isoWeek} · {first.week.label}</span> : <span class="week-label" />}
        <div class="seg" role="group" aria-label="Thema">
          {THEME_CHOICES.map((t) => (
            <button type="button" key={t.id} aria-label={t.label} title={t.label} aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>
              {ICONS[t.id]}<span class="lbl">{t.label}</span>
            </button>
          ))}
        </div>
        {first ? <a class="btn" href={`/api/app/my-week/print?kid=${encodeURIComponent(printKid)}&week=${first.week.monday}`} target="_blank" rel="noopener" title={PRINT_HINT} aria-label="Afdrukken (A4)">Afdrukken (A4)</a> : null}
      </div>
      {first ? <div class="board-scroll"><Board data={data!} /></div> : <Loading error={error} onRetry={reload} />}
    </div>
  );
}
