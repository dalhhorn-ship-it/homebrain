// UI contribution of the wall feature (HC-32 slice 5): Meer, "Wandscherm". Create a link for the tablet wall (whole family or only
// Loui), see and copy it right after creating, revoke it. The link is shown once: the server keeps only a hash, so a later visit shows
// the scope of the link, not the link itself (create a new one when it is lost).
import { useState } from "preact/hooks";
import { api, usePoll } from "../../../ui/api";
import { ErrorNote, Loading } from "../../../ui/components";
import type { SectionProps, UiContribution } from "../../../ui/registry";

type Mode = "family" | "loui";
interface LinkState { active: boolean; mode: Mode | null; createdAt: string | null }
const MODES: { id: Mode; label: string; about: string }[] = [
  { id: "family", label: "Hele gezin", about: "Toont de eerstvolgende afspraken van het hele gezin." },
  { id: "loui", label: "Alleen Loui", about: "Toont de eerstvolgende afspraken zonder die van Edial, plus Loui's toetsen en de oefenmomenten van deze week." },
];
const labelOf = (m: Mode | null) => MODES.find((x) => x.id === m)?.label ?? "";
const origin = () => (typeof location !== "undefined" && typeof location.origin === "string" ? location.origin : "");
const since = (iso: string | null) => (iso ? new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "long" }).format(new Date(iso)) : "");

export function WallSection(p: SectionProps) {
  const { data, error, reload } = usePoll<LinkState>("/wall/link", p.onUnauthorized);
  const [local, setLocal] = useState<LinkState | null>(null);
  const [choice, setChoice] = useState<Mode>("family");
  const [shown, setShown] = useState<string | null>(null); // the full link, only right after creating
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const link = local ?? data;
  const active = !!link?.active;

  const create = async () => {
    setBusy(true); setFail(null);
    try {
      const r = await api<{ mode: Mode; token: string; url: string }>("/wall/link", { method: "POST", body: { mode: choice } });
      setShown(`${origin()}${r.url}`);
      setLocal({ active: true, mode: r.mode, createdAt: new Date().toISOString() });
      setConfirm(false);
      void reload();
    } catch { setFail("Dat lukte niet. Probeer het opnieuw."); }
    setBusy(false);
  };
  const revoke = async () => {
    setBusy(true); setFail(null);
    try {
      await api("/wall/link", { method: "DELETE", body: {} });
      setLocal({ active: false, mode: null, createdAt: null }); setShown(null); setConfirm(false);
      p.onNotice?.("Link ingetrokken");
      void reload();
    } catch { setFail("Dat lukte niet. De link is nog actief."); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(shown ?? ""); p.onNotice?.("Link gekopieerd"); }
    catch { p.onNotice?.("Kopiëren lukte niet: selecteer de link en kopieer hem zelf"); }
  };

  if (!link) return <div><Loading error={error} onRetry={reload} /></div>;
  const about = MODES.find((m) => m.id === choice)!.about;
  return (
    <div class="form">
      <ErrorNote message={fail ?? error} />
      {active ? (
        <div class="form-card">
          <p><strong>Wandscherm actief: {labelOf(link.mode)}</strong>{link.createdAt ? <span class="muted"> (sinds {since(link.createdAt)})</span> : null}</p>
          {shown ? (
            <>
              <label>Link voor het wandscherm <input readOnly value={shown} onFocus={(e) => (e.target as HTMLInputElement).select?.()} /></label>
              <p class="muted">Kopieer de link nu en open hem op de tablet. Daarna is hij niet meer te zien (hij wordt veilig opgeslagen); kwijt? Maak een nieuwe link.</p>
              <div class="form-actions"><button type="button" class="btn primary" onClick={() => void copy()}>Link kopiëren</button></div>
            </>
          ) : <p class="muted">De link zelf is niet meer te zien. Kwijt? Maak hieronder een nieuwe link: de huidige werkt dan niet meer.</p>}
          {confirm ? (
            <div class="form-actions">
              <p class="grow">Het wandscherm laat dan niets meer zien.</p>
              <button type="button" class="btn" disabled={busy} onClick={() => setConfirm(false)}>Annuleren</button>
              <button type="button" class="btn primary" disabled={busy} onClick={() => void revoke()}>Ja, intrekken</button>
            </div>
          ) : <div class="form-actions"><button type="button" class="btn" onClick={() => setConfirm(true)}>Link intrekken</button></div>}
        </div>
      ) : <p class="muted">Er is geen wandscherm-link actief. Kies wat het scherm toont en maak een link.</p>}
      <fieldset>
        <legend>{active ? "Nieuwe link" : "Wat toont het scherm?"}</legend>
        <div class="filters" role="group" aria-label="Wat toont het scherm?">
          {MODES.map((m) => <button type="button" key={m.id} class="btn" aria-pressed={choice === m.id} aria-describedby={m.id === "loui" && choice === "loui" ? "wall-loui-hint" : undefined} onClick={() => setChoice(m.id)}>{m.label}</button>)}
        </div>
        <p class="muted">{about}</p>
        {choice === "loui" ? <p class="muted" id="wall-loui-hint" role="note">Deze link toont ook Loui's toetsen en oefenmomenten, ook die op "Alleen in de app" staan.</p> : null}
        <div class="form-actions"><button type="button" class="btn primary" disabled={busy} onClick={() => void create()}>{active ? "Nieuwe link maken" : "Link maken"}</button></div>
      </fieldset>
    </div>
  );
}

export const ui: UiContribution = {
  meerSections: [{ id: "wandscherm", title: "Wandscherm", order: 40, component: WallSection }],
};
