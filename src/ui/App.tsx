// App shell (HC-24): session gate, one top bar (tabs, range switcher, search, "+ Plan"), locked panes; on phone the "Menu" button replaces the tabs (ADR 0015).
import { useEffect, useRef, useState } from "preact/hooks";
import { layoutFor, type Layout } from "../features/views/domain/views";
import { api, forgetSession, Forbidden, Unauthorized } from "./api";
import { createRetry, type Retry } from "./retry";
import { calendarLabel, overviewRange, rangeLabel, stepAnchor, type CalMode } from "./range";
import { RangeSwitcher, SearchDialog, SettingsGear, SETTINGS_TAB, TabNav, usePhoneMenu } from "./chrome";
import { onThemeChange, readTheme, watchTheme, type ThemeChoice } from "./theme";
import { Empty, NoConnection, ScreenTitle, TabFrame } from "./components";
import { CAL_MODE_KEY, readPref, TASKS_VIEW_KEY, writePref } from "./prefs";
import { clearHash } from "./history";
import { openerOf, Sheet } from "./sheet";
import { ToastHost, useToast, type Notify } from "./toast";
import type { SearchHit } from "./search";
import { systemClock, todayLocal } from "../platform/clock";
import { buildRegistry, type PlanPrefill, type TabId, type UiRegistry } from "./registry";
import { CalendarTab } from "./tabs/Calendar";
import { MoreView } from "./tabs/More";
import { SettingsPage } from "./tabs/Settings";
import { OverviewTab } from "./tabs/Overview";
import { TasksTab, type TasksViewMode } from "./tabs/Tasks";
import { TestsTab } from "./tabs/Tests";

export function useLayout(): Layout {
  const [w, setW] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return layoutFor(w);
}

const isLocal = () => typeof location !== "undefined" && (location.hostname === "localhost" || location.hostname === "127.0.0.1");

export function LoginScreen() {
  const local = isLocal();
  return (
    <main class="main login">
      <h1 class="title">Parent OS</h1>
      <p class="muted" style={{ margin: "var(--space-3) 0 var(--space-5)" }}>Log in om het weekoverzicht van het gezin te zien.</p>
      <a class="plan" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }} href={local ? "/auth/login" : "/"}>Inloggen</a>
      {local ? <p style={{ marginTop: "var(--space-4)" }}><a href="/auth/dev-login">Demo-account (alleen lokaal)</a></p> : null}
    </main>
  );
}

export function NoAccess({ onOtherAccount }: { onOtherAccount: () => void }) {
  return (
    <main class="main login">
      <h1 class="title">Geen toegang</h1>
      <p class="muted" style={{ margin: "var(--space-3) 0 var(--space-5)" }}>Dit account heeft geen toegang tot Parent OS. Log in met een ander account.</p>
      <button type="button" class="plan" onClick={onOtherAccount}>Inloggen met een ander account</button>
    </main>
  );
}

export function PlanSheet({ registry, onClose, date, opener, onNotice, prefill }: { registry: UiRegistry; onClose: () => void; date?: string; opener?: HTMLElement | null; onNotice?: Notify; prefill?: PlanPrefill }) {
  const Custom = registry.plan;
  return (
    <Sheet label="Plan" onClose={onClose} opener={opener}>
      {(close) => Custom ? <Custom date={date} prefill={prefill} onClose={close} onNotice={onNotice} /> : (
        <>
          <Empty>Plannen komt eraan: hier kun je straks iets inplannen of laten voorbereiden.</Empty>
          <button type="button" class="btn" style={{ marginTop: "var(--space-3)" }} onClick={close}>Sluiten</button>
        </>
      )}
    </Sheet>
  );
}

