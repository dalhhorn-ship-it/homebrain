// HC-46 (ADR 0019), shown in the Gezin section of Instellingen (HC-62): up to two parents, each with an address and an on/off switch.
// Who may sign in is managed elsewhere and not shown here. The last active parent cannot be switched off. The address saves on blur or Enter.
import { useRef, useState } from "preact/hooks";
import { api, ApiError, Unauthorized, usePoll } from "./api";
import { Switch } from "./components";
import { SectionState } from "./settings-state";
import type { Notify } from "./toast";

export interface ParentItem { owner: string; email: string; active: boolean }
export interface ParentsData { parents: ParentItem[]; audit: { at: string; by: string; parent: string; field: string; old: string | boolean | null; new: string | boolean | null }[] }
type Save = (body: { owner: string; email?: string; active?: boolean }) => Promise<{ ok: boolean; detail?: string }>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BAD_EMAIL = "Dit is geen geldig e-mailadres.";
export const LAST_ACTIVE = "Er moet minimaal één ouder actief blijven.";

function Row({ p, onlyActive, save, offline }: { p: ParentItem; onlyActive: boolean; save: Save; offline: boolean }) {
  const [email, setEmail] = useState(p.email);
  const [err, setErr] = useState<string | null>(null);
  const busy = useRef(false);
  const lastActive = p.active && onlyActive;
  const commit = async () => {
    const v = email.trim();
    if (v.toLowerCase() === p.email) { setErr(null); return; }
    if (!EMAIL.test(v)) { setErr(BAD_EMAIL); return; }
    if (busy.current || offline) return;
    busy.current = true;
    const r = await save({ owner: p.owner, email: v });
    busy.current = false;
    setErr(r.ok ? null : r.detail ?? null);
  };
  const id = `parent-${p.owner}`;
  return (
    <li class="parent-row">
      <strong>{p.owner}</strong>
      <div class="parent-field">
        <label class="sr" for={`${id}-mail`}>E-mail van {p.owner}</label>
        <input id={`${id}-mail`} type="email" inputMode="email" autoComplete="off" value={email} placeholder="E-mailadres" disabled={offline} aria-invalid={err ? "true" : undefined} aria-describedby={err ? `${id}-err` : undefined}
          onInput={(e) => setEmail((e.target as HTMLInputElement).value)} onBlur={() => void commit()} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void commit(); } }} />
        {err ? <p class="field-error" id={`${id}-err`}>{err}</p> : null}
      </div>
      <div class="parent-switch">
        <span class="muted">Ontvangt mail en uitnodigingen</span>
        <Switch checked={p.active} label={`${p.owner} ontvangt mail en uitnodigingen`} disabled={offline || lastActive} onToggle={() => { if (!lastActive) void save({ owner: p.owner, active: !p.active }); }} />
      </div>
      {lastActive ? <p class="muted parent-hint">{LAST_ACTIVE}</p> : null}
    </li>
  );
}

export function ParentsSettings({ onUnauthorized, onNotice, offline = false }: { onUnauthorized?: () => void; onNotice?: Notify; offline?: boolean }) {
  const poll = usePoll<ParentsData>("/settings/parents", onUnauthorized);
  const [mine, setMine] = useState<{ base: unknown; d: ParentsData } | null>(null);
  const data = mine && mine.base === poll.data ? mine.d : (poll.data && Array.isArray(poll.data.parents) ? poll.data : null);
  const head = <h3>Ouders</h3>;
  if (!data) return <div class="parents-wrap">{head}<SectionState name="Ouders" error={!!poll.error} onRetry={poll.reload} /></div>;
  const save: Save = async (body) => {
    try {
      const res = await api<ParentsData>("/settings/parents", { method: "PUT", body });
      if (res && Array.isArray(res.parents)) setMine({ base: poll.data, d: res }); else void poll.reload();
      onNotice?.("Opgeslagen.");
      return { ok: true };
    } catch (e) {
      if (e instanceof Unauthorized) { onUnauthorized?.(); return { ok: false }; }
      const detail = e instanceof ApiError && e.detail ? e.detail : undefined;
      if (body.email !== undefined && detail) return { ok: false, detail }; // an address the server refuses: said under the field
      onNotice?.("Opslaan lukte niet. Probeer het opnieuw.");
      return { ok: false };
    }
  };
  const active = data.parents.filter((p) => p.active).length;
  return (
    <div class="parents-wrap">
      {head}
      <p class="muted">Alleen actieve ouders krijgen mail en uitnodigingen. Wie mag inloggen wordt elders beheerd.</p>
      {data.parents.length === 0 ? <p class="muted">Nog geen ouders ingesteld.</p> : null}
      {data.parents.length > 0 && active === 0 ? <p>Geen actieve ouder: er wordt niets verstuurd.</p> : null}
      <ul class="rows">{data.parents.map((p) => <Row key={`${p.owner}:${p.email}:${p.active}`} p={p} onlyActive={active === 1} save={save} offline={offline} />)}</ul>
    </div>
  );
}
