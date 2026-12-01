// HC-38 (ADR 0017): Meer > Instellingen > "Wat gaat waarheen". One DOM tree: a CSS grid (kind x channel) on tablet and laptop that becomes
// one card per kind on a phone, so a switch is never duplicated. A toggle saves at once and reverts with a message when it fails.
import { useRef, useState } from "preact/hooks";
import { api, Unauthorized, usePoll } from "./api";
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
  const on = (v: boolean | null) => (v ? "aan" : "uit");
  return `${stamp(a.at)} · ${a.by}: ${row} in ${ch}: ${on(a.old)} \u2192 ${on(a.new)}`;
}

export function ChannelMatrix({ onUnauthorized, onNotice }: { onUnauthorized?: () => void; onNotice?: Notify }) {
  // The server copy arrives through usePoll (like every other screen); `mine` holds a newer answer of our own writes until the next poll replaces it.
  const poll = usePoll<Matrix>("/settings/channels", onUnauthorized);
  const [mine, setMine] = useState<{ base: unknown; m: Matrix } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const fail = (e: unknown, text: string) => { if (e instanceof Unauthorized) onUnauthorized?.(); else { setMsg(text); onNotice?.(text); } };
  const shaped = (x: unknown): Matrix | null => {
    const m = x as Partial<Matrix> | null;
    return m && Array.isArray(m.channels) && Array.isArray(m.rows) ? { channels: m.channels, rows: m.rows, audit: Array.isArray(m.audit) ? m.audit : [] } : null;
  };
  const server = shaped(poll.data);
  const data = mine && mine.base === poll.data ? mine.m : server;
  const latest = useRef<Matrix | null>(null);
  latest.current = data;
  const setData = (m: Matrix) => { latest.current = m; setMine({ base: poll.data, m }); };
  const restoreBtn = useRef<HTMLButtonElement | null>(null);
  const cancelBtn = useRef<HTMLButtonElement | null>(null);
  const focusLater = (r: { current: HTMLElement | null }) => { setTimeout(() => r.current?.focus(), 0); };
  if (!data) return <div class="card"><p class="muted">{msg ?? (poll.error ? "Instellingen laden lukte niet." : "Laden...")}</p></div>;

  // Only the touched cell changes (optimistic, and on failure rolled back): a second quick toggle keeps its own state.
  const withCell = (m: Matrix, row: string, channel: string, value: boolean): Matrix => ({ ...m, rows: m.rows.map((r) => (r.id === row ? { ...r, cells: { ...r.cells, [channel]: { ...r.cells[channel]!, value } } } : r)) });
  const toggle = async (row: string, channel: string, enabled: boolean) => {
    const was = !enabled;
    setMsg(null);
    setData(withCell(latest.current ?? data, row, channel, enabled));
    try {
      const res = shaped(await api<unknown>("/settings/channels", { method: "PUT", body: { row, channel, enabled } }));
      const cur = latest.current ?? data;
      if (res) setData({ ...withCell(cur, row, channel, res.rows.find((r) => r.id === row)?.cells[channel]?.value ?? enabled), audit: res.audit });
      setMsg("Opgeslagen."); onNotice?.("Opgeslagen.");
    } catch (e) { setData(withCell(latest.current ?? data, row, channel, was)); fail(e, SAVE_FAILED); }
  };
  const restore = async () => {
    setConfirming(false); setMsg(null); focusLater(restoreBtn);
    try {
      const res = shaped(await api<unknown>("/settings/channels/restore", { method: "POST", body: {} }));
      if (res) setData(res); else void poll.reload();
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
                    : <button type="button" class="switch na" role="switch" aria-checked="false" disabled aria-disabled="true" aria-label="niet van toepassing">{"–"}</button>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p class="muted">Agenda + uitnodiging: geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan.</p>
      <p class="muted">Kanban: geldt voor nieuwe kaarten uit mail. Bestaande kaarten blijven staan.</p>
      {msg ? <p role="status">{msg}</p> : null}
      {confirming
        ? (
          <div class="matrix-confirm" role="alertdialog" aria-label="Standaard herstellen">
            <p>Alle schakelaars terug naar de standaard?</p>
            <button type="button" class="btn primary" onClick={() => void restore()}>Ja, herstel</button>
            <button type="button" class="btn" ref={cancelBtn} onClick={() => { setConfirming(false); focusLater(restoreBtn); }}>Annuleren</button>
          </div>
        )
        : <button type="button" class="btn" ref={restoreBtn} onClick={() => { setConfirming(true); focusLater(cancelBtn); }}>Standaard herstellen</button>}
      <h3 style={{ marginTop: "var(--space-4)" }}>Wijzigingen</h3>
      {data.audit.length
        ? <ul class="rows matrix-log">{data.audit.map((a, i) => <li key={`${a.at}-${i}`}>{auditLine(a, data)}</li>)}</ul>
        : <p class="muted">Nog geen wijzigingen.</p>}
    </div>
  );
}
