// HC-46 (ADR 0019): Meer > Instellingen > "Ouders". Up to two parents: address and an on/off switch ("Ontvangt mail en uitnodigingen").
// Who may sign in is managed elsewhere and not shown here. The last active parent cannot be switched off.
import { useState } from "preact/hooks";
import { api, ApiError, Unauthorized, usePoll } from "./api";
import { Switch } from "./components";
import type { Notify } from "./toast";

export interface ParentItem { owner: string; email: string; active: boolean }
export interface ParentsData { parents: ParentItem[]; audit: { at: string; by: string; parent: string; field: string; old: string | boolean | null; new: string | boolean | null }[] }

function Row({ p, onlyActive, save }: { p: ParentItem; onlyActive: boolean; save: (body: { owner: string; email?: string; active?: boolean }) => Promise<boolean> }) {
  const [email, setEmail] = useState(p.email);
  return (
    <li class="parent-row">
      <strong>{p.owner}</strong>
      <form onSubmit={(e) => { e.preventDefault(); void save({ owner: p.owner, email }); }}>
        <label>E-mail <input type="email" value={email} aria-label={`E-mail van ${p.owner}`} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} /></label>
        <button type="submit" class="btn slim" disabled={email.trim().toLowerCase() === p.email}>Opslaan</button>
      </form>
      <span class="muted">Ontvangt mail en uitnodigingen</span>
      <Switch checked={p.active} label={`${p.owner} ontvangt mail en uitnodigingen`} onToggle={() => { if (!(p.active && onlyActive)) void save({ owner: p.owner, active: !p.active }); }} />
      {p.active && onlyActive ? <span class="muted">De laatste actieve ouder kan niet uit.</span> : null}
    </li>
  );
}

export function ParentsSettings({ onUnauthorized, onNotice }: { onUnauthorized?: () => void; onNotice?: Notify }) {
  const poll = usePoll<ParentsData>("/settings/parents", onUnauthorized);
  const [mine, setMine] = useState<{ base: unknown; d: ParentsData } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const data = mine && mine.base === poll.data ? mine.d : (poll.data && Array.isArray(poll.data.parents) ? poll.data : null);
  if (!data) return <div class="card"><h3>Ouders</h3><p class="muted">{poll.error ? "Ouders laden lukte niet." : "Laden..."}</p></div>;
  const save = async (body: { owner: string; email?: string; active?: boolean }): Promise<boolean> => {
    setMsg(null);
    try {
      const res = await api<ParentsData>("/settings/parents", { method: "PUT", body });
      setMine({ base: poll.data, d: res });
      setMsg("Opgeslagen."); onNotice?.("Opgeslagen.");
      return true;
    } catch (e) {
      if (e instanceof Unauthorized) onUnauthorized?.();
      else setMsg(e instanceof ApiError && e.detail ? e.detail : "Opslaan lukte niet. Probeer het opnieuw.");
      return false;
    }
  };
  const active = data.parents.filter((p) => p.active).length;
  return (
    <div class="parents-wrap">
      <h3>Ouders</h3>
      <p class="muted">Alleen actieve ouders krijgen mail en uitnodigingen. Wie mag inloggen wordt elders beheerd.</p>
      {active === 0 ? <p>Geen actieve ouder: er wordt niets verstuurd.</p> : null}
      <ul class="rows">{data.parents.map((p) => <Row key={`${p.owner}:${p.email}:${p.active}`} p={p} onlyActive={active === 1} save={save} />)}</ul>
      {msg ? <p role="status">{msg}</p> : null}
    </div>
  );
}
