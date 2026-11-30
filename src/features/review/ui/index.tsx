// UI contribution of the review feature: the "Controleren" queue in the Meer tab.
import { useState } from "preact/hooks";
import type { Kid } from "../../../core/model";
import { api, usePoll } from "../../../ui/api";
import { Empty, ErrorNote } from "../../../ui/components";
import { openerOf, Sheet } from "../../../ui/sheet";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { ReviewEntry } from "../domain/review";

export interface ReviewData { items: ReviewEntry[] }

export interface Actions {
  /** `false` = the request failed (undefined counts as success). */
  accept(id: string, edit?: Record<string, unknown>): Promise<boolean | void>;
  discard(id: string): Promise<boolean | void>;
}

function Row({ item, kids, act }: { item: ReviewEntry; kids: Kid[]; act: Actions }) {
  const [editing, setEditing] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [start, setStart] = useState(item.needs === "newStart" ? "" : item.proposed?.start ?? "");
  const [kidId, setKidId] = useState(item.proposed?.kidId ?? "");
  const needsDate = item.needs === "date";
  const buildEdit = () => {
    const e: Record<string, unknown> = {};
    if (title !== item.title || needsDate) e.title = title;
    if (start && start !== item.proposed?.start) e.start = start;
    if (kidId && kidId !== (item.proposed?.kidId ?? "")) e.kidId = kidId;
    return e;
  };
  const edit = (e: Event) => { setOpener(openerOf(e)); setSaveError(null); setEditing(true); };
  /** Saves from the sheet: it stays open with the error inside when the save fails, and closes (focus returns) when it worked. */
  const submit = async (close: () => void) => {
    setBusy(true);
    setSaveError(null);
    const ok = await act.accept(item.id, buildEdit()).catch(() => false);
    setBusy(false);
    if (ok === false) setSaveError("Dat lukte niet. Controleer de invoer en probeer het opnieuw.");
    else close();
  };
  return (
    <li class="review-row" style={{ display: "block" }}>
      <div><strong>{item.title}</strong> <span class="muted">{item.reasonLabel}</span></div>
      {item.proposed?.start ? <div class="mono muted">{item.proposed.start}</div> : null}
      {item.targetMissing ? <div class="muted">Het bijbehorende item bestaat niet meer.</div> : null}
      {item.mail ? <div><a href={item.mail.href} target="_blank" rel="noopener noreferrer">{item.mail.label}</a></div> : null}
      {item.sources.map((s) => <div key={s.ref} class="muted">Bron: {s.kind}</div>)}
      <div class="form-actions">
        {item.needs === null ? <button type="button" class="btn" onClick={() => void act.accept(item.id)}>Accepteren</button> : null}
        <button type="button" class="btn" onClick={edit}>Aanpassen</button>
        <button type="button" class="btn" onClick={() => void act.discard(item.id)}>Weggooien</button>
      </div>
      {editing ? (
        <Sheet label="Aanpassen" opener={opener} onClose={() => setEditing(false)}>
          {(close) => (
            <form class="form" onSubmit={(e) => { e.preventDefault(); void submit(close); }}>
              <h2>Voorstel aanpassen</h2>
              <label>Titel <input value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></label>
              {item.targetType !== "card" ? (
                <label>{item.needs === "newStart" ? "Nieuwe datum" : "Datum"} <input value={start} placeholder="JJJJ-MM-DD" onInput={(e) => setStart((e.target as HTMLInputElement).value)} /></label>
              ) : null}
              <label>Kind <select value={kidId} onChange={(e) => setKidId((e.target as HTMLSelectElement).value)}>
                <option value="">-</option>
                {kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select></label>
              {saveError ? <p class="error" role="alert">{saveError}</p> : null}
              <div class="form-actions">
                <button type="button" class="btn" onClick={close}>Annuleren</button>
                <button type="submit" class="btn primary" disabled={busy}>Opslaan en accepteren</button>
              </div>
            </form>
          )}
        </Sheet>
      ) : null}
    </li>
  );
}

export function ReviewQueueView({ data, kids, act }: { data: ReviewData; kids: Kid[]; act: Actions }) {
  if (!data.items.length) return <Empty>Niets te controleren. Alles is bijgewerkt.</Empty>;
  return <ul class="rows card">{data.items.map((i) => <Row key={i.id} item={i} kids={kids} act={act} />)}</ul>;
}

function ReviewQueue(p: SectionProps) {
  const { data, error, reload } = usePoll<ReviewData>("/review", p.onUnauthorized);
  const kids = usePoll<{ kids: Kid[] }>("/views/tasks", p.onUnauthorized, 60000).data?.kids ?? [];
  const [fail, setFail] = useState<string | null>(null);
  const run = async (path: string, body: unknown) => {
    let ok = true;
    try { await api(path, { method: "POST", body }); setFail(null); } catch { ok = false; setFail("Dat lukte niet. Controleer de invoer."); }
    await reload();
    return ok;
  };
  const act: Actions = {
    accept: (id, edit) => run(`/review/${id}/accept`, edit && Object.keys(edit).length ? { edit } : {}),
    discard: (id) => run(`/review/${id}/discard`, {}),
  };
  return <div><ErrorNote message={error ?? fail} />{data ? <ReviewQueueView data={data} kids={kids} act={act} /> : <p class="muted">Laden...</p>}</div>;
}

export const ui: UiContribution = {
  meerSections: [{ id: "controleren", title: "Controleren", order: 10, component: ReviewQueue }],
};
