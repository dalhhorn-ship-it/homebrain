// HC-62 (PRD settings-screen): Instellingen as its own page, reached from the phone menu or the iPad gear. One scrolling page with six sections
// (Gezin, Agenda en meldingen, Weergave, Wandscherm, Automatisering, Account); on tablet and laptop a sticky section list sits beside it.
// Reorganises existing settings only: parents (HC-46), channel matrix (HC-38/HC-51), theme (HC-50), account. Everything saves at once.
import { useEffect, useRef, useState } from "preact/hooks";
import { usePoll } from "../api";
import { ChannelMatrix } from "../channel-matrix";
import { ParentsSettings } from "../parents-settings";
import { OFFLINE_NOTE } from "../settings-state";
import { Pill } from "../components";
import { setTheme, readTheme, THEME_CHOICES, type ThemeChoice } from "../theme";
import type { SectionProps } from "../registry";

export const SETTINGS_SECTIONS = [
  { id: "gezin", title: "Gezin" },
  { id: "meldingen", title: "Agenda en meldingen" },
  { id: "weergave", title: "Weergave" },
  { id: "wandscherm", title: "Wandscherm" },
  { id: "automatisering", title: "Automatisering" },
  { id: "account", title: "Account" },
] as const;

/** Browser connectivity as the browser reports it (the same signal the rest of the app trusts for its retry). */
function useOnline(): boolean {
  const [on, setOn] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return on;
}

function Section({ id, title, children }: { id: string; title: string; children?: unknown }) {
  return (
    <section class="card settings-sec" id={`instellingen-${id}`} aria-labelledby={`instellingen-${id}-h`}>
      <h2 id={`instellingen-${id}-h`}>{title}</h2>
      {children as never}
    </section>
  );
}

function LinkRow({ label, hint, onClick, aside }: { label: string; hint: string; onClick: () => void; aside?: unknown }) {
  return (
    <button type="button" class="link-row" onClick={onClick}>
      <span class="grow"><span class="link-label">{label}</span><span class="muted link-hint">{hint}</span></span>
      {aside as never}
      <span class="chev" aria-hidden="true">{"›"}</span>
    </button>
  );
}

function Theme() {
  const [theme, setThemeState] = useState<ThemeChoice>(readTheme);
  const pick = (t: ThemeChoice) => { setThemeState(t); setTheme(t); };
  const onKey = (e: KeyboardEvent) => {
    const i = THEME_CHOICES.findIndex((t) => t.id === theme);
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = THEME_CHOICES[(i + step + THEME_CHOICES.length) % THEME_CHOICES.length]!;
    pick(next.id);
    const group = (e.currentTarget as HTMLElement | null);
    setTimeout(() => group?.querySelector?.<HTMLElement>('[aria-checked="true"]')?.focus?.(), 0);
  };
  return (
    <div class="theme">
      <p id="theme-label"><strong>Thema</strong></p>
      <div class="seg-group" role="radiogroup" aria-labelledby="theme-label" onKeyDown={onKey}>
        {THEME_CHOICES.map((t) => <button type="button" key={t.id} class="seg-radio" role="radio" aria-checked={theme === t.id} tabIndex={theme === t.id ? 0 : -1} onClick={() => pick(t.id)}>{t.label}</button>)}
      </div>
      <p class="muted">Alleen op dit apparaat.</p>
    </div>
  );
}

function AutomationPill({ onUnauthorized }: { onUnauthorized?: () => void }) {
  const watch = usePoll<{ warning?: boolean }>("/runs/watch", onUnauthorized);
  if (!watch.data) return null;
  return watch.data.warning ? <Pill tone="caution">Let op</Pill> : <Pill tone="clear">Actief</Pill>;
}

export function SettingsPage({ me, phone, onLogout, onUnauthorized, onNotice, onOpenSection }: { me: string; phone: boolean; onLogout: () => void; onUnauthorized?: () => void; onNotice?: SectionProps["onNotice"]; onOpenSection?: SectionProps["onOpenSection"] }) {
  const online = useOnline();
  const [current, setCurrent] = useState<string>(SETTINGS_SECTIONS[0].id);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { // the section list marks the last section whose top has reached the top of the scrolling page (the last one at the very bottom)
    const sc = phone ? null : root.current?.closest?.(".body");
    if (!sc) return undefined;
    const on = () => {
      const top = sc.getBoundingClientRect().top + 24;
      let cur: string = SETTINGS_SECTIONS[0].id;
      for (const s of SETTINGS_SECTIONS) { const el = document.getElementById(`instellingen-${s.id}`); if (el && el.getBoundingClientRect().top <= top) cur = s.id; }
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) cur = SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1].id;
      setCurrent(cur);
    };
    sc.addEventListener("scroll", on, { passive: true });
    return () => sc.removeEventListener("scroll", on);
  }, [phone]);
  const go = (id: string) => (e: Event) => {
    e.preventDefault();
    setCurrent(id);
    (document.getElementById?.(`instellingen-${id}`) as HTMLElement | null)?.scrollIntoView?.({ block: "start" });
  };
  return (
    <div class="settings-page" ref={root}>
      <h1 class={phone ? "sr" : "headline settings-title"}>Instellingen</h1>
      {online ? null : <p class="offline-note" role="note">{OFFLINE_NOTE}</p>}
      <div class="settings-body">
        {phone ? null : (
          <nav class="settings-nav" aria-label="Instellingen">
            {SETTINGS_SECTIONS.map((s) => <a key={s.id} href={`#instellingen-${s.id}`} aria-current={s.id === current ? "true" : undefined} onClick={go(s.id)}>{s.title}</a>)}
          </nav>
        )}
        <div class="settings-content">
          <Section id="gezin" title="Gezin"><ParentsSettings onUnauthorized={onUnauthorized} onNotice={onNotice} offline={!online} /></Section>
          <Section id="meldingen" title="Agenda en meldingen"><ChannelMatrix onUnauthorized={onUnauthorized} onNotice={onNotice} phone={phone} offline={!online} /></Section>
          <Section id="weergave" title="Weergave"><Theme /></Section>
          <Section id="wandscherm" title="Wandscherm"><LinkRow label="Wandscherm instellen" hint="Wat er op het wandscherm staat." onClick={() => onOpenSection?.("wandscherm")} /></Section>
          <Section id="automatisering" title="Automatisering"><LinkRow label="Automatisering" hint="Bekijk wat er automatisch is verwerkt." aside={<AutomationPill onUnauthorized={onUnauthorized} />} onClick={() => onOpenSection?.("automatisering")} /></Section>
          <Section id="account" title="Account">
            <p>Ingelogd als <strong>{me}</strong>.</p>
            <p class="muted">De app is alleen voor jullie twee.</p>
            <button type="button" class="btn account-out" onClick={onLogout}>Uitloggen</button>
          </Section>
        </div>
      </div>
    </div>
  );
}
