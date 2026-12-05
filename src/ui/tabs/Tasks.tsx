import { Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Kid, Owner } from "../../core/model";
import { systemClock, todayLocal } from "../../platform/clock";
import { COLUMN_LABELS, COLUMNS, groupByColumn, type CardView, type Column, type Me } from "../../features/views/domain/views";
import { api, usePoll } from "../api";
import { useBackLayer } from "../history";
import { Empty, ErrorNote, Loading, TabFrame, TaskRow } from "../components";
import type { Notify } from "../toast";
import { useRowOps, type RowOps } from "../row-ops";
import { OWNER_LABELS } from "../format";
import type { SectionProps } from "../registry";
import { applyFilters, applyPatch, DEADLINE_LABELS, inScope, noticeFor, NO_FILTERS, type CardPatch, type Deadline, type Filters, type Scope } from "./board";
import { CardMenu, InlineCreate, Inspector, KanbanCard, type CardHandlers, type MenuState } from "./TaskBoard";

export interface TasksData { me: Me; kids: Kid[]; cards: CardView[] }
export interface TaskActions { patch(id: string, patch: CardPatch): void | Promise<boolean>; create(title: string, column: Column, owner: Owner): void }
export type TasksViewMode = "bord" | "lijst";

const SCOPES: { id: Scope; label: string }[] = [{ id: "mine", label: "Mijn taken" }, { id: "unassigned", label: "Niet toegewezen" }, { id: "all", label: "Alles" }];
const COLUMN_ICONS: Record<Column, string> = { inbox: "○", todo: "◔", doing: "◑", done: "●" };
const plural = (n: number) => `${n} taken`; // always "taken": the labelled contract is "<Kolom>, N taken"
const OWNER_OPTIONS: Owner[] = ["Dan", "Partner", "Unassigned"];

interface DropAt { col: Column; after: string | null }

interface PillPos { left: number; top: number }
/** Menu position (fixed, so the sub-bar's horizontal scroll cannot clip it): under the chip, kept inside the viewport. */
const placeMenu = (e: Event): PillPos => {
  const r = (e.currentTarget as HTMLElement | null)?.getBoundingClientRect?.();
  const w = typeof window === "undefined" ? 1024 : window.innerWidth;
  return { left: Math.max(8, Math.min(r?.left ?? 8, w - 216)), top: (r?.bottom ?? 0) + 4 };
};

function FilterPill({ name, value, open, pos, options, onToggle, onPick }: {
  name: string; value: string | null; open: boolean; pos: PillPos | null; options: { id: string; label: string }[]; onToggle(e: Event): void; onPick(id: string | null): void;
}) {
  const at = pos ?? { left: 8, top: 0 };
  return (
    <span class="pillwrap">
      <button type="button" class="chip" aria-pressed={value !== null} aria-haspopup="menu" aria-expanded={open} onClick={(e) => onToggle(e)}>{value ? `${name}: ${value}` : name}</button>
      {value ? <button type="button" class="chip clear-x" aria-label={`Filter ${name} wissen`} onClick={() => onPick(null)}>✕</button> : null}
      {open ? (
        <div class="menu" role="menu" aria-label={`Filter ${name}`} style={{ left: `${at.left}px`, top: `${at.top}px`, maxHeight: `calc(100vh - ${at.top + 12}px)` }}>
          {options.map((o) => <button type="button" role="menuitem" key={o.id} onClick={() => onPick(o.id)}>{o.label}</button>)}
        </div>
      ) : null}
    </span>
  );
}

