// Shell chrome (HC-24): tab nav, phone menu, date-range switcher and the quick-jump dialog. No sidebar, no page title.
import { useEffect, useRef, useState } from "preact/hooks";
import type { CardView, DateView } from "../features/views/domain/views";
import { usePoll } from "./api";
import { useBackLayer } from "./history";
import { Empty } from "./components";
import { formatDay } from "./format";
import type { TabId, TopTab } from "./registry";
import { MIN_QUERY, searchItems, type SearchHit } from "./search";

/** Tablet and laptop: every top tab. Below 1024 px the nav is its own full-width row under the top bar (CSS); it may still scroll
 *  within itself (edge fade shows which side has more), but the page never does. The current tab is scrolled into view. */
export function TabNav({ tabs, tab, onTab }: { tabs: TopTab[]; tab: TabId; onTab: (t: TabId) => void }) {
  const nav = useRef<HTMLElement>(null);
  const fade = () => {
    const el = nav.current;
    if (!el) return;
    el.setAttribute("data-fade-start", String(el.scrollLeft > 1));
    el.setAttribute("data-fade-end", String(el.scrollLeft + el.clientWidth < el.scrollWidth - 1));
  };
  useEffect(() => { // own scroll only (scrollIntoView could move the locked page): bring the current tab fully into the nav
    const el = nav.current;
    const cur = el?.querySelector<HTMLElement>('button[aria-current="page"]');
    if (el && cur) {
      if (cur.offsetLeft < el.scrollLeft) el.scrollLeft = cur.offsetLeft;
      else if (cur.offsetLeft + cur.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = cur.offsetLeft + cur.offsetWidth - el.clientWidth;
    }
    fade();
  }, [tab]);
  useEffect(() => {
    window.addEventListener("resize", fade);
    return () => window.removeEventListener("resize", fade);
  }, []);
  return (
    <nav class="nav" aria-label="Hoofdmenu" data-tabbar="top" ref={nav} onScroll={fade}>
      {tabs.map((t) => (
        <button type="button" key={t.id} aria-current={t.id === tab ? "page" : undefined} onClick={() => onTab(t.id)}>{t.label}</button>
      ))}
    </nav>
  );
}

const ROWS = "button[data-row]";

/** The open panel of the phone menu (pure, so it can be checked without hooks): one 44 px row per destination, the current one marked. */
export function PhoneMenuPanel({ tabs, tab, onPick, onClose, panelRef }: { tabs: TopTab[]; tab: TabId; onPick: (t: TabId) => void; onClose: () => void; panelRef?: { current: HTMLElement | null } }) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab") return;
    const rows = Array.from((e.currentTarget as HTMLElement | null)?.querySelectorAll?.<HTMLElement>(ROWS) ?? []);
    if (!rows.length) return;
    const first = rows[0]!, last = rows[rows.length - 1]!;
    const active = typeof document === "undefined" ? null : document.activeElement;
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div class="phone-menu-back" data-menu="backdrop" onClick={onClose}>
      <nav class="phone-menu" id="phone-menu-panel" aria-label="Hoofdmenu" data-menu="panel" ref={panelRef as never} onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
        {tabs.map((t) => (
          <button type="button" key={t.id} data-row="" aria-current={t.id === tab ? "page" : undefined} onClick={() => onPick(t.id)}>{t.label}</button>
        ))}
      </nav>
    </div>
  );
}

/** Phone (ADR 0015): replaces the bottom tab bar. One fixed 44 px "Menu" button, bottom-left, showing the current section; it opens
 *  a panel with all destinations. Escape, a tap outside and Back close it; focus goes into the panel and returns to the button. */
export function PhoneMenu({ tabs, tab, onTab }: { tabs: TopTab[]; tab: TabId; onTab: (t: TabId) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement | null>(null);
  const close = () => { setOpen(false); button.current?.focus?.(); };
  useBackLayer(open, close); // Back closes the menu without navigating
  useEffect(() => {
    if (!open) return;
    const rows = Array.from(panel.current?.querySelectorAll?.<HTMLElement>(ROWS) ?? []);
    (rows.find((r) => r.getAttribute("aria-current") === "page") ?? rows[0])?.focus?.();
  }, [open]);
  useEffect(() => { // Escape closes from anywhere while open (focus may have left the panel)
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  useEffect(() => { // a tap anywhere outside the panel and the Menu button (the page itself too) closes the menu
    if (!open) return;
    const away = (e: Event) => {
      const t = e.target as Node | null;
      if (t && (panel.current?.contains?.(t) || button.current?.contains?.(t))) return;
      close();
    };
    document.addEventListener("click", away);
    return () => document.removeEventListener("click", away);
  }, [open]);
  const label =tabs.find((t) => t.id === tab)?.label ?? "";
  return (
    <>
      <button type="button" ref={button} class="phone-menu-btn" data-menu="button" aria-label="Menu" aria-expanded={open} aria-controls="phone-menu-panel" onClick={() => (open ? close() : setOpen(true))}>
        <span class="burger" aria-hidden="true">{"☰"}</span><span>Menu</span><span class="muted" data-menu="current">{label}</span>
      </button>
      {open ? <PhoneMenuPanel tabs={tabs} tab={tab} panelRef={panel} onClose={close} onPick={(t) => { close(); onTab(t); }} /> : null}
    </>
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
