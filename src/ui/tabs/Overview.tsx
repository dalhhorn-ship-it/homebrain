import { useRef, useState } from "preact/hooks";
import type { Kid } from "../../core/model";
import type { CardView, DateView, Me, Overview } from "../../features/views/domain/views";
import { DateItem, Empty, ErrorNote, Loading, Pill, SummaryCard, TabFrame, TaskRow } from "../components";
import { api, newestPerKey, usePoll } from "../api";
import type { SectionProps } from "../registry";
import { noticeFor, type CardPatch } from "./board";
import type { Notify } from "../toast";
import { useRowOps, type RowOps } from "../row-ops";
import { PhoneError, PhoneOverview, PhoneSkeleton } from "./OverviewPhone";

export type OverviewData = Overview & { kids: Kid[] };
export type TaskList = "mine" | "unassigned";
export interface OverviewActions { tick(id: string, done: boolean): void; assign(id: string, owner: Me | "Unassigned"): void; /** HC-61: swipe / sheet / Delete key on rows. */ rows?: RowOps }

export interface OverviewViewProps {
  data: OverviewData;
  /** Opens Controleren; with a date id it opens on that proposal. */
  onOpenReview?: (dateId?: string) => void;
  onPlan?: () => void;
  actions?: OverviewActions;
  /** Agenda rows for the shown range when it differs from the fetched one. */
  dates?: DateView[];
  list?: TaskList;
  onList?: (l: TaskList) => void;
  /** null = default (open when there is news). */
  newsOpen?: boolean | null;
  onNewsToggle?: (open: boolean) => void;
}

/** One merged task pane: toggle "Mijn taken (n)" / "Niet toegewezen (n)", one list at a time. */
export function TaskPane({ data, list, onList, onPlan, actions }: { data: OverviewData; list: TaskList; onList: (l: TaskList) => void; onPlan?: () => void; actions?: OverviewActions }) {
  const { kids, me } = data;
  const cards = list === "mine" ? data.myCards : data.unassigned;
  return (
    <section class="pane" data-pane="tasks" aria-label="Taken">
      <div class="pane-head">
        <div class="seg" role="group" aria-label="Taken tonen">
          <button type="button" aria-pressed={list === "mine"} onClick={() => onList("mine")}>{`Mijn taken (${data.myCards.length})`}</button>
          <button type="button" aria-pressed={list === "unassigned"} onClick={() => onList("unassigned")}>{`Niet toegewezen (${data.unassigned.length})`}</button>
        </div>
      </div>
      <div class="pane-body">
        {cards.length
          ? <ul class="rows">{cards.map((c) => <TaskRow key={c.id} card={c} kids={kids} me={me} today={data.today} onTick={actions?.tick} onAssign={actions?.assign} rows={actions?.rows} />)}</ul>
          : <Empty icon="✓" action={{ label: "+ Taak toevoegen", onClick: () => onPlan?.() }}>{list === "mine" ? "Je hebt niets open staan." : "Alles heeft een eigenaar."}</Empty>}
      </div>
    </section>
  );
}

export function NewsStrip({ data, open, onToggle }: { data: OverviewData; open: boolean; onToggle: (open: boolean) => void }) {
  const n = data.news.length;
  return (
    <section class="news" role="region" aria-label={`Schoolnieuws (${n})`} data-open={open}>
      <button type="button" class="news-head" aria-expanded={open} onClick={() => onToggle(!open)}>
        <span>{`Schoolnieuws (${n})`}</span><span aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <div class="news-body">
          {n ? <ul class="rows">{data.news.map((s) => <SummaryCard key={s.id} s={s} kids={data.kids} />)}</ul>
            : <Empty icon="✉">Geen nieuwe samenvattingen.</Empty>}
        </div>
      ) : null}
    </section>
  );
}

export function OverviewView(p: OverviewViewProps) {
  const { data } = p;
  const { kids } = data;
  const [localList, setLocalList] = useState<TaskList>("mine");
  const [localNews, setLocalNews] = useState<boolean | null>(null);
  const list = p.list ?? localList;
  const newsOpen = (p.newsOpen !== undefined ? p.newsOpen : localNews) ?? data.news.length > 0;
  const dates = p.dates ?? data.dates;
  const review = data.reviewCount > 0 ? (
    <button type="button" class="btn slim" onClick={() => p.onOpenReview?.()}>
      <Pill tone="caution">{data.reviewCount}</Pill> {data.reviewCount === 1 ? "voorstel wacht op jouw check" : "voorstellen wachten op jouw check"}
    </button>
  ) : null;
  return (
    <TabFrame sub={review} split>
      <section class="pane" data-pane="agenda" aria-label="Agenda">
        <div class="pane-head">
          <h2>Agenda</h2>
          {/* Phone only (CSS): the agenda can be long, so the count of my open tasks stays in view and jumps to the list. */}
          <button type="button" class="btn slim task-jump" aria-label={`Mijn taken (${data.myCards.length}): ga naar de lijst`} onClick={() => { setLocalList("mine"); p.onList?.("mine"); document.querySelector('[data-pane="tasks"]')?.scrollIntoView?.({ block: "start" }); }}>{`Mijn taken (${data.myCards.length})`} <span aria-hidden="true">{"\u2193"}</span></button>
        </div>
        <div class="pane-body">
          {dates.length ? <ul class="rows">{dates.map((d) => <DateItem key={d.id} date={d} kids={kids} today={data.today} rows={p.actions?.rows} onOpenProposal={!data.reviewDateIds || data.reviewDateIds.includes(d.id) ? p.onOpenReview : undefined} />)}</ul>
            : <Empty icon="▦" action={{ label: "+ Afspraak plannen", onClick: () => p.onPlan?.() }}>Geen afspraken in deze periode.</Empty>}
        </div>
      </section>
      <div class="right">
        <TaskPane data={data} list={list} onList={p.onList ?? setLocalList} onPlan={p.onPlan} actions={p.actions} />
        <NewsStrip data={data} open={newsOpen} onToggle={p.onNewsToggle ?? setLocalNews} />
      </div>
    </TabFrame>
  );
}

