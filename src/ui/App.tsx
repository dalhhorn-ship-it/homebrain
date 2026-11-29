// App shell: session gate, five tabs, "+ Plan" placeholder, layout by width.
import { useEffect, useState } from "preact/hooks";
import { layoutFor, type Layout } from "../features/views/domain/views";
import { api } from "./api";
import { Empty } from "./components";
import { buildRegistry, TABS, type TabId, type UiRegistry } from "./registry";
import { CalendarTab } from "./tabs/Calendar";
import { MoreView } from "./tabs/More";
import { OverviewTab } from "./tabs/Overview";
import { TasksTab } from "./tabs/Tasks";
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
    <main class="main" style={{ maxWidth: "420px", margin: "0 auto", paddingTop: "20vh" }}>
      <h1 class="title">Parent OS</h1>
      <p class="muted" style={{ margin: "var(--space-3) 0 var(--space-5)" }}>Log in om het weekoverzicht van het gezin te zien.</p>
      <a class="plan" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }} href={local ? "/auth/login" : "/"}>Inloggen met Google</a>
      {local ? <p style={{ marginTop: "var(--space-4)" }}><a href="/auth/dev-login">Demo-account (alleen lokaal)</a></p> : null}
    </main>
  );
}

export function PlanSheet({ registry, onClose, date }: { registry: UiRegistry; onClose: () => void; date?: string }) {
  const Custom = registry.plan;
  return (
    <div class="sheet-back" onClick={onClose}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Plan" onClick={(e) => e.stopPropagation()}>
        {Custom ? <Custom date={date} onClose={onClose} /> : <Empty>Plannen komt eraan: hier kun je straks iets inplannen of laten voorbereiden.</Empty>}
        <button type="button" class="btn" style={{ marginTop: "var(--space-3)" }} onClick={onClose}>Sluiten</button>
      </div>
    </div>
  );
}

export function Shell({ me, registry, onUnauthorized, onLogout, layout }: { me: string; registry: UiRegistry; onUnauthorized: () => void; onLogout: () => void; layout: Layout }) {
  const [tab, setTab] = useState<TabId>("overzicht");
  const [planOpen, setPlanOpen] = useState(false);
  const [planDate, setPlanDate] = useState<string | undefined>(undefined);
  const [meerStart, setMeerStart] = useState<string | null>(null);
  const label = TABS.find((t) => t.id === tab)!.label;
  const extra = registry.tabSections(tab);
  return (
    <div class="shell" data-layout={layout}>
      <nav class="nav" aria-label="Hoofdmenu">
        {TABS.map((t) => (
          <button type="button" key={t.id} aria-current={t.id === tab ? "page" : undefined} onClick={() => { setMeerStart(null); setTab(t.id); }}>{t.label}</button>
        ))}
      </nav>
      <main class="main">
        <div class="content">
          <div class="topbar">
            <h1 class="title">{label}</h1>
            <button type="button" class="plan" onClick={() => { setPlanDate(undefined); setPlanOpen(true); }}>+ Plan</button>
          </div>
          {tab === "overzicht" ? <OverviewTab onUnauthorized={onUnauthorized} onOpenReview={() => { setMeerStart("review"); setTab("meer"); }} /> : null}
          {tab === "kalender" ? <CalendarTab onUnauthorized={onUnauthorized} onPlanDay={(d) => { setPlanDate(d); setPlanOpen(true); }} /> : null}
          {tab === "toetsen" ? <TestsTab onUnauthorized={onUnauthorized} /> : null}
          {tab === "taken" ? <TasksTab onUnauthorized={onUnauthorized} /> : null}
          {tab === "meer" ? <MoreView key={meerStart ?? "root"} sections={registry.meerSections} me={me} onLogout={onLogout} onUnauthorized={onUnauthorized} initial={meerStart} /> : null}
          {extra.map((s) => { const C = s.component; return <C key={s.id} onUnauthorized={onUnauthorized} />; })}
        </div>
      </main>
      {planOpen ? <PlanSheet registry={registry} date={planDate} onClose={() => setPlanOpen(false)} /> : null}
    </div>
  );
}

export function App({ registry }: { registry: UiRegistry }) {
  const layout = useLayout();
  const [me, setMe] = useState<string | null | undefined>(undefined); // undefined: checking, null: signed out
  useEffect(() => {
    api<{ owner: string }>("/me").then((r) => setMe(r.owner)).catch(() => setMe(null));
  }, []);
  const logout = async () => {
    if (!isLocal()) { location.href = "/cdn-cgi/access/logout"; return; } // Cloudflare Access sign-out
    await fetch("/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    setMe(null);
  };
  if (me === undefined) return <p class="boot">Laden...</p>;
  if (me === null) return <div data-layout={layout}><LoginScreen /></div>;
  return <Shell me={me} registry={registry} layout={layout} onUnauthorized={() => setMe(null)} onLogout={logout} />;
}

export { buildRegistry };
