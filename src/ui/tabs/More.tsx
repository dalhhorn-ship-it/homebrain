import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { usePoll } from "../api";
import { useBackLayer } from "../history";
import { ChannelMatrix } from "../channel-matrix";
import { ParentsSettings } from "../parents-settings";
import { Empty, ScreenTitle, TabFrame } from "../components";
import { setTheme, readTheme, THEME_CHOICES, type ThemeChoice } from "../theme";
import type { MeerSection, SectionProps } from "../registry";

export function SettingsSection({ me, onLogout, onUnauthorized, onNotice }: { me: string; onLogout: () => void; onUnauthorized?: () => void; onNotice?: SectionProps["onNotice"] }) {
  const [agenda, setAgenda] = useState(false);
  const [theme, setThemeState] = useState<ThemeChoice>(readTheme);
  if (agenda) return <div><button type="button" class="btn slim" onClick={() => setAgenda(false)}>{"‹"} Instellingen</button><ParentsSettings onUnauthorized={onUnauthorized} onNotice={onNotice} /><ChannelMatrix onUnauthorized={onUnauthorized} onNotice={onNotice} /></div>;
  return (
    <div class="card">
      <button type="button" class="btn" onClick={() => setAgenda(true)}>Wat gaat waarheen</button>
      <div class="form-card" role="group" aria-label="Thema" style={{ margin: "var(--space-3) 0" }}>
        <p><strong>Thema</strong></p>
        <div class="filters">
          {THEME_CHOICES.map((t) => <button type="button" key={t.id} class="chip" aria-pressed={theme === t.id} onClick={() => { setThemeState(t.id); setTheme(t.id); }}>{t.label}</button>)}
        </div>
        <p class="muted">Per apparaat opgeslagen.</p>
      </div>
      <p>Ingelogd als <strong>{me === "Partner" ? "Partner" : me}</strong>.</p>
      <p class="muted" style={{ margin: "var(--space-2) 0 var(--space-3)" }}>De app is alleen voor jullie twee. Meer instellingen volgen.</p>
      <button type="button" class="btn" onClick={onLogout}>Uitloggen</button>
    </div>
  );
}

/** The "Meer" tab: a list of sections contributed by features, plus the built-in settings. */
export function MoreView({ phone = false, sections, me, onLogout, onUnauthorized, initial, focusId, onNotice, onOpenSection }: { phone?: boolean; sections: MeerSection[]; me: string; onLogout: () => void; onUnauthorized?: () => void; initial?: string | null; focusId?: string | null; onNotice?: SectionProps["onNotice"]; /** From the shell: a section id is a top tab or a Meer section. */ onOpenSection?: SectionProps["onOpenSection"] }) {
  const [open, setOpen] = useState<string | null>(initial ?? null);
  useBackLayer(open !== null, () => setOpen(null)); // browser Back leaves the section for the menu before the app is left
  const overview = usePoll<{ reviewCount: number }>(open ? null : "/views/overview", onUnauthorized, 30000);
  const reviewCount = overview.data?.reviewCount ?? 0;
  // The settings component must keep one identity across renders: a fresh function each render is a new component type, which re-mounts
  // the whole section (closing the open sub-screen and dropping focus) on every toast or poll.
  const latest = useRef({ me, onLogout });
  latest.current = { me, onLogout };
  const settings = useRef((p: SectionProps) => <SettingsSection me={latest.current.me} onLogout={latest.current.onLogout} onUnauthorized={p.onUnauthorized} onNotice={p.onNotice} />);
  const all: MeerSection[] = [...sections, { id: "instellingen", title: "Instellingen", order: 1000, component: settings.current }];
  const current = all.find((s) => s.id === open);
  if (current) {
    const C = current.component as (p: SectionProps) => JSX.Element;
    return (
      <TabFrame sub={<button type="button" class="btn slim" onClick={() => setOpen(null)}>{"‹"} Meer</button>}>
        <ScreenTitle phone={phone} class="headline" style={{ marginBottom: "var(--space-3)" }}>{current.title}</ScreenTitle>
        <C onUnauthorized={onUnauthorized} onOpenSection={onOpenSection ?? setOpen} onNotice={onNotice} focusId={current.id === initial ? focusId : null} />
      </TabFrame>
    );
  }
  return (
    <TabFrame>
      <ScreenTitle phone={phone} class="sr">Meer</ScreenTitle>
      {sections.length === 0 ? <Empty>Review en Automatisering verschijnen hier zodra ze klaar zijn.</Empty> : null}
      <ul class="rows card" style={{ marginTop: "var(--space-3)" }}>
        {all.map((s) => <li key={s.id}><button type="button" class="btn grow" style={{ textAlign: "left" }} onClick={() => setOpen(s.id)}>{s.title}{s.id === "controleren" && reviewCount > 0 ? <> <span class="pill caution">{reviewCount}</span></> : null}</button></li>)}
      </ul>
    </TabFrame>
  );
}
