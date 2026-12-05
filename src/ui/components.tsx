// Presentational building blocks (no hooks, no fetching) so they can be smoke-tested without a DOM.
import type { ComponentChildren } from "preact";
import type { Kid, Owner } from "../core/model";
import { dateDeletable, kidName, type CardView, type DateView, type Me, type SummaryView } from "../features/views/domain/views";
import { safeHref } from "../core/safe-url";
import { parseSummary } from "../core/summary-text";
import { formatDay, KIND_LABELS, OWNER_LABELS } from "./format";
import type { RowOps } from "./row-ops";
import { SwipeRow } from "./swipe";

export const Section = (p: { title: string; children: ComponentChildren; tint?: "holiday" | "study" }) => (
  <section class={p.tint ? `section ${p.tint}` : "section"}><h2>{p.title}</h2>{p.children}</section>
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

export const Pill = (p: { tone?: "caution" | "advisory" | "clear" | "beacon"; className?: string; children: ComponentChildren }) => (
  <span class={`pill ${p.tone ?? ""}${p.className ? ` ${p.className}` : ""}`}>{p.children}</span>
);

export const kidClass = (kids: Kid[], id: string | null) => {
  const i = id ? kids.findIndex((k) => k.id === id) : -1;
  return i >= 0 ? `kid-${(i % 5) + 1}` : "";
};

/** Child colour dot with the name beside it (colour never stands alone). */
export const KidTag = (p: { kids: Kid[]; id: string | null }) => {
  const name = kidName(p.kids, p.id);
  return name ? <span class="pill"><span class={`dot ${kidClass(p.kids, p.id)}`} aria-hidden="true" />{name}</span> : null;
};

/** "Open mail" link (HC-28): Gmail in a new tab; the label says when it only reaches the assistant account. */
export const MailAnchor = ({ link }: { link: { href: string; label: string } }) => (
  <a class="mail-link" href={link.href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{link.label}</a>
);

/** Kind -> icon glyph (colour is set in the agenda CSS section via data-kind; the icon plus label carry the meaning). */
export const KIND_ICONS: Record<string, string> = { study_day: "✎", holiday: "☀", birthday: "♥", event: "◆", deadline: "⚑", test: "✱", other: "○", dws: "⚑" };

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Agenda card (HC-26): date block, kind icon, title (2-line clamp), kid, time, status, attend and today/tomorrow markers. */
export const DateItem = (p: { date: DateView; kids: Kid[]; showDay?: boolean; today?: string; /** Tap on "Voorstel": open that proposal in Controleren. */ onOpenProposal?: (dateId: string) => void; /** HC-61: swipe, detail sheet and Delete key on rows that may be deleted. */ rows?: RowOps }) => {
  const { date: d } = p;
  const [wd = "", dn = "", mo = ""] = formatDay(d.day).split(" ");
  const isToday = p.today !== undefined && d.day === p.today;
  const isTomorrow = p.today !== undefined && d.day === addDays(p.today, 1);
  const kind = KIND_LABELS[d.kind] ?? d.kind;
  const multi = d.endDay && d.endDay > d.day ? formatDay(d.endDay).split(" ") : null;
  const cls = `agenda-card${d.kind === "holiday" ? " holiday" : d.kind === "study_day" ? " study" : d.kind === "dws" ? " dws" : ""}`;
  const attrs = { "data-kind": d.kind, "data-today": isToday ? "true" : "false", "data-status": d.status };
  const body = (
    <>
      <div class="date-block" data-today={isToday ? "true" : "false"}>
        <span class="wd">{wd}</span><span class="dn">{dn}</span><span class="mo">{mo}</span>
      </div>
      <span class="kind-icon" role="img" aria-label={kind} title={kind}>{KIND_ICONS[d.kind] ?? "○"}</span>
      <div class="grow agenda-main">
        <span class="agenda-title" title={d.title}>{d.title}</span>
        <span class="agenda-meta">
          {d.time ? <span class="mono">{d.time}</span> : null}
          {multi ? <span class="muted">t/m {multi.slice(1).join(" ")}</span> : null}
          <span class="muted">{kind}</span>
          <KidTag kids={p.kids} id={d.kidId} />
          {d.source && safeHref(d.source) ? <a class="source" href={d.source} target="_blank" rel="noopener noreferrer">Bron</a> : null}
        </span>
      </div>
      <span class="agenda-chips">
        {d.kind === "dws" ? <span class="pill dws-pill"><span aria-hidden="true">⚑</span> DWS</span> : null}
        {isToday ? <Pill tone="beacon">Vandaag</Pill> : isTomorrow ? <Pill tone="advisory">Morgen</Pill> : null}
        {d.attend ? <Pill tone="clear">Ga ik</Pill> : null}
        {d.status === "proposed" && p.onOpenProposal
          ? <button type="button" class="pill caution pill-btn" aria-label={`Voorstel controleren: ${d.title}`} onClick={() => p.onOpenProposal?.(d.id)}>Voorstel</button>
          : <Pill tone={d.status === "proposed" && !d.approvedAt ? "caution" : "clear"} className={d.status === "proposed" && !d.approvedAt ? undefined : "status-ok"}>{d.approvedAt ? "✓ Goedgekeurd" : d.status === "proposed" ? "Voorstel" : "Bevestigd"}</Pill>}
        {d.mail ? <MailAnchor link={d.mail} /> : null}
      </span>
    </>
  );
  const rows = p.rows;
  if (!rows || !dateDeletable(d)) return <li class={cls} {...attrs}>{body}</li>;
  const detail = <p class="muted sheet-detail">{[formatDay(d.day), d.time, kind, kidName(p.kids, d.kidId)].filter(Boolean).join(" · ")}</p>;
  return <SwipeRow class={cls} attrs={attrs} title={d.title} detail={detail} onRemove={() => rows.removeDate(d)}>{body}</SwipeRow>;
};

export const CardItem = (p: { card: CardView; kids: Kid[]; me: Me }) => (
  <li>
    <span class="grow">
      <span>{p.card.title}</span>
      {p.card.due ? <span class="mono muted"> {formatDay(p.card.due)}</span> : null}
      {p.card.mail ? <> <MailAnchor link={p.card.mail} /></> : null}
    </span>
    <KidTag kids={p.kids} id={p.card.kidId} />
    <Pill tone={p.card.owner === "Unassigned" ? "caution" : p.card.owner === p.me ? "beacon" : undefined}>
      {p.card.owner === p.me ? "Ik" : OWNER_LABELS[p.card.owner]}
    </Pill>
  </li>
);

/** A task is late when its due day is before today and it is not done (HC-32: always said in words, never colour only). */
export const isLate = (card: { due: string | null; done: boolean; column: string }, today?: string): boolean =>
  !!today && !!card.due && card.due < today && !card.done && card.column !== "done";
export const LateMark = () => <Pill tone="caution">te laat</Pill>;

/** The one-tap reassign of a task row: names the action ("Geef aan Partner" on my task, "Neem over" otherwise). */
export function reassignOf(owner: Owner | "Unassigned", me: Me): { action: string; next: Me } {
  const partner: Me = me === "Dan" ? "Partner" : "Dan";
  return owner === me ? { action: `Geef aan ${OWNER_LABELS[partner]}`, next: partner } : { action: "Neem over", next: me };
}

/** Subtitle under a card title: the linked test's day (HC-34). Real text, muted; nothing rendered without a test. */
export const TestSub = ({ day }: { day: string | null }) => (day ? <span class="muted test-sub">{`Toets: ${formatDay(day)}`}</span> : null);

/** Task row: title, due, late marker, kid; tick and the named reassign button (both >= 44px on phones, see app.css). */
export const TaskRow = (p: { card: CardView; kids: Kid[]; me: Me; today?: string; onTick?: (id: string, done: boolean) => void; onAssign?: (id: string, owner: Me | "Unassigned") => void; /** HC-61: swipe (Verwijderen, Klaar), detail sheet and Delete key. */ rows?: RowOps }) => {
  const { card, me } = p;
  const { action, next } = reassignOf(card.owner, me);
  const body = (
    <>
      <span class="grow task-main">
        <span>{card.title}</span>
        <TestSub day={card.testDay} />
        {card.due ? <span class="mono muted due"> {formatDay(card.due)}</span> : null}
        {isLate(card, p.today) ? <> <LateMark /></> : null}
      </span>
      <KidTag kids={p.kids} id={card.kidId} />
      <Tick done={card.done} label={`Klaar: ${card.title}`} onToggle={() => p.onTick?.(card.id, !card.done)} />
      <button type="button" class="owner-btn" data-owner={card.owner} aria-label={`${action}: ${card.title}`} onClick={() => p.onAssign?.(card.id, next)}>{action}</button>
    </>
  );
  const rows = p.rows;
  if (!rows) return <li class="task-row">{body}</li>;
  const detail = <p class="muted sheet-detail">{[card.due ? `Voor ${formatDay(card.due)}` : "", kidName(p.kids, card.kidId), OWNER_LABELS[card.owner]].filter(Boolean).join(" · ")}</p>;
  return (
    <SwipeRow class="task-row" title={card.title} detail={detail} onRemove={() => rows.removeCard(card)} right={card.done ? { label: "Terug naar open", run: () => rows.reopen(card) } : { label: "Klaar", run: () => rows.finish(card) }}>
      {body}
    </SwipeRow>
  );
};

export const Tick = (p: { done: boolean; label: string; onToggle: () => void }) => (
  <button type="button" class="check" role="checkbox" aria-checked={p.done} aria-label={p.label} onClick={p.onToggle}>
    <span>{p.done ? "✓" : ""}</span>
  </button>
);

/** On/off switch (HC-38): a native button, so Space and Enter toggle it; the target is at least 44 px (see .switch in app.css). */
export const Switch = (p: { checked: boolean; label: string; onToggle: () => void; disabled?: boolean }) => (
  <button type="button" class="switch" role="switch" aria-checked={p.checked} aria-label={p.label} disabled={p.disabled} aria-disabled={p.disabled ? "true" : undefined} onClick={p.onToggle}>
    <span class="switch-track" aria-hidden="true"><span class="switch-knob" /></span>
  </button>
);

export const ErrorNote = (p: { message: string | null }) => (p.message ? <p class="error" role="alert">{p.message}</p> : null);

/** The one level-1 heading of a screen (HC-33 c65). A phone gets a real h1; wider layouts keep the HC-24 "no h1 element" markup and announce the same heading by role. */
export const ScreenTitle = (p: { phone: boolean; class?: string; style?: Record<string, string>; children: ComponentChildren }) =>
  p.phone ? <h1 class={p.class} style={p.style}>{p.children}</h1> : <div class={p.class} style={p.style} role="heading" aria-level={1}>{p.children}</div>;

/** No answer from the server (HC-33 criteria 47, 48): says so and offers a retry; never the login screen. */
export const NoConnection = (p: { onRetry: () => void }) => (
  <div class="empty no-connection" role="alert">
    <span class="ico" aria-hidden="true">⚠</span>
    <p><strong>Geen verbinding</strong></p>
    <p>Controleer je internet. Ik probeer het steeds opnieuw.</p>
    <button type="button" class="btn primary" onClick={p.onRetry}>Opnieuw proberen</button>
  </div>
);

/** Where a view waits for its first data: "Laden..." until a load fails, then the no-connection state (no endless spinner). */
export const Loading = (p: { error: string | null; onRetry: () => void | Promise<void> }) =>
  p.error ? <NoConnection onRetry={() => void p.onRetry()} /> : <p class="muted pad">Laden...</p>;

/**
 * One Schoolnieuws summary (HC-32 criteria 42-45): heading = mail subject, else sender, with the date; the bullets as a list; the
 * "Wat we ermee deden" line on its own below. The text comes from a mail, so it is only ever rendered as text.
 */
export const SummaryCard = ({ s, kids }: { s: SummaryView; kids: Kid[] }) => {
  const p = parseSummary(s.text);
  const heading = s.subject || s.sender || s.groupName || "Schoolnieuws";
  const group = s.groupName && s.groupName !== heading ? s.groupName : null;
  return (
    <li class="news-item">
      <div class="news-meta">
        <strong class="news-title">{heading}</strong>
        <span class="mono muted">{formatDay(s.createdAt.slice(0, 10))}</span>
        {group ? <span class="muted">{group}</span> : null}
        <KidTag kids={kids} id={s.kidId} />
      </div>
      {p.lead.map((t, i) => <p key={i}>{t}</p>)}
      {p.bullets.length ? <ul class="news-bullets">{p.bullets.map((t, i) => <li key={i}>{t}</li>)}</ul> : null}
      {p.did ? <p class="news-did muted">{p.did}</p> : null}
    </li>
  );
};