export function Shell({ me, registry, onUnauthorized, onLogout, layout }: { me: string; registry: UiRegistry; onUnauthorized: () => void; onLogout: () => void; layout: Layout }) {
  // "/#meer" and "/#mijn-week" (the back link of the printable week) open on that tab
  // "?tab=meer&section=instellingen" (the old Meer link) and "?tab=instellingen" open Instellingen (HC-62)
  const [tab, setTab] = useState<TabId>(() => (typeof location !== "undefined" && /[?&]tab=instellingen(&|$)|[?&]tab=meer(&.*)?&section=instellingen(&|$)/.test(location.search ?? "") ? SETTINGS_TAB : typeof location !== "undefined" && location.hash === "#meer" ? "meer" : typeof location !== "undefined" && location.hash === "#mijn-week" ? "mijn-week" : "overzicht"));
  useEffect(() => { if (tab !== "overzicht") clearHash(); }, []); // handled: a reload opens on the start screen again
  const [theme, setThemeChoice] = useState<ThemeChoice>(readTheme);
  useEffect(() => onThemeChange(setThemeChoice), []);
  useEffect(() => watchTheme(theme), [theme]); // HC-50: the stored choice applies on mount and on every change
  const [planOpen, setPlanOpen] = useState(false);
  const [planDate, setPlanDate] = useState<string | undefined>(undefined);
  const [planOpener, setPlanOpener] = useState<HTMLElement | null>(null);
  const [planPrefill, setPlanPrefill] = useState<PlanPrefill | undefined>(undefined);
  const [meerStart, setMeerStart] = useState<string | null>(null);
  const [meerFocus, setMeerFocus] = useState<string | null>(null);
  const [tabFocus, setTabFocus] = useState<string | null>(null); // item to highlight when a top tab is opened by a link
  const [meerTaps, setMeerTaps] = useState(0); // tapping the active Meer tab again goes back to the Meer menu
  const [searchOpen, setSearchOpen] = useState(false);
  const [today] = useState(() => todayLocal(systemClock));
  const [ovOffset, setOvOffset] = useState(0);
  const [calAnchor, setCalAnchor] = useState(today);
  // Maand|Week: the parent's choice (a UI preference kept in the browser) wins; else the week on a phone, the month elsewhere (Q8).
  const [calChoice, setCalChoice] = useState<CalMode | null>(() => { const v = readPref(CAL_MODE_KEY); return v === "maand" || v === "week" ? v : null; });
  const [focusDay, setFocusDay] = useState<string | null>(null);
  const [openCard, setOpenCard] = useState<string | null>(null);
  // Bord|Lijst: the parent's choice (a UI preference kept in the browser) wins; else the list on a phone, the board elsewhere.
  const [tasksChoice, setTasksChoice] = useState<TasksViewMode | null>(() => { const v = readPref(TASKS_VIEW_KEY); return v === "bord" || v === "lijst" ? v : null; });
  const [tasksScope, setTasksScope] = useState<"mine" | "unassigned" | null>(null); // Taken opened from the Overzicht cockpit
  const { toast, notify, dismiss, hold } = useToast();
  const [newsOpen, setNewsOpen] = useState<boolean | null>(null); // null: default (open when there is news); survives tab switches
  const extra = registry.tabSections(tab);
  const phone = layout === "phone";
  const tasksView: TasksViewMode = tasksChoice ?? (phone ? "lijst" : "bord");
  const calMode: CalMode = calChoice ?? (phone ? "week" : "maand");
  const chooseCalMode = (v: CalMode) => { setCalChoice(v); writePref(CAL_MODE_KEY, v); };
  const chooseTasksView = (v: TasksViewMode) => { setTasksChoice(v); writePref(TASKS_VIEW_KEY, v); };

  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); } };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const goTab = (t: TabId) => { setTasksScope(null); if (t === tab && t === "meer") setMeerTaps(meerTaps + 1); setMeerStart(null); setMeerFocus(null); setTabFocus(null); setTab(t); };
  // One way to open a section by id (the week's Schema link, review links, agenda links): a top tab with that id, else a Meer section.
  const openSection = (id: string, focusId?: string) => {
    if (id === SETTINGS_TAB || registry.topTabs.some((t) => t.id === id)) { goTab(id); setTabFocus(focusId ?? null); return; }
    setMeerStart(id); setMeerFocus(focusId ?? null); setTabFocus(null); setTab("meer");
  };
  const featureTab = registry.topTabs.find((t) => t.id === tab && t.component);
  const openPlan = (d?: string, e?: Event) => { setPlanDate(d); setPlanPrefill(undefined); setPlanOpener(openerOf(e)); setPlanOpen(true); };
  const planFrom = (prefill: PlanPrefill) => { setPlanDate(undefined); setPlanPrefill(prefill); setPlanOpener(openerOf()); setPlanOpen(true); };
  const pick = (h: SearchHit) => {
    setSearchOpen(false);
    if (h.kind === "taak") { setOpenCard(h.id); goTab("taken"); }
    else { setCalAnchor(h.day); setFocusDay(h.day); goTab("kalender"); }
  };
  const menu = usePhoneMenu({ tabs: registry.topTabs, tab, onTab: goTab });
  const settingsOpen = tab === SETTINGS_TAB;
  const sectionLabel = settingsOpen ? "Instellingen" : registry.topTabs.find((t) => t.id === tab)?.label ?? "";
  const ovRange = overviewRange(today, ovOffset);
  const switcher = tab === "overzicht"
    ? <RangeSwitcher label={rangeLabel(ovRange.from, ovRange.to)} onStep={(n) => setOvOffset(ovOffset + n)} onToday={() => setOvOffset(0)} />
    : tab === "kalender"
      ? <RangeSwitcher label={calendarLabel(calAnchor, calMode)} onStep={(n) => setCalAnchor(stepAnchor(calAnchor, calMode, n))} onToday={() => { setCalAnchor(today); setFocusDay(today); }} />
      : null;

  return (
    <div class="shell" data-layout={layout} data-locked="true">
      <header class="topbar">
        {phone ? menu.button : <TabNav tabs={registry.topTabs} tab={tab} onTab={goTab} />}
        {phone ? (tab === "meer" || settingsOpen ? <div class="topbar-title" role="heading" aria-level={2} data-menu="current">{sectionLabel}</div> : <h1 class="topbar-title" data-menu="current">{sectionLabel}</h1>) : null}
        <span class="spacer" />
        {phone ? null : switcher}
        {phone ? null : <SettingsGear tab={tab} onOpen={() => goTab(SETTINGS_TAB)} />}
        <button type="button" class="icon-btn search-btn" data-action="search" title={layout === "laptop" ? "⌘K" : undefined} onClick={() => setSearchOpen(true)}><span class="sr">Zoeken</span></button>
        <button type="button" class="plan" data-action="plan" onClick={(e) => openPlan(undefined, e)}>+ Plan</button>
      </header>
      {phone ? menu.panel : null}
      {phone && switcher && tab !== "overzicht" ? <div class="rangebar">{switcher}</div> : null}
      <main class="main">
        {tab === "meer" || settingsOpen || phone ? null : <ScreenTitle phone={phone} class="sr">{registry.topTabs.find((t) => t.id === tab)?.label}</ScreenTitle>}
        {tab === "overzicht" ? <OverviewTab onUnauthorized={onUnauthorized} range={ovRange} shifted={ovOffset !== 0} newsOpen={newsOpen} onNewsToggle={setNewsOpen} phone={phone} onOpenTasks={(scope) => { goTab("taken"); setTasksScope(scope); }} onOpenCalendar={(day) => { if (day) { setCalAnchor(day); setFocusDay(day); } goTab("kalender"); }} onNotice={notify} onPlan={() => openPlan()} onOpenReview={(id) => openSection("controleren", id)} /> : null}
        {tab === "kalender" ? <CalendarTab onUnauthorized={onUnauthorized} onNotice={notify} anchor={calAnchor} mode={calMode} onMode={chooseCalMode} focusDay={focusDay} onPlanDay={(d, e) => openPlan(d, e)} /> : null}
        {tab === "toetsen" ? <TestsTab onUnauthorized={onUnauthorized} onNotice={notify} /> : null}
        {tab === "taken" ? <TasksTab onUnauthorized={onUnauthorized} initialScope={tasksScope} openCardId={openCard} view={tasksView} onView={chooseTasksView} onNotice={notify} /> : null}
        {tab === "meer" ? <MoreView phone={phone} key={`${meerStart ?? "root"}:${meerFocus ?? ""}:${meerTaps}`} sections={registry.meerSections} onUnauthorized={onUnauthorized} initial={meerStart} focusId={meerFocus} onNotice={notify} onOpenSection={openSection} /> : null}
        {settingsOpen ? <TabFrame><SettingsPage me={me} phone={phone} onLogout={onLogout} onUnauthorized={onUnauthorized} onNotice={notify} onOpenSection={openSection} /></TabFrame> : null}
        {featureTab ? <TabFrame>{(() => { const C = featureTab.component!; return <C key={featureTab.id} onUnauthorized={onUnauthorized} onNotice={notify} focusId={tabFocus} onOpenSection={openSection} onPlan={planFrom} />; })()}</TabFrame> : null}
        {extra.length ? <div class="extras">{extra.map((s) => { const C = s.component; return <C key={s.id} onUnauthorized={onUnauthorized} />; })}</div> : null}
      </main>
      <ToastHost toast={toast} onDismiss={dismiss} onHold={hold} />
      {planOpen ? <PlanSheet registry={registry} date={planDate} prefill={planPrefill} opener={planOpener} onNotice={notify} onClose={() => setPlanOpen(false)} /> : null}
      {searchOpen ? <SearchDialog onClose={() => setSearchOpen(false)} onPick={pick} onUnauthorized={onUnauthorized} /> : null}
    </div>
  );
}

