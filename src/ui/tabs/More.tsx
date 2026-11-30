import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { api, Forbidden, Unauthorized, usePoll } from "../api";
import { useBackLayer } from "../history";
import { Empty, ScreenTitle, TabFrame } from "../components";
import type { MeerSection, SectionProps } from "../registry";

const AGENDAS = [["family", "Gezin"], ["dan", "Dan"], ["partner", "Partner"]] as const;
const KIND_LABELS = [["test", "Toetsen"], ["study_day", "Studiedagen"], ["holiday", "Vakanties"], ["birthday", "Verjaardagen"], ["event", "Afspraken"], ["deadline", "Deadlines"], ["other", "Overig"]] as const;
type CalSettings = { calendars: Record<string, Record<string, boolean>> };

/** HC-23: which date kinds become calendar invites, per calendar. Saves per checkbox; a failed save reverts it. */
export function AgendaSettings({ me, onUnauthorized }: { me: string; onUnauthorized?: () => void }) {
  const [data, setData] = useState<CalSettings | null>(null);
  const started = useRef(false);
  const load = async () => {
    try { setData(await api<CalSettings>("/settings/calendars")); }
    catch (e) { if (e instanceof Unauthorized) onUnauthorized?.(); else setMsg("Instellingen laden lukte niet."); }
  };
  if (!started.current) { started.current = true; void load(); } // fetched on first render; reloaded after each save
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  if (!data) return <div class="card"><p class="muted">Laden...</p></div>;
  const save = async (cal: string, kind: string, enabled: boolean) => {
    const key = `${cal}|${kind}`;
    setLocal((l) => ({ ...l, [key]: enabled })); setMsg(null);
    try {
      await api("/settings/calendars", { method: "PUT", body: { calendar: cal, kind, enabled } });
      setMsg("Opgeslagen."); await load();
    } catch (e) {
      setLocal((l) => ({ ...l, [key]: !enabled }));
      setMsg(e instanceof Forbidden ? "Dit is de agenda van de ander." : "Opslaan lukte niet. Probeer het opnieuw.");
    }
  };
  return (
    <div>
      {AGENDAS.map(([cal, name]) => (
        <div class="card" key={cal} style={{ marginBottom: "var(--space-3)" }}>
          <h3>{name}</h3>
          <ul class="rows">
            {KIND_LABELS.map(([kind, label]) => (
              <li key={kind}>
                <label>
                  <input type="checkbox" checked={local[`${cal}|${kind}`] ?? !!data.calendars[cal]?.[kind]} disabled={cal !== "family" && !(me === name)}
                    onChange={(e) => void save(cal, kind, (e.target as HTMLInputElement).checked)} /> {label}
                </label>
                {kind === "test" ? <span class="muted"> Meer uitnodigingen per maand.</span> : null}
              </li>
            ))}
          </ul>
          <p class="muted">Geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan.</p>
        </div>
      ))}
      {msg ? <p role="status">{msg}</p> : null}
    </div>
  );
}

export function SettingsSection({ me, onLogout, onUnauthorized }: { me: string; onLogout: () => void; onUnauthorized?: () => void }) {
  const [agenda, setAgenda] = useState(false);
  if (agenda) return <div><button type="button" class="btn slim" onClick={() => setAgenda(false)}>{"‹"} Instellingen</button><AgendaSettings me={me} onUnauthorized={onUnauthorized} /></div>;
  return (
    <div class="card">
      <button type="button" class="btn" onClick={() => setAgenda(true)}>Agenda</button>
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
  const all: MeerSection[] = [...sections, { id: "instellingen", title: "Instellingen", order: 1000, component: (p: SectionProps) => <SettingsSection me={me} onLogout={onLogout} onUnauthorized={p.onUnauthorized} /> }];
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
