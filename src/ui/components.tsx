// Presentational building blocks (no hooks, no fetching) so they can be smoke-tested without a DOM.
import type { ComponentChildren } from "preact";
import type { Kid } from "../core/model";
import { kidName, type CardView, type DateView, type Me } from "../features/views/domain/views";
import { formatDay, KIND_LABELS, OWNER_LABELS, whenLabel } from "./format";

export const Section = (p: { title: string; children: ComponentChildren }) => (
  <section class="section"><h2>{p.title}</h2>{p.children}</section>
);

/** Empty state: icon, one line, optional inline action. Hairline only (no dashed box). */
export const Empty = (p: { children: ComponentChildren; icon?: string; action?: { label: string; onClick: () => void } }) => (
  <div class="empty">
    <span class="ico" aria-hidden="true">{p.icon ?? "○"}</span>
    <p>{p.children}</p>
    {p.action ? <button type="button" class="btn" onClick={p.action.onClick}>{p.action.label}</button> : null}
  </div>
);

/** A tab's frame: optional sub-bar slot (36-40px, fixed) above a body that scrolls on its own (or a split of panes). */
export const TabFrame = (p: { sub?: ComponentChildren; split?: boolean; children: ComponentChildren }) => (
  <div class="tab">
    {p.sub ? <div class="subbar" data-slot="subbar">{p.sub}</div> : null}
    <div class={p.split ? "body split" : "body"}>{p.children}</div>
  </div>
);

export const Pill = (p: { tone?: "caution" | "advisory" | "clear" | "beacon"; children: ComponentChildren }) => (
  <span class={`pill ${p.tone ?? ""}`}>{p.children}</span>
);

const kidClass = (kids: Kid[], id: string | null) => {
  const i = id ? kids.findIndex((k) => k.id === id) : -1;
  return i >= 0 ? `kid-${(i % 5) + 1}` : "";
};

/** Child colour dot with the name beside it (colour never stands alone). */
export const KidTag = (p: { kids: Kid[]; id: string | null }) => {
  const name = kidName(p.kids, p.id);
  return name ? <span class="pill"><span class={`dot ${kidClass(p.kids, p.id)}`} aria-hidden="true" />{name}</span> : null;
};

export const DateItem = (p: { date: DateView; kids: Kid[]; showDay?: boolean }) => (
  <li>
    <span class="mono muted" style={{ minWidth: "5.5em" }}>{p.showDay === false ? whenLabel(p.date.time) : formatDay(p.date.day)}</span>
    <span class="grow">
      <span>{p.date.title}</span>
      {p.showDay !== false && p.date.time ? <span class="mono muted"> {p.date.time}</span> : null}
    </span>
    <KidTag kids={p.kids} id={p.date.kidId} />
    <Pill tone={p.date.status === "proposed" ? "caution" : undefined}>{p.date.status === "proposed" ? "Voorstel" : KIND_LABELS[p.date.kind] ?? p.date.kind}</Pill>
  </li>
);

export const CardItem = (p: { card: CardView; kids: Kid[]; me: Me }) => (
  <li>
    <span class="grow">
      <span>{p.card.title}</span>
      {p.card.due ? <span class="mono muted"> {formatDay(p.card.due)}</span> : null}
    </span>
    <KidTag kids={p.kids} id={p.card.kidId} />
    <Pill tone={p.card.owner === "Unassigned" ? "caution" : p.card.owner === p.me ? "beacon" : undefined}>
      {p.card.owner === p.me ? "Ik" : OWNER_LABELS[p.card.owner]}
    </Pill>
  </li>
);

/** Task row (36-40px): title, kid, due; tick and owner avatar are right-aligned buttons (>= 32px tap area). */
export const TaskRow = (p: { card: CardView; kids: Kid[]; me: Me; onTick?: (id: string, done: boolean) => void; onAssign?: (id: string, owner: Me | "Unassigned") => void }) => {
  const { card, me } = p;
  const partner: Me = me === "Dan" ? "Partner" : "Dan";
  const next = card.owner === "Unassigned" ? me : partner;
  const initial = card.owner === "Unassigned" ? "?" : (card.owner === me ? "Ik" : OWNER_LABELS[card.owner] ?? "?").slice(0, 1);
  const action = card.owner === "Unassigned" ? "Neem over" : `Geef aan ${OWNER_LABELS[next]}`;
  return (
    <li class="task-row">
      <span class="grow">
        <span>{card.title}</span>
        {card.due ? <span class="mono muted"> {formatDay(card.due)}</span> : null}
      </span>
      <KidTag kids={p.kids} id={card.kidId} />
      <Tick done={card.done} label={`Klaar: ${card.title}`} onToggle={() => p.onTick?.(card.id, !card.done)} />
      <button type="button" class="avatar" data-owner={card.owner} aria-label={`${action}: ${card.title}`} onClick={() => p.onAssign?.(card.id, next)}>{initial}</button>
    </li>
  );
};

export const Tick = (p: { done: boolean; label: string; onToggle: () => void }) => (
  <button type="button" class="check" role="checkbox" aria-checked={p.done} aria-label={p.label} onClick={p.onToggle}>
    <span>{p.done ? "✓" : ""}</span>
  </button>
);

export const ErrorNote = (p: { message: string | null }) => (p.message ? <p class="error" role="alert">{p.message}</p> : null);
