// Kanban pieces for the Taken tab: card, inline create, inspector drawer, popup menu.
import { useRef, useState } from "preact/hooks";
import type { Kid, Owner } from "../../core/model";
import { COLUMN_LABELS, COLUMNS, type CardView, type Column } from "../../features/views/domain/views";
import { isLate, KidTag, LateMark, MailAnchor, TestSub } from "../components";
import { formatDay, OWNER_LABELS } from "../format";
import type { CardPatch } from "./board";

export const KIND_NAMES: Record<string, string> = { taak: "Taak", oefenen: "Oefenen", meenemen: "Meenemen" };
export const LONG_PRESS_MS = 500;
const OWNERS: Owner[] = ["Dan", "Partner", "Unassigned"];

export interface MenuState { id: string; x: number; y: number; mode: "assign" | "ctx" }

/** Viewport point of an element or pointer event (the test renderer has no layout, so fall back to 0). */
export const pointOf = (e: any): { x: number; y: number } => {
  const r = e.currentTarget?.getBoundingClientRect?.();
  return typeof e.clientX === "number" ? { x: e.clientX, y: e.clientY } : r ? { x: r.left, y: r.bottom } : { x: 0, y: 0 };
};

export const Avatar = ({ owner }: { owner: Owner }) => (
  <span class="avatar static" data-owner={owner} title={OWNER_LABELS[owner]}>{OWNER_LABELS[owner].slice(0, 1)}</span>
);

export interface CardHandlers {
  onOpen(id: string): void;
  onMenu(id: string, x: number, y: number, mode: MenuState["mode"]): void;
  onDragStart(id: string, e: any): void;
  onDragEnd(): void;
  onDragOverCard(id: string, e: any): void;
}

export function KanbanCard({ card, kids, today, selected, dragging, h }: { card: CardView; kids: Kid[]; today?: string; selected: boolean; dragging: boolean; h: CardHandlers }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressed = useRef(false);
  const cancel = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  return (
    <article
      class={`kcard${selected ? " selected" : ""}${dragging ? " dragging" : ""}`} draggable={true}
      onClick={() => { if (pressed.current) { pressed.current = false; return; } h.onOpen(card.id); }}
      onContextMenu={(e) => { e.preventDefault(); h.onMenu(card.id, (e as any).clientX ?? 0, (e as any).clientY ?? 0, "ctx"); }}
      onTouchStart={(e) => {
        const t = (e as any).touches?.[0]; cancel(); pressed.current = false;
        timer.current = setTimeout(() => { pressed.current = true; h.onMenu(card.id, t?.clientX ?? 0, t?.clientY ?? 0, "ctx"); }, LONG_PRESS_MS);
      }}
      onTouchMove={cancel} onTouchEnd={cancel} onTouchCancel={cancel}
      onDragStart={(e) => { cancel(); h.onDragStart(card.id, e); }} onDragEnd={() => h.onDragEnd()}
      onDragOver={(e) => h.onDragOverCard(card.id, e)}
    >
      <p class="ktitle">{card.title}</p>
      <TestSub day={card.testDay} />
      <div class="kfoot">
        <span class="kmeta">
          <span class="kind">{KIND_NAMES[card.type] ?? card.type}</span>
          <KidTag kids={kids} id={card.kidId} />
          {card.due ? <span class="mono muted">{formatDay(card.due)}</span> : null}
          {isLate(card, today) ? <LateMark /> : null}
          {card.mail ? <MailAnchor link={card.mail} /> : null}
        </span>
        {card.owner === "Unassigned"
          ? <button type="button" class="assign-slot" onClick={(e) => { e.stopPropagation(); const p = pointOf(e); h.onMenu(card.id, p.x, p.y, "assign"); }}>Wijs toe</button>
          : <Avatar owner={card.owner} />}
      </div>
    </article>
  );
}

/** Inline create at the top of a column: Enter saves, Escape cancels, leaving the field saves what was typed (never silently dropped). */
export function InlineCreate({ label, onSave, onCancel }: { label: string; onSave(title: string): void; onCancel(): void }) {
  const settled = useRef(false);
  const finish = (value: unknown, save: boolean) => {
    if (settled.current) return;
    settled.current = true;
    const v = String(value ?? "").trim();
    if (save && v) onSave(v); else onCancel();
  };
  return (
    <input
      type="text" class="kcreate" placeholder="Nieuwe taak" aria-label={`Nieuwe taak in ${label}`}
      ref={(el) => { if (el && typeof el.focus === "function") el.focus(); }}
      onKeyDown={(e) => {
        if ((e as any).isComposing) return;
        if (e.key === "Enter") finish((e.currentTarget as HTMLInputElement).value, true);
        else if (e.key === "Escape") finish("", false);
      }}
      onBlur={(e) => {
        // The window or tab lost focus (not the field): keep the half-typed text, it is saved or cancelled when the field itself loses focus.
        if (typeof document !== "undefined" && typeof document.hasFocus === "function" && !document.hasFocus()) return;
        finish((e.currentTarget as HTMLInputElement).value, true);
      }}
    />
  );
}

