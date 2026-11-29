// Presentational building blocks (no hooks, no fetching) so they can be smoke-tested without a DOM.
import type { ComponentChildren } from "preact";
import type { Kid } from "../core/model";
import { kidName, type CardView, type DateView, type Me } from "../features/views/domain/views";
import { formatDay, KIND_LABELS, OWNER_LABELS, whenLabel } from "./format";

export const Section = (p: { title: string; children: ComponentChildren }) => (
  <section class="section"><h2>{p.title}</h2>{p.children}</section>
);

export const Empty = (p: { children: ComponentChildren }) => <p class="empty">{p.children}</p>;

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

export const Tick = (p: { done: boolean; label: string; onToggle: () => void }) => (
  <button type="button" class="check" role="checkbox" aria-checked={p.done} aria-label={p.label} onClick={p.onToggle}>
    <span>{p.done ? "✓" : ""}</span>
  </button>
);

export const ErrorNote = (p: { message: string | null }) => (p.message ? <p class="error" role="alert">{p.message}</p> : null);
