// Read-only week board for the parent app (HC-40, ADR 0018): the same JSON, class names and public/board.css as the wall (public/wall.js),
// without tick buttons (tasks show done or open). A parity test keeps the visible text equal to the wall's.
import type { DayView, MyWeek } from "../domain/my-week";

export type WeekAnswer = MyWeek | { weeks: MyWeek[] };
export const weeksOf = (a: WeekAnswer): MyWeek[] => ("weeks" in a ? a.weeks : [a]);
const WD = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
const KIDCLS = ["kid-a", "kid-b"];
const dayHead = (date: string, i: number) => `${WD[i]} ${Number(date.slice(8))}`;

function Tile({ t }: { t: MyWeek["tasks"][number] }) {
  return (
    <li>
      <div class={`tile static${t.done ? " done" : ""}`} data-id={t.id}>
        <span class="box">{t.done ? "✓" : ""}</span>
        <span class="label">
          <span class="t">{t.title}</span>
          {t.late && !t.done ? <span class="late">te laat</span> : null}
        </span>
      </div>
    </li>
  );
}

/** "08:30–14:30" (en dash) when the end is known, else "08:30"; blocks without a start have no time line. */
const timeText = (b: DayView["blocks"][number]) => (b.end ? `${b.start}\u2013${b.end}` : b.start);
const doneOf = (w: MyWeek) => w.tasks.filter((t) => t.done).length;

/** One square per task, filled when done; the visible counter next to it is the text, so the bar is announced once. */
function Progress({ w }: { w: MyWeek }) {
  if (!w.tasks.length) return <p class="progress muted" />;
  const done = doneOf(w);
  return (
    <p class="progress muted">
      <span class="segs" role="img" aria-label={`${done} van ${w.tasks.length} taken klaar`}>
        {w.tasks.map((t, i) => <span key={t.id} class={`seg-i${i < done ? " on" : ""}`} />)}
      </span>
      <span aria-hidden="true">{done} / {w.tasks.length} klaar</span>
    </p>
  );
}

const cellBlocks = (d: DayView) => d.blocks.map((b, i) => (
  <div key={i} class={`block t-${b.tag}`} title={b.title}>
    {b.start ? <span class="time">{timeText(b)}</span> : null}
    <span class="title">{b.title}</span>
    <span class="tag">{b.tag}</span>
  </div>
));

function Both({ weeks }: { weeks: MyWeek[] }) {
  const first = weeks[0]!;
  return (
    <div class="both">
      <div class="grid">
        <div class="row head-row">
          <span class="name" />
          {first.days.map((d, i) => (
            <h2 key={d.date} class={`dayhead${d.date === first.today ? " today" : ""}`}>{dayHead(d.date, i)}{d.date === first.today ? <span class="tag-today">Vandaag</span> : null}</h2>
          ))}
        </div>
        {weeks.map((w, k) => (
          <div key={w.kid.id} class={`row ${KIDCLS[k]}`}>
            <h2 class="name">{w.kid.name}</h2>
            {w.days.map((d) => (
              <div key={d.date} class={`cell${d.date === w.today ? " today" : ""}`}>
                {d.note ? <p class="note">{d.note}</p> : null}
                {d.blocks.length ? null : <p class="free">Vrij</p>}
                {cellBlocks(d)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div class="panels">
        {weeks.map((w, k) => (
          <section key={w.kid.id} class={`panel ${KIDCLS[k]}`}>
            <div class="panel-head">
              <h2>{w.kid.name}</h2>
              <Progress w={w} />
              {w.more ? <p class="more muted">+{w.more} meer</p> : null}
            </div>
            {w.tasks.length ? null : <p class="muted">Geen taken deze week</p>}
            <ul class="tiles">{w.tasks.map((t) => <Tile key={t.id} t={t} />)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Single({ w }: { w: MyWeek }) {
  const kidCls = KIDCLS[Math.max(0, w.kids.findIndex((k) => k.id === w.kid.id))] ?? "";
  return (
    <>
      <div class="days">
        {w.days.map((d, i) => (
          <section key={d.date} class={`day ${kidCls}${d.date === w.today ? " today" : ""}`}>
            <h2>{dayHead(d.date, i)}{d.date === w.today ? <span class="tag-today">Vandaag</span> : null}</h2>
            <div class="blocks">
              {d.note ? <p class="note">{d.note}</p> : null}
              {d.blocks.length ? null : <p class="free">Vrije dag, geen vaste blokken</p>}
              {cellBlocks(d)}
            </div>
          </section>
        ))}
      </div>
      <section class={`tasks ${kidCls}`}>
        <div class="tasks-head">
          <h2>Weektaken</h2>
          <Progress w={w} />
          {w.more ? <p class="more muted">+{w.more} meer</p> : null}
        </div>
        {w.tasks.length ? null : <p class="muted">Geen taken deze week</p>}
        <ul class="tiles">{w.tasks.map((t) => <Tile key={t.id} t={t} />)}</ul>
      </section>
    </>
  );
}

/** One kid (week model) as seven day columns plus the task list, or two kids as the Allebei grid with two task panels. */
export function Board({ data }: { data: WeekAnswer }) {
  const weeks = weeksOf(data);
  return <div class="board app">{weeks.length > 1 ? <Both weeks={weeks} /> : <Single w={weeks[0]!} />}</div>;
}