export function Inspector({ card, kids, onPatch, onClose }: { card: CardView; kids: Kid[]; onPatch(p: CardPatch): void; onClose(): void }) {
  const [title, setTitle] = useState(card.title);
  const [notes, setNotes] = useState(card.notes);
  const val = (e: Event) => (e.currentTarget as HTMLInputElement).value;
  return (
    <aside class="drawer" role="complementary" aria-label="Taakdetails">
      <div class="drawer-head">
        <select aria-label="Status" value={card.column} onChange={(e) => onPatch({ column: val(e) as Column })}>
          {COLUMNS.map((c) => <option key={c} value={c}>{COLUMN_LABELS[c]}</option>)}
        </select>
        <select aria-label="Eigenaar" value={card.owner} onChange={(e) => onPatch({ owner: val(e) as Owner })}>
          {OWNERS.map((o) => <option key={o} value={o}>{OWNER_LABELS[o]}</option>)}
        </select>
        <button type="button" class="icon-btn" aria-label="Sluiten" onClick={onClose}>✕</button>
      </div>
      <label class="field"><span>Titel</span>
        <input
          type="text" value={title} onInput={(e) => setTitle(val(e))}
          onKeyDown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur?.(); }}
          onBlur={(e) => { const v = val(e).trim(); if (v && v !== card.title) onPatch({ title: v }); }}
        />
      </label>
      <label class="field"><span>Notities</span>
        <textarea rows={5} value={notes} onInput={(e) => setNotes(val(e))} onBlur={(e) => { const v = val(e); if (v !== card.notes) onPatch({ notes: v }); }} />
      </label>
      <label class="field"><span>Deadline</span>
        <input type="date" value={card.due ?? ""} onChange={(e) => onPatch({ due: val(e) || null })} />
      </label>
      <label class="field"><span>Kind</span>
        <select value={card.kidId ?? ""} onChange={(e) => onPatch({ kidId: val(e) || null })}>
          <option value="">Geen kind</option>
          {kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
        </select>
      </label>
      {card.mail ? <p><MailAnchor link={card.mail} /></p> : null}
      <p class="muted source">Bron: {card.source ? <span>{card.source.label}</span> : <span>Zelf toegevoegd</span>}</p>
    </aside>
  );
}

/** Popup next to a card: the owner chooser ("Wijs toe") or the full context menu. */
export function CardMenu({ menu, card, onPatch, onClose }: { menu: MenuState; card: CardView; onPatch(p: CardPatch): void; onClose(): void }) {
  const w = typeof window === "undefined" ? 1024 : window.innerWidth;
  const hgt = typeof window === "undefined" ? 768 : window.innerHeight;
  const style = { left: `${Math.max(4, Math.min(menu.x, w - 230))}px`, top: `${Math.max(4, Math.min(menu.y, hgt - (menu.mode === "ctx" ? 330 : 120)))}px` };
  const pick = (p: CardPatch) => { onClose(); onPatch(p); };
  const owner = (o: Owner) => <button type="button" role="menuitem" key={o} aria-current={card.owner === o} onClick={() => pick({ owner: o })}>{OWNER_LABELS[o]}</button>;
  if (menu.mode === "assign") return <div class="menu" role="menu" style={style} aria-label="Wijs toe">{owner("Dan")}{owner("Partner")}</div>;
  return (
    <div class="menu" role="menu" style={style} aria-label="Kaartmenu">
      <p class="menu-h">Verplaats naar</p>
      {COLUMNS.map((c) => <button type="button" role="menuitem" key={c} aria-current={card.column === c} onClick={() => pick({ column: c })}>{COLUMN_LABELS[c]}</button>)}
      <p class="menu-h">Wijs toe aan</p>
      {OWNERS.map(owner)}
      <p class="menu-h">Deadline instellen</p>
      <input type="date" aria-label="Deadline" value={card.due ?? ""} onChange={(e) => pick({ due: (e.currentTarget as HTMLInputElement).value || null })} />
      {card.due ? <button type="button" role="menuitem" onClick={() => pick({ due: null })}>Deadline wissen</button> : null}
    </div>
  );
}
