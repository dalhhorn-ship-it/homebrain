// HC-38 (ADR 0017): Meer > Instellingen > "Wat gaat waarheen". One DOM tree: a CSS grid (kind x channel) on tablet and laptop that becomes
// one card per kind on a phone, so a switch is never duplicated. A toggle saves at once and reverts with a message when it fails.
import { useRef, useState } from "preact/hooks";
import { api, Unauthorized } from "./api";
import { Switch } from "./components";
import type { Notify } from "./toast";

export interface MatrixCell { applicable: boolean; value: boolean; default: boolean }
export interface MatrixRow { id: string; label: string; group: string; cells: Record<string, MatrixCell> }
export interface MatrixAudit { at: string; by: string; action: string; row: string | null; channel: string | null; old: boolean | null; new: boolean | null }
export interface Matrix { channels: { id: string; label: string }[]; rows: MatrixRow[]; audit: MatrixAudit[] }

const SAVE_FAILED = "Opslaan lukte niet. Probeer het opnieuw.";
const stamp = (iso: string) => {
  try { return new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); } catch { return iso; }
};

export function auditLine(a: MatrixAudit, m: Matrix): string {
  if (a.action === "restore") return `${stamp(a.at)} · ${a.by}: alles op standaard gezet`;
  const row = m.rows.find((r) => r.id === a.row)?.label ?? a.row ?? "";
  const ch = m.channels.find((c) => c.id === a.channel)?.label ?? a.channel ?? "";
  return `${stamp(a.at)} · ${a.by}: ${row} in ${ch} ${a.new ? "aan" : "uit"}`;
}

export function ChannelMatrix({ onUnauthorized, onNotice }: { onUnauthorized?: () => void; onNotice?: Notify }) {
  const [data, setData] = useState<Matrix | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const started = useRef(false);
  const fail = (e: unknown, text: string) => { if (e instanceof Unauthorized) onUnauthorized?.(); else { setMsg(text); onNotice?.(text); } };
  const load = async () => {
    try { setData(await api<Matrix>("/settings/channels")); } catch (e) { fail(e, "Instellingen laden lukte niet."); }
  };
  if (!started.current) { started.current = true; void load(); } // fetched on first render
  if (!data) return <div class="card"><p class="muted">{msg ?? "Laden..."}</p></div>;

  const toggle = async (row: string, channel: string, enabled: boolean) => {
    const before = data;
    setMsg(null);
    setData({ ...data, rows: data.rows.map((r) => (r.id === row ? { ...r, cells: { ...r.cells, [channel]: { ...r.cells[channel]!, value: enabled } } } : r)) });
    try {
      setData(await api<Matrix>("/settings/channels", { method: "PUT", body: { row, channel, enabled } }));
      setMsg("Opgeslagen."); onNotice?.("Opgeslagen.");
    } catch (e) { setData(before); fail(e, SAVE_FAILED); }
  };
  const restore = async () => {
    setConfirming(false); setMsg(null);
    try {
      setData(await api<Matrix>("/settings/channels/restore", { method: "POST", body: {} }));
      setMsg("Standaard hersteld."); onNotice?.("Standaard hersteld.");
    } catch (e) { fail(e, SAVE_FAILED); }
  };

  return (
    <div class="matrix-wrap">
      <h3>Wat gaat waarheen</h3>
      <p class="muted">Hiermee bepaal je welke gegevens van de kinderen de app verlaten. Eén instelling voor het hele gezin.</p>
      <div class="matrix" role="group" aria-label="Wat gaat waarheen">
        <div class="matrix-head" aria-hidden="true">
          <span />
          {data.channels.map((c) => <span key={c.id}>{c.label}</span>)}
        </div>
        {data.rows.map((r) => (
          <div class="matrix-row" role="group" aria-label={r.label} key={r.id}>
            <div class="matrix-label">{r.label}</div>
            {data.channels.map((c) => {
              const cell = r.cells[c.id]!;
              const name = `${r.label} in ${c.label}`;
              return (
                <div class="matrix-cell" key={c.id}>
                  <span class="matrix-chan">{c.label}</span>
                  {cell.applicable
                    ? <Switch checked={cell.value} label={name} onToggle={() => void toggle(r.id, c.id, !cell.value)} />
                    : <button type="button" class="switch na" disabled aria-disabled="true" aria-label={`${name}: niet van toepassing`}>{"–"}</button>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p class="muted">Agenda + uitnodiging: geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan.</p>
      {msg ? <p role="status">{msg}</p> : null}
      {confirming
        ? (
          <div class="matrix-confirm" role="alertdialog" aria-label="Standaard herstellen">
            <p>Alle schakelaars terug naar de standaard?</p>
            <button type="button" class="btn primary" onClick={() => void restore()}>Ja, herstel</button>
            <button type="button" class="btn" onClick={() => setConfirming(false)}>Annuleren</button>
          </div>
        )
        : <button type="button" class="btn" onClick={() => setConfirming(true)}>Standaard herstellen</button>}
      <h3 style={{ marginTop: "var(--space-4)" }}>Wijzigingen</h3>
      {data.audit.length
        ? <ul class="rows matrix-log">{data.audit.map((a, i) => <li key={`${a.at}-${i}`}>{auditLine(a, data)}</li>)}</ul>
        : <p class="muted">Nog geen wijzigingen.</p>}
    </div>
  );
}