export interface OverviewTabProps extends SectionProps {
  onNotice?: Notify;
  /** Opens Controleren; with a date id it opens on that proposal. */
  onOpenReview?: (dateId?: string) => void;
  onPlan?: () => void;
  /** Shown range (Overzicht switcher); steps away from the current window fetch dates from the calendar view. */
  range: { from: string; to: string };
  shifted: boolean;
  newsOpen: boolean | null;
  onNewsToggle: (open: boolean) => void;
  /** Phone (HC-60): the cockpit instead of agenda + tasks panes. */
  phone?: boolean;
  onOpenTasks?: (scope: "mine" | "unassigned") => void;
  onOpenCalendar?: (day?: string) => void;
}

const withTick = (c: CardView, ticks: Record<string, boolean>): CardView => (c.id in ticks ? { ...c, done: ticks[c.id]!, column: ticks[c.id] ? "done" : c.column === "done" ? "todo" : c.column } : c);

export function OverviewTab(p: OverviewTabProps) {
  const { data, error, reload } = usePoll<OverviewData>("/views/overview", p.onUnauthorized);
  const cal = usePoll<{ dates: DateView[] }>(p.shifted ? "/views/calendar" : null, p.onUnauthorized);
  const [list, setList] = useState<TaskList>("mine");
  /** Ticks shown before the server has answered (id -> done); dropped when the answer is in, so a failed save reverts. */
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const own = useRef(newestPerKey()); // the newest tap per card: an older tap's answer must not drop a newer tap's shown state
  const settle = (id: string, n: number) => { if (own.current.isNewest(id, n)) setTicks((t) => { const { [id]: _gone, ...rest } = t; return rest; }); };
  /** Runs the request, reloads, and reports whether it worked (callers confirm only after success). */
  const act = async (fn: () => Promise<unknown>): Promise<boolean> => {
    let ok = true;
    await fn().catch(() => { ok = false; });
    await reload();
    return ok;
  };
  const { hidden, ops } = useRowOps({
    notify: p.onNotice, reload, hideOnDone: true,
    setDone: (c, done) => api(`/views/cards/${c.id}/tick`, { method: "POST", body: { done } }).then(() => true, () => false),
  });
  const find = (id: string) => data ? [...data.myCards, ...data.unassigned].find((c) => c.id === id) : undefined;
  const patch = (id: string, body: CardPatch) => act(() => api(`/views/cards/${id}`, { method: "PATCH", body }));
  const actions: OverviewActions = {
    rows: ops,
    tick: (id, done) => {
      const prev = find(id);
      const n = own.current.take(id);
      setTicks((t) => ({ ...t, [id]: done })); // the new state shows on the moment
      void api(`/views/cards/${id}/tick`, { method: "POST", body: { done } }).then(() => true, () => false).then(async (ok) => {
        if (!ok) { settle(id, n); p.onNotice?.("Dat lukte niet. Het vinkje is teruggezet."); }
        await reload();
        settle(id, n);
        if (ok && prev) p.onNotice?.(done ? "Klaar" : "Weer open", () => void patch(id, { column: prev.column }));
      });
    },
    assign: (id, owner) => {
      const prev = find(id);
      const n = prev && data ? noticeFor(prev, { owner }, data.me) : null;
      void patch(id, { owner }).then((ok) => {
        if (!ok) p.onNotice?.("Dat lukte niet");
        else if (n) p.onNotice?.(n.text, () => void patch(id, n.restore));
      });
    },
  };
  const ticked = data && Object.keys(ticks).length ? { ...data, myCards: data.myCards.map((c) => withTick(c, ticks)), unassigned: data.unassigned.map((c) => withTick(c, ticks)) } : data;
  const shown = ticked && hidden.size
    ? { ...ticked, dates: ticked.dates.filter((d) => !hidden.has(d.id)), myCards: ticked.myCards.filter((c) => !hidden.has(c.id)), unassigned: ticked.unassigned.filter((c) => !hidden.has(c.id)) }
    : ticked;
  const dates = p.shifted ? (cal.data ? cal.data.dates.filter((d) => (d.endDay ?? d.day) >= p.range.from && d.day <= p.range.to && !hidden.has(d.id)) : []) : undefined;
  return (
    <div class="tab">
      <ErrorNote message={data ? error : null} />
      {p.phone
        ? shown
          ? <PhoneOverview data={shown} actions={actions} newsOpen={p.newsOpen} onNewsToggle={p.onNewsToggle} onOpenReview={p.onOpenReview} onOpenTasks={p.onOpenTasks} onOpenCalendar={p.onOpenCalendar} />
          : error ? <PhoneError onRetry={reload} /> : <PhoneSkeleton />
        : shown
        ? <OverviewView data={shown} dates={dates} actions={actions} list={list} onList={setList} newsOpen={p.newsOpen} onNewsToggle={p.onNewsToggle} onOpenReview={p.onOpenReview} onPlan={p.onPlan} />
        : <Loading error={error} onRetry={reload} />}
    </div>
  );
}

