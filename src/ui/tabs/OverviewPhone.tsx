// Overzicht on a phone (HC-60, PRD mobile-cockpit-dws criteria 14-19, design A): a cockpit of blocks, all derived from the Overview data.
// Vandaag, Morgen, Jouw aandacht, Mijn taken, Schoolnieuws (collapsed), Komende afspraken. Tablet and laptop keep OverviewView.
import { useState } from "preact/hooks";
import type { Kid } from "../../core/model";
import type { CardView, DateView } from "../../features/views/domain/views";
import { DateItem, Empty, KIND_ICONS, KidTag, Pill, TaskRow } from "../components";
import { formatDay } from "../format";
import type { OverviewActions, OverviewData } from "./Overview";
import { NewsStrip } from "./Overview";

export interface PhoneOverviewProps {
  data: OverviewData;
  actions?: OverviewActions;
  onOpenReview?: (dateId?: string) => void;
  onOpenTasks?: (scope: "mine" | "unassigned") => void;
  onOpenCalendar?: (day?: string) => void;
  newsOpen?: boolean | null;
  onNewsToggle?: (open: boolean) => void;
}

const MAX_MORGEN = 4 + 1;
const MAX_UPCOMING = 8;
const TESTS_PER_KID = 2;
const isSchedule = (d: DateView) => d.id.startsWith("schedule:");
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const covers = (d: DateView, day: string) => d.day <= day && (d.endDay ?? d.day) >= day;

/** Tests in the next 7 days (a `test` Date or a card's linked test day), at most 2 per kid, nearest first. */
export function upcomingTests(data: OverviewData): { key: string; kidId: string | null; day: string; title: string }[] {
  const { today } = data;
  const last = addDays(today, 7);
  const found: { key: string; kidId: string | null; day: string; title: string }[] = [];
  const seen = new Set<string>();
  for (const d of data.dates) if (d.kind === "test" && d.day >= today && d.day <= last && !seen.has(d.id)) { seen.add(d.id); found.push({ key: d.id, kidId: d.kidId, day: d.day, title: d.title }); }
  for (const c of [...data.myCards, ...data.unassigned]) {
    if (!c.testDay || c.testDay < today || c.testDay > last) continue;
    if (c.testDateId && seen.has(c.testDateId)) continue;
    if (c.testDateId) seen.add(c.testDateId);
    found.push({ key: c.id, kidId: c.kidId, day: c.testDay, title: c.title });
  }
  found.sort((a, b) => a.day.localeCompare(b.day));
  const per = new Map<string | null, number>();
  return found.filter((t) => { const n = per.get(t.kidId) ?? 0; per.set(t.kidId, n + 1); return n < TESTS_PER_KID; });
}

function DayRow({ d }: { d: DateView }) {
  return (
    <li class={`cp-row${d.kind === "dws" ? " dws" : ""}`} data-kind={d.kind}>
      {d.time ? <span class="mono cp-time">{d.time}</span> : null}
      <span class="cp-title">{d.title}</span>
      <span class="kind-icon" aria-hidden="true">{KIND_ICONS[d.kind] ?? "○"}</span>
    </li>
  );
}

/** Rows grouped per kid with the KidTag as the group label; recurring Schema rows become one compact line per kid. */
function DayRows({ dates, kids, schedule = [] }: { dates: DateView[]; kids: Kid[]; schedule?: DateView[] }) {
  const ids = [...new Set([...dates, ...schedule].map((d) => d.kidId))];
  return (
    <>
      {ids.map((id) => {
        const rows = dates.filter((d) => d.kidId === id);
        const sched = schedule.filter((d) => d.kidId === id);
        return (
          <div class="cp-kid" key={id ?? "all"}>
            {id ? <KidTag kids={kids} id={id} /> : null}
            <ul class="cp-rows">
              {sched.length ? <li class="cp-row cp-schema" data-kind="schedule"><span class="cp-title">{sched.map((d) => (d.time ? `${d.title} ${d.time}` : d.title)).join(" · ")}</span></li> : null}
              {rows.map((d) => <DayRow key={d.id} d={d} />)}
            </ul>
          </div>
        );
      })}
    </>
  );
}

const Block = ({ title, count, aside, children, id }: { title: string; count?: number; aside?: string; children: preact.ComponentChildren; id: string }) => (
  <section class="cp-card" data-block={id} data-pane={id === "taken" ? "tasks" : id === "agenda" ? "agenda" : undefined} aria-labelledby={`cp-${id}`}>
    <div class="cp-head"><h2 id={`cp-${id}`}>{title}</h2>{count !== undefined ? <span class="pill">{count}</span> : null}{aside ? <span class="muted cp-aside">{aside}</span> : null}</div>
    {children}
  </section>
);

const AttentionRow = ({ pill, tone, onClick, children }: { pill: number; tone: "caution" | "advisory" | "beacon"; onClick?: () => void; children: preact.ComponentChildren }) => (
  <li><button type="button" class="cp-attn" onClick={onClick}><Pill tone={tone}>{pill}</Pill><span class="cp-title">{children}</span><span aria-hidden="true">{"›"}</span></button></li>
);

