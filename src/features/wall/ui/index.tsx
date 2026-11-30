// UI of the wall feature (HC-32 slice 5, HC-37, HC-40): the link card shown inside Meer > "Mijn week". Create a link for the tablet wall ("Mijn week" with
// a kid switch on the wall itself), see and copy it right after creating, revoke it. The link is shown once: the server keeps only a
// hash, so a later visit shows that a link is active, not the link itself (create a new one when it is lost).
import { useState } from "preact/hooks";
import { api, usePoll } from "../../../ui/api";
import { ErrorNote, Loading } from "../../../ui/components";
import type { SectionProps, UiContribution } from "../../../ui/registry";

interface LinkState { active: boolean; createdAt: string | null }
interface Tick { id: string; done: boolean; at: string; title: string | null; kid: string | null }
const stamp = (iso: string) => new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** The last 20 ticks made on the wall (HC-37): who ticked what and when, so a wrong tick can be spotted and undone in the app. */
export function WallTicks(p: { onUnauthorized?: () => void }) {
  const { data } = usePoll<{ ticks: Tick[] }>("/wall/ticks", p.onUnauthorized, 30_000);
  if (!data) return null;
  return (
    <div class="form-card">
      <p><strong>Laatste vinkjes op het wandscherm</strong></p>
      {data.ticks.length ? (
        <ul class="rows">
          {data.ticks.map((t) => (
            <li key={t.id}><span class="mono muted">{stamp(t.at)}</span> <span class="grow">{t.title ?? "(kaart is weg)"}{t.kid ? ` (${t.kid})` : ""}</span> <span>{t.done ? "afgevinkt" : "weer open"}</span></li>
          ))}
        </ul>
      ) : <p class="muted">Nog niets afgevinkt.</p>}
    </div>
  );
}
const origin = () => (typeof location !== "undefined" && typeof location.origin === "string" ? location.origin : "");
const since = (iso: string | null) => (iso ? new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "long" }).format(new Date(iso)) : "");

export function WallSection(p: SectionProps) {
  const { data, error, reload } = usePoll<LinkState>("/wall/link", p.onUnauthorized);
  const [local, setLocal] = useState<LinkState | null>(null);
  const [shown, setShown] = useState<string | null>(null); // the full link, only right after creating
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const link = local ?? data;
  const active = !!link?.active;

  const create = async () => {
    setBusy(true); setFail(null);
    try {
      const r = await api<{ token: string; url: string }>("/wall/link", { method: "POST", body: {} });
      setShown(`${origin()}${r.url}`);
      setLocal({ active: true, createdAt: new Date().toISOString() });
      setConfirm(false);
      void reload();
    } catch { setFail("Dat lukte niet. Probeer het opnieuw."); }
    setBusy(false);
  };
  const revoke = async () => {
    setBusy(true); setFail(null);
    try {
      await api("/wall/link", { method: "DELETE", body: {} });
      setLocal({ active: false, createdAt: null }); setShown(null); setConfirm(false);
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
  return (
    <div class="form">
      <ErrorNote message={fail ?? error} />
      {active ? (
        <div class="form-card">
          <p><strong>Wandscherm actief: Mijn week</strong>{link.createdAt ? <span class="muted"> (sinds {since(link.createdAt)})</span> : null}</p>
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
      ) : <p class="muted">Er is geen wandscherm-link actief. Maak een link voor de tablet: het scherm toont Mijn week van Loui, Edial of Allebei.</p>}
      <div class="form-actions"><button type="button" class="btn primary" disabled={busy} onClick={() => void create()}>{active ? "Nieuwe link maken" : "Link maken"}</button></div>
      <WallTicks onUnauthorized={p.onUnauthorized} />
    </div>
  );
}

/** The link card and the tick log are part of Meer > "Mijn week" (my-week/ui, HC-40); the wall feature adds no Meer entry of its own. */
export const ui: UiContribution = {};
