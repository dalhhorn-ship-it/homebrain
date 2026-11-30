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
  accept(id: string, edit?: Record<string, unknown>): Promise<void>;
  discard(id: string): Promise<void>;
}

function Row({ item, kids, act }: { item: ReviewEntry; kids: Kid[]; act: Actions }) {
  const [editing, setEditing] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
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
  const edit = (e: Event) => { setOpener(openerOf(e)); setEditing(true); };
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
            <form class="form" onSubmit={(e) => { e.preventDefault(); void act.accept(item.id, buildEdit()); setEditing(false); }}>
              <h2>Voorstel aanpassen</h2>
              <label>Titel <input value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></label>
              {item.targetType !== "card" ? (
                <label>{item.needs === "newStart" ? "Nieuwe datum" : "Datum"} <input value={start} placeholder="JJJJ-MM-DD" onInput={(e) => setStart((e.target as HTMLInputElement).value)} /></label>
              ) : null}
              <label>Kind <select value={kidId} onChange={(e) => setKidId((e.target as HTMLSelectElement).value)}>
                <option value="">-</option>
                {kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select></label>
              <div class="form-actions">
                <button type="button" class="btn" onClick={close}>Annuleren</button>
                <button type="submit" class="btn primary">Opslaan en accepteren</button>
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
    try { await api(path, { method: "POST", body }); setFail(null); } catch { setFail("Dat lukte niet. Controleer de invoer."); }
    await reload();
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
