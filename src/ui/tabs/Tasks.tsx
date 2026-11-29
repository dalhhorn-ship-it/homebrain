import { useState } from "preact/hooks";
import type { Kid, Owner } from "../../core/model";
import { COLUMN_LABELS, COLUMNS, filterCards, groupByColumn, type CardView, type Column, type Me, type OwnerFilter } from "../../features/views/domain/views";
import { api, usePoll } from "../api";
import { Empty, ErrorNote, KidTag, Pill, TabFrame } from "../components";
import { formatDay, OWNER_LABELS } from "../format";
import type { SectionProps } from "../registry";

export interface TasksData { me: Me; kids: Kid[]; cards: CardView[] }
export interface TaskActions { move(id: string, column: Column): void; assign(id: string, owner: Owner): void }

const OWNER_FILTERS: { id: OwnerFilter; label: string }[] = [
  { id: "all", label: "Iedereen" }, { id: "mine", label: "Van mij" }, { id: "partner", label: "Partner" }, { id: "unassigned", label: "Zonder eigenaar" },
];

export function KanbanCard({ card, kids, me, actions }: { card: CardView; kids: Kid[]; me: Me; actions: TaskActions }) {
  return (
    <article class="kcard" draggable={true} onDragStart={(e) => e.dataTransfer?.setData("text/plain", card.id)}>
      <p>{card.title}</p>
      <div class="meta">
        <KidTag kids={kids} id={card.kidId} />
        {card.due ? <span class="mono muted">{formatDay(card.due)}</span> : null}
        <Pill tone={card.owner === "Unassigned" ? "caution" : card.owner === me ? "beacon" : undefined}>{card.owner === me ? "Ik" : OWNER_LABELS[card.owner]}</Pill>
      </div>
      <div class="meta">
        <label>
          <span class="sr">Verplaats {card.title}</span>
          <select value={card.column} onChange={(e) => actions.move(card.id, (e.currentTarget as HTMLSelectElement).value as Column)}>
            {COLUMNS.map((c) => <option key={c} value={c}>{COLUMN_LABELS[c]}</option>)}
          </select>
        </label>
        <label>
          <span class="sr">Eigenaar van {card.title}</span>
          <select value={card.owner} onChange={(e) => actions.assign(card.id, (e.currentTarget as HTMLSelectElement).value as Owner)}>
            {(["Dan", "Partner", "Unassigned"] as const).map((o) => <option key={o} value={o}>{o === me ? "Ik" : OWNER_LABELS[o]}</option>)}
          </select>
        </label>
      </div>
    </article>
  );
}

export function TasksView({ data, actions }: { data: TasksData; actions: TaskActions }) {
  const [owner, setOwner] = useState<OwnerFilter>("all");
  const [kidId, setKidId] = useState<string | null>(null);
  const [over, setOver] = useState<Column | null>(null);
  const groups = groupByColumn(filterCards(data.cards, { owner, kidId }, data.me));
  const total = data.cards.length;
  const sub = (
    <>
      <div class="filters" role="group" aria-label="Filters">
        {OWNER_FILTERS.map((f) => <button type="button" key={f.id} class="chip" aria-pressed={owner === f.id} onClick={() => setOwner(f.id)}>{f.label}</button>)}
        <button type="button" class="chip" aria-pressed={kidId === null} onClick={() => setKidId(null)}>Alle kinderen</button>
        {data.kids.map((k) => <button type="button" key={k.id} class="chip" aria-pressed={kidId === k.id} onClick={() => setKidId(k.id)}>{k.name}</button>)}
      </div>
    </>
  );
  return (
    <TabFrame sub={sub}>
      {total === 0 ? <Empty icon="✓">Nog geen taken. Taken uit schoolmail en je eigen plannen komen hier.</Empty> : (
        <div class="board">
          {COLUMNS.map((c) => (
            <section
              key={c} class={`col${over === c ? " over" : ""}`} aria-label={COLUMN_LABELS[c]}
              onDragOver={(e) => { e.preventDefault(); setOver(c); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer?.getData("text/plain"); if (id) actions.move(id, c); }}
            >
              <h3><span>{COLUMN_LABELS[c]}</span><span class="mono">{groups[c].length}</span></h3>
              {groups[c].length ? groups[c].map((card) => <KanbanCard key={card.id} card={card} kids={data.kids} me={data.me} actions={actions} />) : <p class="muted" style={{ padding: "var(--space-2)" }}>Leeg</p>}
            </section>
          ))}
        </div>
      )}
    </TabFrame>
  );
}

/** `openCardId`: card selected via quick-jump; a minimal read-only Taakdetails panel stands in until the HC-25 inspector. */
export function TasksTab(p: SectionProps & { openCardId?: string | null }) {
  const { data, error, reload } = usePoll<TasksData>("/views/tasks", p.onUnauthorized);
  const [fail, setFail] = useState<string | null>(null);
  const patch = async (id: string, body: object) => {
    try { await api(`/views/cards/${id}`, { method: "PATCH", body }); setFail(null); } catch { setFail("Opslaan mislukt. Probeer het opnieuw."); }
    await reload();
  };
  const actions: TaskActions = { move: (id, column) => void patch(id, { column }), assign: (id, owner) => void patch(id, { owner }) };
  const open = data?.cards.find((c) => c.id === p.openCardId);
  return (
    <div class="tab">
      <ErrorNote message={error ?? fail} />
      {data ? <TasksView data={data} actions={actions} /> : <p class="muted pad">Laden...</p>}
      {open ? <aside class="inspector" role="complementary" aria-label="Taakdetails"><h3>{open.title}</h3>{open.notes ? <p class="muted">{open.notes}</p> : null}</aside> : null}
    </div>
  );
}