export function App({ registry }: { registry: UiRegistry }) {
  const layout = useLayout();
  const [me, setMe] = useState<string | null | undefined>(undefined); // undefined: checking, null: signed out
  const [down, setDown] = useState(false); // the check got no usable answer (offline, server trouble): not the same as signed out
  const [denied, setDenied] = useState(false); // signed in with an account that is not allowed (HTTP 403): no retry, offer another account
  const retry = useRef<Retry | null>(null);
  const check = (): Promise<void> => {
    forgetSession(); // a new session (or a retry before one exists) starts with nothing remembered
    return api<{ owner: string }>("/me").then((r) => { setDown(false); setDenied(false); setMe(r.owner); }, (e) => {
      if (e instanceof Unauthorized) { setDown(false); setDenied(false); setMe(null); }
      else if (e instanceof Forbidden) { setDown(false); setDenied(true); }
      else setDown(true);
    });
  };
  useEffect(() => { void check(); }, []);
  useEffect(() => { // while there is no connection: try again by itself (backing off, not while hidden, never overlapping) and when the browser says it is back
    if (!down) return undefined;
    const r = createRetry(check, () => typeof document !== "undefined" && document.visibilityState === "hidden");
    retry.current = r;
    const on = () => r.reset();
    window.addEventListener("online", on);
    return () => { r.stop(); retry.current = null; window.removeEventListener("online", on); };
  }, [down]);
  const signedOut = () => { forgetSession(); setDenied(false); setMe(null); };
  const logout = async () => {
    if (!isLocal()) { forgetSession(); location.href = "/cdn-cgi/access/logout"; return; } // Cloudflare Access sign-out
    await fetch("/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    signedOut();
  };
  if (denied) return <div data-layout={layout}><NoAccess onOtherAccount={logout} /></div>;
  if (down) return <div data-layout={layout}><main class="main login"><h1 class="title">Parent OS</h1><NoConnection onRetry={() => (retry.current ? retry.current.reset() : void check())} /></main></div>;
  if (me === undefined) return <p class="boot">Laden...</p>;
  if (me === null) return <div data-layout={layout}><LoginScreen /></div>;
  return <Shell me={me} registry={registry} layout={layout} onUnauthorized={signedOut} onLogout={logout} />;
}

export { buildRegistry };
