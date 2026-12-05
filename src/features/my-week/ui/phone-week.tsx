// Mijn week on a phone (HC-58, PRD mobile-cockpit-dws criteria 4-7, design C): a vertical day-by-day list, one day card per day Monday to Sunday.
// Same MyWeek model as the board; tablet/laptop keep the grid (board.tsx), print and wall are untouched. Type label is text, never colour alone.
import { useEffect, useState } from "preact/hooks";
import { KidTag } from "../../../ui/components";
import type { MyWeek } from "../domain/my-week";

const WD = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
const MON = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const head = (date: string, i: number) => `${WD[i]} ${Number(date.slice(8))} ${MON[Number(date.slice(5, 7)) - 1]}`;
// The week model carries no "meenemen" tag (those are task cards, shown under Taken deze week), so there is no MEENEMEN row here.
const isBring = (t: string) => /meenemen/i.test(t);

export function PhoneWeek({ weeks, onTick }: { weeks: MyWeek[]; onTick?: (id: string, done: boolean) => Promise<boolean> }) {
  const first = weeks[0]!;
  // Optimistic ticks: shown at once, dropped again when the save fails or fresh data arrives.
  // Ticks belong to the data they were made on; fresh data (a new weeks array) drops them without an effect.
  const [state, setState] = useState<{ src: MyWeek[]; ticks: Record<string, boolean> }>({ src: weeks, ticks: {} });
  const ticks = state.src === weeks ? state.ticks : {};
  const setTick = (id: string, v: boolean | null) => setState((s) => {
    const base = s.src === weeks ? { ...s.ticks } : {};
    if (v === null) delete base[id]; else base[id] = v;
    return { src: weeks, ticks: base };
  });
  const isDone = (t: { id: string; done: boolean }) => (t.id in ticks ? ticks[t.id]! : t.done);
  const toggle = async (t: { id: string; done: boolean }) => {
    if (!onTick) return;
    const next = !isDone(t);
    setTick(t.id, next);
    if (!(await onTick(t.id, next))) setTick(t.id, null);
  };
  const kids = first.kids as never;
  useEffect(() => { if (typeof document !== "undefined" && typeof document.getElementById === "function") document.getElementById("mw-today")?.scrollIntoView?.({ block: "start" }); }, [first.week.monday, first.today]);
  return (
    <div class="board phone-week">
      <div class="pw-days">
        {first.days.map((d0, i) => {
          const date = d0.date;
          const today = date === first.today;
          const per = weeks.map((w) => ({ kid: w.kid, d: w.days[i]! }));
          const note = per.map((p) => p.d.note).find(Boolean) ?? null;
          const withBlocks = per.filter((p) => p.d.blocks.length);
          const empty = withBlocks.length === 0;
          const id = `pw-h-${date}`;
          return (
            <section key={date} id={today ? "mw-today" : undefined} class={`pw-day${today ? " today" : ""}${empty ? " pw-empty" : ""}`} aria-labelledby={id}>
              <h2 id={id}>{head(date, i)}{today ? <span class="tag-today">Vandaag</span> : null}</h2>
              {empty ? (
                <p class="pw-free">{note || i < 5 ? <><strong>Vrij</strong>{note ? <span> {note}</span> : null}</> : "Niets gepland"}</p>
              ) : (
                <>
                  {note ? <p class="note">{note}</p> : null}
                  {withBlocks.map(({ kid, d }) => (
                    <div key={kid.id} class="pw-kid">
                      <KidTag kids={kids} id={kid.id} />
                      <ul class="pw-rows">
                        {[...d.blocks].sort((a, b) => Number(isBring(a.title)) - Number(isBring(b.title))).map((b, k) => (
                          <li key={k} class={`block t-${b.tag}`}>
                            <span class="time">{b.start ?? "Dag"}</span>
                            <span class="title">{b.title}</span>
                            <span class="tag">{b.tag}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </>
              )}
            </section>
          );
        })}
      </div>
      <section class="pw-tasks" aria-labelledby="pw-tasks-h">
        <h2 id="pw-tasks-h">Taken deze week</h2>
        {weeks.every((w) => !w.tasks.length) ? <p class="muted">Geen taken deze week.</p> : null}
        {weeks.filter((w) => w.tasks.length).map((w) => (
          <div key={w.kid.id} class="pw-kid">
            <div class="panel-head"><h3>{w.kid.name}</h3><p class="progress muted">{w.tasks.filter(isDone).length} / {w.tasks.length} klaar</p></div>
            <ul class="tiles">
              {w.tasks.map((t) => {
                const done = isDone(t);
                const body = <><span class="box" aria-hidden="true">{done ? "✓" : ""}</span><span class="label"><span class="t">{t.title}</span>{t.late && !done ? <span class="late">te laat</span> : null}</span></>;
                return <li key={t.id}>{onTick
                  ? <button type="button" class={`tile${done ? " done" : ""}`} data-id={t.id} role="checkbox" aria-checked={done} aria-label={`${t.title}${done ? ", klaar" : ""}`} onClick={() => void toggle(t)}>{body}</button>
                  : <div class={`tile static${done ? " done" : ""}`} data-id={t.id}>{body}</div>}</li>;
              })}
            </ul>
            {w.more ? <p class="more muted">+{w.more} meer</p> : null}
          </div>
        ))}
      </section>
    </div>
  );
}
