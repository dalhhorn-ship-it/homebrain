// Shell chrome (HC-24): tab nav, date-range switcher and the quick-jump dialog. No sidebar, no page title.
import { useEffect, useRef, useState } from "preact/hooks";
import type { CardView, DateView } from "../features/views/domain/views";
import { usePoll } from "./api";
import { useBackLayer } from "./history";
import { Empty } from "./components";
import { formatDay } from "./format";
import { TABS, type TabId } from "./registry";
import { MIN_QUERY, searchItems, type SearchHit } from "./search";

export function TabNav({ tab, bottom, onTab }: { tab: TabId; bottom: boolean; onTab: (t: TabId) => void }) {
  return (
    <nav class="nav" aria-label="Hoofdmenu" data-tabbar={bottom ? "bottom" : "top"}>
      {TABS.map((t) => (
        <button type="button" key={t.id} aria-current={t.id === tab ? "page" : undefined} onClick={() => onTab(t.id)}>{t.label}</button>
      ))}
    </nav>
  );
}

export function RangeSwitcher({ label, onStep, onToday }: { label: string; onStep: (n: number) => void; onToday: () => void }) {
  return (
    <div class="range" role="group" aria-label="Periode" data-slot="range">
      <button type="button" class="icon-btn" aria-label="Vorige" onClick={() => onStep(-1)}>{"‹"}</button>
      <button type="button" class="range-label mono" title="Naar vandaag" onClick={onToday}>{label}</button>
      <button type="button" class="icon-btn" aria-label="Volgende" onClick={() => onStep(1)}>{"›"}</button>
    </div>
  );
}

const HIT_LABEL: Record<SearchHit["kind"], string> = { datum: "Datum", taak: "Taak" };

/** Pure view of the dialog (testable without hooks): results list or the empty line. */
export function SearchResults({ query, hits, active, onPick }: { query: string; hits: SearchHit[]; active: number; onPick: (h: SearchHit) => void }) {
  if (query.trim().length < MIN_QUERY) return <p class="muted pad">Typ minstens {MIN_QUERY} tekens.</p>;
  if (!hits.length) return <Empty icon="⌕">Niets gevonden</Empty>;
  return (
    <ul class="rows" role="listbox" aria-label="Resultaten">
      {hits.map((h, i) => (
        <li key={`${h.kind}-${h.id}`} role="option" aria-selected={i === active}>
          <button type="button" class="hit" onClick={() => onPick(h)}>
            <span class="grow">{h.title}</span>
            {h.kind === "datum" ? <span class="mono muted">{formatDay(h.day)}</span> : null}
            <span class="pill">{HIT_LABEL[h.kind]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Quick-jump over the dates and tasks the views endpoints already serve. Esc closes; focus returns to the opener. */
export function SearchDialog({ onClose, onPick, onUnauthorized }: { onClose: () => void; onPick: (h: SearchHit) => void; onUnauthorized?: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const cal = usePoll<{ dates: DateView[] }>("/views/calendar", onUnauthorized);
  const tasks = usePoll<{ cards: CardView[] }>("/views/tasks", onUnauthorized);
  useBackLayer(true, onClose); // browser Back closes the dialog before the app is left
  useEffect(() => {
    const prev = typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null);
    input.current?.focus();
    return () => prev?.focus?.();
  }, []);
  const hits = searchItems(query, cal.data?.dates ?? [], tasks.data?.cards ?? []);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(active + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
    else if (e.key === "Enter" && hits[active]) { e.preventDefault(); onPick(hits[active]!); }
  };
  return (
    <div class="sheet-back top" onClick={onClose}>
      <div class="sheet search" role="dialog" aria-modal="true" aria-label="Zoeken" onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <input ref={input} type="search" class="search-input" aria-label="Zoek datums en taken" placeholder="Zoek datums en taken" autoFocus={true} value={query}
          onInput={(e) => { setQuery((e.currentTarget as HTMLInputElement).value); setActive(0); }} />
        <SearchResults query={query} hits={hits} active={active} onPick={onPick} />
      </div>
    </div>
  );
}
