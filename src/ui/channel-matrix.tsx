// HC-38 (ADR 0017), shown in "Wat de app verstuurt" on the Instellingen page (HC-62): a grid (kind x channel) on tablet and laptop, one card per kind
// on a phone (channels that do not apply are not shown there). A switch is never duplicated. A toggle saves at once; the one confirmation is the
// shell toast, and a failed save snaps the switch back with a toast.
import { useRef, useState } from "preact/hooks";
import { api, Unauthorized, usePoll } from "./api";
import { Switch } from "./components";
import { SectionState } from "./settings-state";
import type { Notify } from "./toast";

export interface MatrixCell { applicable: boolean; value: boolean; default: boolean }
export interface MatrixRow { id: string; label: string; group: string; cells: Record<string, MatrixCell> }
export interface MatrixAudit { at: string; by: string; action: string; row: string | null; channel: string | null; old: boolean | null; new: boolean | null }
export interface Matrix { channels: { id: string; label: string }[]; rows: MatrixRow[]; audit: MatrixAudit[] }

const HELP: Record<string, string> = { agenda: "Geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan.", kanban: "Geldt voor nieuwe kaarten uit mail. Bestaande kaarten blijven staan." };
const TITLE = "Wat de app verstuurt";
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

export function ChannelMatrix({ onUnauthorized, onNotice, phone = false, offline = false }: { onUnauthorized?: () => void; onNotice?: Notify; phone?: boolean; offline?: boolean }) {
  // The server copy arrives through usePoll (like every other screen); `mine` holds a newer answer of our own writes until the next poll replaces it.
  const poll = usePoll<Matrix>("/settings/channels", onUnauthorized);
  const [mine, setMine] = useState<{ base: unknown; m: Matrix } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const fail = (e: unknown, text: string) => { if (e instanceof Unauthorized) onUnauthorized?.(); else onNotice?.(text); };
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
  if (!data) return <div class="matrix-wrap"><h3>{TITLE}</h3><SectionState name={TITLE} error={!!poll.error} onRetry={poll.reload} /></div>;

  // Only the touched cell changes (optimistic, and on failure rolled back): a second quick toggle keeps its own state.
  const withCell = (m: Matrix, row: string, channel: string, value: boolean): Matrix => ({ ...m, rows: m.rows.map((r) => (r.id === row ? { ...r, cells: { ...r.cells, [channel]: { ...r.cells[channel]!, value } } } : r)) });
  const toggle = async (row: string, channel: string, enabled: boolean) => {
    const was = !enabled;
    setData(withCell(latest.current ?? data, row, channel, enabled));
    try {
      const res = shaped(await api<unknown>("/settings/channels", { method: "PUT", body: { row, channel, enabled } }));
      const cur = latest.current ?? data;
      if (res) setData({ ...withCell(cur, row, channel, res.rows.find((r) => r.id === row)?.cells[channel]?.value ?? enabled), audit: res.audit });
      onNotice?.("Opgeslagen.");
    } catch (e) { setData(withCell(latest.current ?? data, row, channel, was)); fail(e, SAVE_FAILED); }
  };
  const restore = async () => {
    setConfirming(false); focusLater(restoreBtn);
    try {
      const res = shaped(await api<unknown>("/settings/channels/restore", { method: "POST", body: {} }));
      if (res) setData(res); else void poll.reload();
      onNotice?.("Standaard hersteld.");
    } catch (e) { fail(e, SAVE_FAILED); }
  };
  const sw = (r: MatrixRow, c: { id: string; label: string }, cell: MatrixCell) => (
    <Switch checked={cell.value} label={`${r.label} in ${c.label}`} disabled={offline} onToggle={() => void toggle(r.id, c.id, !cell.value)} />
  );
  const open = (r: MatrixRow) => data.channels.filter((c) => r.cells[c.id]?.applicable);

  return (
    <div class="matrix-wrap">
      <h3>{TITLE}</h3>
      <p class="muted">Kies welke gegevens van de kinderen de app verlaten.</p>
      {data.rows.length === 0 ? <p class="muted">Er zijn nog geen meldingen om in te stellen.</p> : phone ? (
        <div class="matrix-cards" role="group" aria-label={TITLE}>
          {data.rows.filter((r) => open(r).length > 0).map((r) => (
            <section class="matrix-card" key={r.id} aria-label={r.label}>
              <h4>{r.label}</h4>
              <ul class="rows">
                {open(r).map((c) => (
                  <li class="matrix-line" key={c.id}>
                    <div class="grow"><span class="matrix-chan">{c.label}</span>{HELP[c.id] ? <span class="matrix-help muted">{HELP[c.id]}</span> : null}</div>
                    <span class="matrix-state muted" aria-hidden="true">{r.cells[c.id]!.value ? "Aan" : "Uit"}</span>
                    {sw(r, c, r.cells[c.id]!)}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div class="matrix-scroll">
          <table class="matrix-table">
            <caption class="sr">{TITLE}</caption>
            <thead>
              <tr><th scope="col"><span class="sr">Soort</span></th>{data.channels.map((c) => <th scope="col" key={c.id}>{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.label}</th>
                  {data.channels.map((c) => {
                    const cell = r.cells[c.id]!;
                    return (
                      <td key={c.id}>
                        {cell.applicable ? sw(r, c, cell) : <button type="button" class="switch na" role="switch" aria-checked="false" disabled aria-disabled="true" aria-label="niet van toepassing">{"–"}</button>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p class="muted">Agenda + uitnodiging: geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan.</p>
          <p class="muted">Kanban: geldt voor nieuwe kaarten uit mail. Bestaande kaarten blijven staan.</p>
        </div>
      )}
      <div class="matrix-foot">
        {confirming
          ? (
            <div class="matrix-confirm" role="alertdialog" aria-label="Standaard herstellen">
              <p>Alle schakelaars terug naar de standaard?</p>
              <button type="button" class="btn primary" onClick={() => void restore()}>Ja, herstel</button>
              <button type="button" class="btn" ref={cancelBtn} onClick={() => { setConfirming(false); focusLater(restoreBtn); }}>Annuleren</button>
            </div>
          )
          : <button type="button" class="btn slim" ref={restoreBtn} disabled={offline} onClick={() => { setConfirming(true); focusLater(cancelBtn); }}>Standaard herstellen</button>}
      </div>
      <details class="matrix-log">
        <summary>Laatste wijzigingen</summary>
        {data.audit.length
          ? <ul class="rows">{data.audit.map((a, i) => <li key={`${a.at}-${i}`}>{auditLine(a, data)}</li>)}</ul>
          : <p class="muted">Nog geen wijzigingen.</p>}
      </details>
    </div>
  );
}