export function PhoneOverview(p: PhoneOverviewProps) {
  const { data } = p;
  const { kids, today } = data;
  const [localNews, setLocalNews] = useState<boolean | null>(null);
  const [more, setMore] = useState(false);
  const newsOpen = (p.newsOpen !== undefined && p.newsOpen !== null ? p.newsOpen : localNews) ?? false;
  const tomorrow = addDays(today, 1);
  const vandaag = data.dates.filter((d) => covers(d, today));
  const morgen = data.dates.filter((d) => !isSchedule(d) && covers(d, tomorrow));
  const morgenShown = morgen.slice(0, MAX_MORGEN);
  const upcoming = data.dates.filter((d) => !isSchedule(d) && (d.endDay ?? d.day) >= addDays(today, 2));
  const upcomingShown = more ? upcoming : upcoming.slice(0, MAX_UPCOMING);
  const overdue = data.myCards.filter((c: CardView) => c.due !== null && c.due < today);
  const tests = upcomingTests(data);
  const attention = (data.reviewCount > 0 ? 1 : 0) + (overdue.length ? 1 : 0) + tests.length + (data.unassigned.length ? 1 : 0);
  const tasks = data.myCards;
  return (
    <div class="cockpit">
      <Block id="vandaag" title="Vandaag" aside={formatDay(today)}>
        {vandaag.length
          ? <DayRows dates={vandaag.filter((d) => !isSchedule(d))} schedule={vandaag.filter(isSchedule)} kids={kids} />
          : <Empty icon="○">Niets gepland vandaag.</Empty>}
      </Block>
      {morgen.length ? (
        <Block id="morgen" title="Morgen" count={morgen.length}>
          <DayRows dates={morgenShown} kids={kids} />
          {morgen.length > MAX_MORGEN ? <button type="button" class="btn cp-more" onClick={() => p.onOpenCalendar?.(tomorrow)}>Bekijk alles in Kalender</button> : null}
        </Block>
      ) : null}
      <Block id="aandacht" title="Jouw aandacht" count={attention}>
        {attention ? (
          <ul class="cp-list">
            {data.reviewCount > 0 ? <AttentionRow pill={data.reviewCount} tone="caution" onClick={() => p.onOpenReview?.()}>{data.reviewCount === 1 ? "voorstel wacht op jouw check" : "voorstellen wachten op jouw check"}</AttentionRow> : null}
            {overdue.length ? <AttentionRow pill={overdue.length} tone="caution" onClick={() => p.onOpenTasks?.("mine")}>{overdue.length === 1 ? "taak te laat" : "taken te laat"}</AttentionRow> : null}
            {tests.map((t) => {
              const n = daysBetween(today, t.day);
              return <li key={t.key}><button type="button" class="cp-attn" onClick={() => p.onOpenCalendar?.(t.day)}><span class="cp-title">{n === 0 ? `Toets vandaag: ${t.title}` : `Toets over ${plural(n, "dag", "dagen")}: ${t.title}`}</span><span aria-hidden="true">{"›"}</span></button></li>;
            })}
            {data.unassigned.length ? <AttentionRow pill={data.unassigned.length} tone="advisory" onClick={() => p.onOpenTasks?.("unassigned")}>Niet toegewezen</AttentionRow> : null}
          </ul>
        ) : <Empty icon="✓">Alles onder controle.</Empty>}
      </Block>
      <Block id="taken" title={`Mijn taken (${tasks.length})`}>
        {tasks.length ? (
          <>
            <ul class="rows">{tasks.slice(0, 4).map((c) => <TaskRow key={c.id} card={c} kids={kids} me={data.me} today={today} onTick={p.actions?.tick} onAssign={p.actions?.assign} rows={p.actions?.rows} />)}</ul>
            <button type="button" class="btn cp-more" onClick={() => p.onOpenTasks?.("mine")}>{`Alle taken (${tasks.length})`}</button>
          </>
        ) : <Empty icon="✓">Je hebt niets open staan.</Empty>}
      </Block>
      <NewsStrip data={data} open={newsOpen} onToggle={p.onNewsToggle ?? setLocalNews} />
      {upcoming.length ? (
        <Block id="agenda" title="Komende afspraken" count={upcoming.length}>
          <ul class="rows">{upcomingShown.map((d) => <DateItem key={d.id} date={d} kids={kids} today={today} rows={p.actions?.rows} onOpenProposal={!data.reviewDateIds || data.reviewDateIds.includes(d.id) ? p.onOpenReview : undefined} />)}</ul>
          {!more && upcoming.length > MAX_UPCOMING ? <button type="button" class="btn cp-more" onClick={() => setMore(true)}>Toon meer</button> : null}
          <button type="button" class="btn cp-more" onClick={() => p.onOpenCalendar?.()}>Open Kalender</button>
        </Block>
      ) : null}
    </div>
  );
}

/** Loading: 3 skeleton cards in the same order (Vandaag, Jouw aandacht, Mijn taken). */
export const PhoneSkeleton = () => (
  <div class="cockpit" aria-busy="true" aria-label="Laden">
    {[0, 1, 2].map((i) => <div key={i} class="cp-card cp-skel skeleton"><span class="cp-bar" /><span class="cp-bar short" /><span class="cp-bar" /></div>)}
  </div>
);

/** Error before any data: one card with a retry. */
export const PhoneError = ({ onRetry }: { onRetry: () => void | Promise<void> }) => (
  <div class="cockpit">
    <div class="cp-card" role="alert">
      <p><strong>Kon het overzicht niet laden.</strong></p>
      <button type="button" class="btn primary cp-more" onClick={() => void onRetry()}>Opnieuw proberen</button>
    </div>
  </div>
);
