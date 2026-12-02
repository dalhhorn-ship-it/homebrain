// UI contribution of the review feature: the "Controleren" queue in the Meer tab.
import { useEffect, useRef, useState } from "preact/hooks";
import type { Kid } from "../../../core/model";
import { api, ApiError, usePoll } from "../../../ui/api";
import { Empty, ErrorNote, Loading, Pill } from "../../../ui/components";
import { moveToLocalDay, localParts } from "../../../platform/clock";
import { formatDay, KIND_LABELS } from "../../../ui/format";
import { kidName } from "../../views/domain/views";
import { openerOf, Sheet } from "../../../ui/sheet";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { ReviewEntry } from "../domain/review";

export interface ReviewData { items: ReviewEntry[] }

export interface Actions {
  /** `false` = the request failed (undefined counts as success). */
  accept(id: string, edit?: Record<string, unknown>): Promise<boolean | void>;
  discard(id: string): Promise<boolean | void>;
  /** HC-55: decide a possible_duplicate item; `existingTitle` names the Date in the notice. */
  decide(id: string, decision: "merge" | "apart", existingTitle?: string): Promise<boolean | void>;
}

/** How long "Ongedaan maken" is offered after Weggooien (PRD Q6); the discard is only sent when this has passed (or when a newer message replaces the offer). */
export const UNDO_MS = 10000;
const KIND_WORDS: Record<string, string> = { ...KIND_LABELS, event: "Afspraak", taak: "Taak", oefenen: "Oefenmoment", meenemen: "Meenemen" };
const SOURCE_WORDS: Record<string, string> = { mail: "Schoolmail", plan: "Plan", import: "Import" };
/** The local (Amsterdam) day of a proposed start: a timed value is a UTC instant, an all-day value is already a civil day. */
const dayOf = (v: string | null | undefined) => {
  if (!v || !/^\d{4}-\d{2}-\d{2}/.test(v)) return "";
  if (v.length <= 10) return v;
  const t = new Date(v);
  return Number.isNaN(t.getTime()) ? v.slice(0, 10) : localParts(t).date;
};

const timeOf = (v: string | null | undefined, hasTime: boolean) => (v && hasTime && v.length > 10 ? localParts(new Date(v)).time : "");
const sourceWord = (ref: string | null) => (ref ? "Schoolmail" : "");