export function TasksView({ data, actions, view = "bord", onView, openCardId = null, onNotice, initialScope = null, rows }: {
  data: TasksData; actions: TaskActions; view?: TasksViewMode; onView?: (v: TasksViewMode) => void; openCardId?: string | null; onNotice?: Notify; initialScope?: Scope | null; /** HC-61: swipe / sheet / Delete key on the list rows. */ rows?: RowOps;
}) {
  const [today] = useState(() => todayLocal(systemClock));
  const [scope, setScope] = useState<Scope>(initialScope ?? "all");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [pill, setPill] = useState<string | null>(null);
  const [pillPos, setPillPos] = useState<PillPos | null>(null);
  const [showDone, setShowDone] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState<string | null>(openCardId);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [creating, setCreating] = useState<Column | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropAt | null>(null);
  const { me, kids } = data;
  useBackLayer(open !== null, () => setOpen(null)); // browser Back closes the task drawer before the app is left

  useEffect(() => {
    if (!pill) return undefined;
    const close = () => setPill(null); // the menu is placed with fixed coordinates: it must not float away from its chip
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true); // capture: the sub-bar scrolls, scroll does not bubble
    return () => { window.removeEventListener("resize", close); document.removeEventListener("scroll", close, true); };
  }, [pill]);

  useEffect(() => {
    if (!open && !menu && !pill) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (menu) setMenu(null); else if (pill) setPill(null); else setOpen(null); };
    const down = (e: Event) => {
      const t = e.target as Element | null;
      if (menu && !t?.closest?.(".menu")) setMenu(null);
      if (pill && !t?.closest?.(".pillwrap")) setPill(null);
      if (open && !menu && !t?.closest?.(".drawer, .kcard, .menu")) setOpen(null);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", down);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", down); };
  }, [open, menu, pill]);

  const shown = applyFilters(data.cards.filter((c) => inScope(c, scope, me)), filters, today).filter((c) => showDone || c.column !== "done");
  const groups = groupByColumn(shown);
  const columns = COLUMNS.filter((c) => showDone || c !== "done");
  const openCard = open ? data.cards.find((c) => c.id === open) ?? null : null;
  const menuCard = menu ? data.cards.find((c) => c.id === menu.id) ?? null : null;
  /** Every change a parent makes by hand goes through here: it says what happened and offers to undo it. */
  const act = (id: string, p: CardPatch) => {
    const prev = data.cards.find((c) => c.id === id);
    const n = prev && onNotice ? noticeFor(prev, p, me) : null;
    const r = actions.patch(id, p);
    // Confirm only after the save worked; a failed save was already reverted, so say so instead.
    const done = (ok: boolean) => { if (!ok) onNotice?.("Dat lukte niet"); else if (n) onNotice?.(n.text, () => void actions.patch(id, n.restore)); };
    if (r instanceof Promise) void r.then(done); else done(true);
  };
  const setFilter = (f: Partial<Filters>) => { setFilters({ ...filters, ...f }); setPill(null); };
  const togglePill = (id: string, e: Event) => { setPillPos(placeMenu(e)); setPill(pill === id ? null : id); };

  const lastOf = (col: Column) => { const l = groups[col].filter((c) => c.id !== drag); return l.length ? l[l.length - 1]!.id : null; };
  const aim = (col: Column, after: string | null) => setDrop((p) => (p && p.col === col && p.after === after ? p : { col, after }));
  const handlers: CardHandlers = {
    onOpen: (id) => { setMenu(null); setOpen(id); },
    onMenu: (id, x, y, mode) => setMenu({ id, x, y, mode }),
    onDragStart: (id, e) => { e.dataTransfer?.setData("text/plain", id); if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"; setDrag(id); },
    onDragEnd: () => { setDrag(null); setDrop(null); },
    onDragOverCard: (id, e) => {
      if (!drag) return;
      e.preventDefault(); e.stopPropagation();
      const card = shown.find((c) => c.id === id);
      if (!card || id === drag) return;
      const list = groups[card.column].filter((c) => c.id !== drag);
      const i = list.findIndex((c) => c.id === id);
      const r = e.currentTarget?.getBoundingClientRect?.();
      const upper = r && typeof e.clientY === "number" ? e.clientY < r.top + r.height / 2 : false;
      aim(card.column, upper ? (list[i - 1]?.id ?? null) : id);
    },
  };
  const dropOn = (col: Column, e: any) => {
    e.preventDefault();
    const id = e.dataTransfer?.getData("text/plain") || drag;
    const after = drop && drop.col === col ? drop.after : lastOf(col);
    setDrag(null); setDrop(null);
    if (id) actions.patch(id, { column: col, placeAfter: after === id ? null : after });
  };

  const counts = Object.fromEntries(SCOPES.map((s) => [s.id, data.cards.filter((c) => inScope(c, s.id, me)).length])) as Record<Scope, number>;
  const kidName = kids.find((k) => k.id === filters.kidId)?.name ?? null;
  const sub = (
    <>
      <div class="filters" role="group" aria-label="Bereik">
        {SCOPES.map((s) => <button type="button" key={s.id} class="chip" aria-pressed={scope === s.id} onClick={() => setScope(s.id)}>{s.label} <span class="mono">{counts[s.id]}</span></button>)}
      </div>
      <div class="seg" role="group" aria-label="Weergave">
        <button type="button" aria-pressed={view === "bord"} onClick={() => onView?.("bord")}>Bord</button>
        <button type="button" aria-pressed={view === "lijst"} onClick={() => onView?.("lijst")}>Lijst</button>
      </div>
      <div class="filters" role="group" aria-label="Filters">
        <FilterPill name="Kind" value={kidName} open={pill === "kind"} pos={pillPos} options={kids.map((k) => ({ id: k.id, label: k.name }))} onToggle={(e) => togglePill("kind", e)} onPick={(id) => setFilter({ kidId: id })} />
        <FilterPill name="Eigenaar" value={filters.owner ? OWNER_LABELS[filters.owner] ?? null : null} open={pill === "eigenaar"} pos={pillPos} options={OWNER_OPTIONS.map((o) => ({ id: o, label: OWNER_LABELS[o]! }))} onToggle={(e) => togglePill("eigenaar", e)} onPick={(id) => setFilter({ owner: id as Owner | null })} />
        <FilterPill name="Deadline" value={filters.deadline ? DEADLINE_LABELS[filters.deadline] : null} open={pill === "deadline"} pos={pillPos} options={(Object.keys(DEADLINE_LABELS) as Deadline[]).map((d) => ({ id: d, label: DEADLINE_LABELS[d] }))} onToggle={(e) => togglePill("deadline", e)} onPick={(id) => setFilter({ deadline: id as Deadline | null })} />
        <button type="button" class="chip" role="switch" aria-checked={showDone} onClick={() => setShowDone(!showDone)}>Klaar tonen</button>
      </div>
    </>
  );

  const board = (
    <div class="board" data-dragging={drag ? "true" : undefined}>
      {columns.map((c) => {
        const cards = groups[c];
        const label = COLUMN_LABELS[c];
        const isCollapsed = c === "done" && collapsed;
        const ph = <div class="drop-ph" aria-hidden="true" />;
        return (
          <section
            key={c} class={`col${isCollapsed ? " collapsed" : ""}${!cards.length && creating !== c && !isCollapsed ? " is-empty" : ""}${drag && drop?.col === c ? " over" : ""}`} aria-label={`${label}, ${plural(cards.length)}`}
            onDragOver={(e) => { if (!drag) return; e.preventDefault(); aim(c, lastOf(c)); }}
            onDragLeave={(e) => { if (drop?.col === c && !(e.currentTarget as HTMLElement).contains?.(e.relatedTarget as Node | null)) setDrop(null); }}
            onDrop={(e) => dropOn(c, e)}
          >
            {isCollapsed ? (
              <button type="button" class="strip" aria-label="Klaar uitklappen" aria-expanded={false} onClick={() => setCollapsed(false)}>
                <span class="rot">{label} <span class="mono">{cards.length}</span></span>
              </button>
            ) : (
              <>
                <header class="col-head">
                  <span class="ico" aria-hidden="true">{COLUMN_ICONS[c]}</span>
                  <h3>{label}</h3>
                  <span class="mono count">{cards.length}</span>
                  <span class="spacer" />
                  {c === "done" ? <button type="button" class="icon-btn" aria-label="Klaar inklappen" aria-expanded={true} onClick={() => setCollapsed(true)}>‹</button> : null}
                  <button type="button" class="icon-btn" aria-label={`Taak toevoegen in ${label}`} onClick={() => { setCreating(c); setOpen(null); }}>+</button>
                </header>
                <div class="col-body">
                  {creating === c ? <InlineCreate label={label} onCancel={() => setCreating(null)} onSave={(t) => { setCreating(null); actions.create(t, c, scope === "unassigned" ? "Unassigned" : me); }} /> : null}
                  {drag && drop?.col === c && drop.after === null ? ph : null}
                  {cards.length === 0 && !(drag && drop?.col === c) && creating !== c ? <p class="muted empty-col">Leeg</p> : null}
                  {cards.map((card) => (
                    <Fragment key={card.id}>
                      <KanbanCard card={card} kids={kids} today={today} selected={open === card.id} dragging={drag === card.id} h={handlers} />
                      {drag && drop?.col === c && drop.after === card.id ? ph : null}
                    </Fragment>
                  ))}
                </div>
              </>
            )}
          </section>
        );
      })}
    </div>
  );

  const list = (
    <div class="tasklist">
      {columns.map((c) => groups[c].length ? (
        <section key={c} aria-label={`${COLUMN_LABELS[c]} lijst`}>
          <h3 class="list-h">{COLUMN_LABELS[c]} <span class="mono">{groups[c].length}</span></h3>
          <ul class="rows">
            {groups[c].map((card) => (
              <TaskRow key={card.id} card={card} kids={kids} me={me} today={today}
                onTick={(id, done) => act(id, { column: done ? "done" : "todo" })}
                onAssign={(id, owner) => act(id, { owner })} rows={rows} />
            ))}
          </ul>
        </section>
      ) : null)}
    </div>
  );

  return (
    <TabFrame sub={sub}>
      {data.cards.length === 0 ? <Empty icon="✓">Nog geen taken. Taken uit schoolmail en je eigen plannen komen hier.</Empty> : (
        <div class="kanban">
          {view === "lijst" ? list : board}
          {openCard ? <Inspector key={openCard.id} card={openCard} kids={kids} onPatch={(p) => act(openCard.id, p)} onClose={() => setOpen(null)} /> : null}
        </div>
      )}
      {menu && menuCard ? <CardMenu menu={menu} card={menuCard} onPatch={(p) => act(menu.id, p)} onClose={() => setMenu(null)} /> : null}
    </TabFrame>
  );
}