/** HC-55: side-by-side card for a held-back near-duplicate. Samenvoegen / Apart houden are the only actions. */
function DuplicateCard({ item, kids, act, focused }: { item: ReviewEntry; kids: Kid[]; act: Actions; focused?: boolean }) {
  const d = item.duplicate ?? { existing: null, proposed: { title: item.title, start: "", hasTime: false, kidId: null, source: null, notes: "" }, fill: [] };
  const ex = d.existing;
  const pr = d.proposed;
  const li = useRef<HTMLLIElement | null>(null);
  useEffect(() => { if (focused) li.current?.scrollIntoView?.({ block: "center" }); }, [focused]);
  const [busy, setBusy] = useState(false);
  const exTitle = ex?.title ?? "";
  const rows: { head: string; a: string; b: string }[] = [
    { head: "Titel", a: ex?.title ?? "", b: pr.title },
    { head: "Dag", a: ex ? formatDay(dayOf(ex.start)) : "", b: formatDay(dayOf(pr.start)) },
    { head: "Tijd", a: ex ? timeOf(ex.start, ex.hasTime) : "", b: timeOf(pr.start, pr.hasTime) },
    { head: "Kind", a: ex ? kidName(kids, ex.kidId) ?? "" : "", b: kidName(kids, pr.kidId) ?? "" },
    { head: "Bron", a: ex ? sourceWord(ex.source) : "", b: sourceWord(pr.source) },
  ];
  const badge = (r: { a: string; b: string }) => (!ex || r.a === r.b ? null : !r.a && r.b ? "Vult aan" : "Verschilt");
  const cell = (v: string) => (v ? v : <>-<span class="sr-only"> leeg</span></>);
  const kidLabel = kidName(kids, pr.kidId) ?? "";
  const fillWords = d.fill.map((f) => (f === "kind" ? `kind ${kidLabel}`.trim() : f === "tijd" ? `tijd ${timeOf(pr.start, pr.hasTime)}`.trim() : f));
  const preview = !ex ? null : fillWords.length ? `Vult aan: ${fillWords.join(", ")}` : "Er valt niets aan te vullen; het nieuwe item wordt weggelaten.";
  const decide = async (decision: "merge" | "apart") => {
    setBusy(true);
    const ok = await act.decide(item.id, decision, exTitle);
    if (ok === false) setBusy(false);
  };
  return (
    <li ref={li} class={focused ? "review-row highlight" : "review-row"} style={{ display: "block" }} aria-current={focused ? "true" : undefined} data-highlight={focused ? "true" : undefined}
      aria-label={`Mogelijke dubbeling: \u2018${pr.title}\u2019 lijkt op \u2018${exTitle}\u2019`}>
      <div><strong>{ex ? `Lijkt op \u2018${exTitle}\u2019: samenvoegen of apart houden?` : "Het bijbehorende item bestaat niet meer."}</strong></div>
      {ex ? (
        <table class="dup-compare">
          <caption class="sr-only">Vergelijking tussen het bestaande en het nieuwe item</caption>
          <thead><tr><th scope="col"><span class="sr-only">Veld</span></th><th scope="col">Al in agenda</th><th scope="col">Nieuw in mail</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const b = badge(r);
              return (
                <tr key={r.head}>
                  <th scope="row">{r.head}{b ? <> <Pill tone="advisory">{b}</Pill></> : null}</th>
                  <td class={b && !r.b ? "dup-new" : undefined}>{cell(r.a)}</td>
                  <td class={b && r.b ? "dup-new" : undefined}>{cell(r.b)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <div class="review-facts">{pr.title}</div>}
      {preview ? <div class="muted">{preview}</div> : null}
      {item.mail ? <div><a href={item.mail.href} target="_blank" rel="noopener noreferrer">{item.mail.label}</a></div> : null}
      {item.source ? <div class="muted">{item.source}</div> : null}
      <div class="form-actions">
        {ex ? <button type="button" class="btn primary" disabled={busy} aria-label={`Samenvoegen met \u2018${exTitle}\u2019`} onClick={() => void decide("merge")}>Samenvoegen</button> : null}
        <button type="button" class={ex ? "btn" : "btn primary"} disabled={busy} aria-label={`Apart houden: \u2018${pr.title}\u2019 toevoegen`} onClick={() => void decide("apart")}>Apart houden</button>
      </div>
    </li>
  );
}

const ALL_KIDS = "__all__";
function Row(p: { item: ReviewEntry; kids: Kid[]; act: Actions; focused?: boolean }) {
  return p.item.reason === "possible_duplicate" ? <DuplicateCard {...p} /> : <ReviewRow {...p} />;
}
function ReviewRow({ item, kids, act, focused }: { item: ReviewEntry; kids: Kid[]; act: Actions; focused?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitleState] = useState(item.title);
  const [start, setStartState] = useState(item.needs === "newStart" ? "" : dayOf(item.proposed?.start));
  const [kidId, setKidState] = useState(item.proposed?.kidId ?? "");
  // The submit handler reads the latest values from here, never from a closure that may predate the last keystroke.
  const cur = useRef({ title, start, kidId });
  const setTitle = (v: string) => { cur.current.title = v; setTitleState(v); };
  const setStart = (v: string) => { cur.current.start = v; setStartState(v); };
  const setKidId = (v: string) => { cur.current.kidId = v; setKidState(v); };
  const [fieldError, setFieldError] = useState<string | null>(null);
  const li = useRef<HTMLLIElement | null>(null);
  useEffect(() => { if (focused) li.current?.scrollIntoView?.({ block: "center" }); }, [focused]);
  const needsDate = item.needs === "date";
  const allKidsOk = item.proposed?.kind === "holiday" || item.proposed?.kind === "study_day";
  const buildEdit = () => {
    const { title, start, kidId } = cur.current;
    const e: Record<string, unknown> = {};
    if (title !== item.title || needsDate) e.title = title;
    // a timed proposal keeps its local time of day when only the day is picked
    const was = item.proposed?.start ?? "";
    if (start && start !== dayOf(was)) e.start = was.length > 10 && !item.proposed?.allDay ? moveToLocalDay(was, start) : start;
    if (kidId === ALL_KIDS) e.kidId = null;
    else if (kidId && kidId !== (item.proposed?.kidId ?? "")) e.kidId = kidId;
    return e;
  };
  const edit = (e: Event) => { setOpener(openerOf(e)); setSaveError(null); setFieldError(null); setEditing(true); };
  /** The message names the field that is wrong; null when the form is fine. */
  const check = (): string | null => {
    const { title, start, kidId } = cur.current;
    if (!title.trim()) return "Vul een titel in: de titel is verplicht.";
    if (item.targetType !== "card" && !start) return "Kies een datum: de datum is verplicht.";
    if (item.needs === "kid" && !kidId) return "Kies een kind: het kind is verplicht.";
    return null;
  };
  /** Saves from the sheet: it stays open with the error inside when the save fails, and closes (focus returns) when it worked. */
  const submit = async (close: () => void) => {
    const bad = check();
    setFieldError(bad);
    if (bad) return;
    setBusy(true);
    setSaveError(null);
    const ok = await act.accept(item.id, buildEdit()).catch(() => false);
    setBusy(false);
    if (ok === false) setSaveError("Dat lukte niet. Controleer de invoer en probeer het opnieuw.");
    else close();
  };
  const when = dayOf(item.proposed?.start) || dayOf(item.proposed?.due);
  const kind = item.proposed?.kind ? KIND_WORDS[item.proposed.kind] ?? item.proposed.kind : null;
  const kid = kidName(kids, item.proposed?.kidId ?? null);
  const facts = [when ? formatDay(when) : null, kind, kid].filter(Boolean).join(" · ");
  return (
    <li ref={li} class={focused ? "review-row highlight" : "review-row"} style={{ display: "block" }} aria-current={focused ? "true" : undefined} data-highlight={focused ? "true" : undefined}>
      <div><strong>{item.title}</strong></div>
      {facts ? <div class="review-facts">{facts}</div> : null}
      {item.summary ? <div class="review-source">{item.summary}</div> : null}
      <div class="muted">{item.reasonLabel}</div>
      {item.targetMissing ? <div class="muted">Het bijbehorende item bestaat niet meer.</div> : null}
      {item.mail ? <div><a href={item.mail.href} target="_blank" rel="noopener noreferrer">{item.mail.label}</a></div> : null}
      {item.source ? <div class="muted">{item.source}</div> : null}
      {item.sources.filter((x) => x.kind !== "mail").map((x) => <div key={x.ref} class="muted">Bron: {SOURCE_WORDS[x.kind] ?? x.kind}</div>)}
      <div class="form-actions">
        {item.needs === null ? <button type="button" class="btn primary" onClick={() => void act.accept(item.id)}>Accepteren</button> : null}
        <button type="button" class="btn" onClick={edit}>Aanpassen</button>
        <button type="button" class="btn" onClick={() => void act.discard(item.id)}>Weggooien</button>
      </div>
      {editing ? (
        <Sheet label="Aanpassen" opener={opener} onClose={() => setEditing(false)}>
          {(close) => (
            <form class="form" onSubmit={(e) => { e.preventDefault(); void submit(close); }}>
              <h2>Voorstel aanpassen</h2>
              <label>Titel <input value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></label>
              {item.targetType !== "card" ? (
                <label>{item.needs === "newStart" ? "Nieuwe datum" : "Datum"} <input type="date" value={start} aria-label="Datum" onInput={(e) => setStart((e.target as HTMLInputElement).value)} /></label>
              ) : null}
              <label>Kind <select value={kidId} onChange={(e) => setKidId((e.target as HTMLSelectElement).value)}>
                <option value="">-</option>
                {allKidsOk ? <option value={ALL_KIDS}>Alle kinderen</option> : null}
                {kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select></label>
              {fieldError ? <p class="error" role="alert">{fieldError}</p> : null}
              {saveError ? <p class="error" role="alert">{saveError}</p> : null}
              <div class="form-actions">
                <button type="button" class="btn" onClick={close}>Annuleren</button>
                <button type="submit" class="btn primary" disabled={busy}>Opslaan en accepteren</button>
              </div>
            </form>
          )}
        </Sheet>
      ) : null}
    </li>
  );
}

/** `focusId` = a proposal id or the id of the Date/Card it points at (reached from the agenda); it is shown highlighted. */
export function ReviewQueueView({ data, kids, act, focusId }: { data: ReviewData; kids: Kid[]; act: Actions; focusId?: string | null }) {
  if (!data.items.length) return <Empty>Niets te controleren. Alles is bijgewerkt.</Empty>;
  const lost = !!focusId && !data.items.some((i) => i.id === focusId || i.targetId === focusId);
  return <>{lost ? <p class="muted" role="status">Voor dit voorstel valt niets meer te controleren.</p> : null}<ul class="rows card">{data.items.map((i) => <Row key={i.id} item={i} kids={kids} act={act} focused={!!focusId && (i.id === focusId || i.targetId === focusId)} />)}</ul></>;
}

function ReviewQueue(p: SectionProps) {
  const { data, error, reload } = usePoll<ReviewData>("/review", p.onUnauthorized);
  const kids = usePoll<{ kids: Kid[] }>("/views/tasks", p.onUnauthorized, 60000).data?.kids ?? [];
  const [fail, setFail] = useState<string | null>(null);
  const run = async (path: string, body: unknown) => {
    let ok = true;
    try { await api(path, { method: "POST", body }); setFail(null); } catch (e) { ok = false; setFail(e instanceof ApiError && e.detail ? e.detail : "Dat lukte niet. Controleer de invoer."); }
    await reload();
    return ok;
  };
  // Weggooien, Samenvoegen and Apart houden hide the item at once and send the request after the undo window;
  // "Ongedaan maken" just cancels it, so the proposal comes back exactly as it was and cannot be applied twice
  // (nothing was changed on the server yet).
  const [hidden, setHidden] = useState<string[]>([]);
  const waiting = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; path: string; body: unknown }>());
  const unhide = (id: string) => setHidden((h) => h.filter((x) => x !== id));
  const withdraw = useRef<(() => void) | null>(null);
  const send = (id: string) => {
    const w = waiting.current.get(id);
    if (w === undefined) return;
    clearTimeout(w.timer);
    waiting.current.delete(id);
    void run(w.path, w.body).then((ok) => { if (!ok) unhide(id); });
  };
  const defer = async (id: string, path: string, body: unknown, notice: string): Promise<boolean> => {
    if (!p.onNotice) return run(path, body);
    setHidden((h) => [...h, id]);
    waiting.current.set(id, { timer: setTimeout(() => send(id), UNDO_MS), path, body });
    // A newer message replacing this one sends the request at once (send), so nothing waits without a visible undo.
    withdraw.current = p.onNotice(notice, () => { const w = waiting.current.get(id); if (w) clearTimeout(w.timer); waiting.current.delete(id); unhide(id); }, UNDO_MS, () => send(id)) ?? null;
    return true;
  };
  const discard = (id: string) => defer(id, `/review/${id}/discard`, {}, "Voorstel weggegooid");
  // Leaving the screen inside the undo window: the pending discard is cancelled (the item stays, as when the app is closed)
  // and the undo offer is withdrawn, so "Ongedaan maken" is never shown for something that already went through.
  useEffect(() => () => {
    if (!waiting.current.size) return;
    for (const w of waiting.current.values()) clearTimeout(w.timer);
    waiting.current.clear();
    withdraw.current?.();
  }, []);
  const act: Actions = {
    accept: (id, edit) => run(`/review/${id}/accept`, edit && Object.keys(edit).length ? { edit } : {}),
    discard,
    decide: (id, decision, existingTitle) =>
      defer(id, `/review/${id}/accept`, { decision }, decision === "merge" ? `Samengevoegd met \u2018${existingTitle ?? ""}\u2019` : "Apart gehouden"),
  };
  const shown = data ? { items: data.items.filter((i) => !hidden.includes(i.id)) } : null;
  return <div><ErrorNote message={error ?? fail} />{shown ? <ReviewQueueView data={shown} kids={kids} act={act} focusId={p.focusId} /> : <Loading error={error} onRetry={reload} />}</div>;
}

export const ui: UiContribution = {
  meerSections: [{ id: "controleren", title: "Controleren", order: 10, component: ReviewQueue }],
};