interface Op { opId: number; id: string; patch: CardPatch }

/** `openCardId`: card selected via quick-jump; it opens in the inspector drawer. `view`/`onView`: Bord|Lijst lifted to the shell. */
export function TasksTab(p: SectionProps & { openCardId?: string | null; initialScope?: Scope | null; view?: TasksViewMode; onView?: (v: TasksViewMode) => void; onNotice?: Notify }) {
  const { data, error, reload } = usePoll<TasksData>("/views/tasks", p.onUnauthorized);
  const [fail, setFail] = useState<string | null>(null);
  const [ops, setOps] = useState<Op[]>([]);
  const [localView, setLocalView] = useState<TasksViewMode>("bord");
  const seq = useRef(0);

  const patch = async (id: string, body: CardPatch) => {
    const opId = ++seq.current;
    setOps((o) => [...o, { opId, id, patch: body }]);
    let ok = true;
    try { await api(`/views/cards/${id}`, { method: "PATCH", body }); setFail(null); }
    catch { ok = false; setFail("Opslaan mislukt. Probeer het opnieuw."); setOps((o) => o.filter((x) => x.opId !== opId)); }
    await reload();
    setOps((o) => o.filter((x) => x.opId !== opId));
    return ok;
  };
  const create = async (title: string, column: Column, owner: Owner) => {
    try { await api("/views/cards", { method: "POST", body: { title, column, owner } }); setFail(null); } catch { setFail("Opslaan mislukt. Probeer het opnieuw."); }
    await reload();
  };
  const actions: TaskActions = { patch: (id, b) => patch(id, b), create: (t, c, o) => void create(t, c, o) };
  const rowOps = useRowOps({ notify: p.onNotice, reload, setDone: (c, _done, column) => patch(c.id, { column: column as Column }) });
  const shown = data ? { ...data, cards: ops.reduce((cards, o) => applyPatch(cards, o.id, o.patch), data.cards).filter((c) => !rowOps.hidden.has(c.id)) } : null;
  return (
    <div class="tab">
      <ErrorNote message={data ? error : null} />
      {fail ? <p class="error" role="status">{fail}</p> : null}
      {shown ? <TasksView data={shown} actions={actions} view={p.view ?? localView} onView={p.onView ?? setLocalView} openCardId={p.openCardId} initialScope={p.initialScope} onNotice={p.onNotice} rows={rowOps.ops} /> : <Loading error={error} onRetry={reload} />}
    </div>
  );
}
