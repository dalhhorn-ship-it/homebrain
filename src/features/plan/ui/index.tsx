// UI contribution of the plan feature: the "+ Plan" sheet (smart bar + fields + prep cards) and the
// "Concepten" list at the bottom of Taken. App.tsx passes `date` (a civil day) when Kalender opens + Plan from an empty day.
import { useEffect, useRef, useState } from "preact/hooks";
import type { Kid, Owner, Visibility } from "../../../core/model";
import { api, ApiError, usePoll } from "../../../ui/api";
import { Empty, ErrorNote, Loading } from "../../../ui/components";
import { LAYER_LABELS, OWNER_LABELS } from "../../../ui/format";
import type { PlanPrefill, SectionProps, UiContribution } from "../../../ui/registry";
import type { Notify } from "../../../ui/toast";
import { layoutFor } from "../../views/domain/views";
import type { PlanType, Who } from "../domain/plan";
import { parseQuick } from "../domain/quick-parse";
import { createTemplateLoader } from "./template-loader";

export interface PlanOptions {
  me: Owner; today: string; kids: Kid[];
  projects: { id: string; name: string }[];
  types: { id: PlanType; label: string; level: Visibility }[];
}
export interface DraftCard { title: string; owner: Owner; type: string; due: string; on: boolean }
export const WHO_LABELS: Record<Who, string> = { family: "Gezin", child: "Kind", parent: "Ouder" };

const val = (e: Event) => (e.target as HTMLInputElement).value;
type Field = "title" | "date" | "endDate" | "time" | "who" | "type" | "level" | "projectId" | "notes";
type Errors = Partial<Record<Field, string>>;
const FIELD_LABEL: Record<Field, string> = { title: "Titel", date: "Datum", endDate: "Tot en met", time: "Tijd", who: "Voor wie", type: "Soort", level: "Agenda", projectId: "Project", notes: "Notities" };
/** Server issue prefix ("date: ...") to the field that shows it. */
const SERVER_FIELD: Record<string, Field> = { title: "title", date: "date", endDate: "endDate", time: "time", endTime: "time", who: "who", kidId: "who", type: "type", level: "level", projectId: "projectId", notes: "notes" };
const MORE_FIELDS: Field[] = ["endDate", "time", "level", "projectId", "notes"];

/** Civil day and clock time in Amsterdam, read at parse time ("vandaag"/"morgen" must not depend on a 60 s poll). */
const amsterdamNow = (): { today: string; now: string } => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { today: `${p.year}-${p.month}-${p.day}`, now: `${p.hour}:${p.minute}` };
};

/** "Verjaardag oma Riet gepland, 2 taken gemaakt" */
export const plannedMessage = (title: string, cards: number): string => `${title.trim()} gepland${cards ? `, ${cards} ${cards === 1 ? "taak" : "taken"} gemaakt` : ""}`;

/** `prefill` (Things to do, "+ Agenda"): the sheet opens filled in, nothing is saved until the parent confirms; no date read means the date stays empty. */
export function PlanForm({ options, date: initial, prefill, onClose, saved, onNotice }: { options: PlanOptions; date?: string; prefill?: PlanPrefill; onClose: () => void; saved?: () => void; onNotice?: Notify }) {
  const [title, setTitle] = useState(prefill?.title ?? "");
  const [date, setDate] = useState(prefill ? (prefill.date ?? "") : (initial ?? options.today));
  const [notes, setNotes] = useState(prefill?.notes ?? "");
  const [endDate, setEndDate] = useState("");
  const [time, setTime] = useState("");
  const [who, setWho] = useState("family"); // "", "family", "parent" or "kid:<id>"
  const [type, setType] = useState<PlanType>(prefill?.type ?? "anders");
  const [level, setLevel] = useState<Visibility>(prefill ? (options.types.find((x) => x.id === prefill.type)?.level ?? "cockpit") : "cockpit");
  const [projectId, setProjectId] = useState("");
  const [cards, setCards] = useState<DraftCard[]>([]);
  const [more, setMore] = useState(!!prefill?.notes); // the notes sit under "Meer opties"; a prefilled link opens them
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [auto, setAuto] = useState<Partial<Record<Field, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const smartRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => { if (initial && !prefill) setDate(initial); }, [initial]);
  useEffect(() => { smartRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Prep cards follow type, date, title and kid (debounced); only the newest response is applied, and hand-edited cards are kept.
  const loader = useRef<ReturnType<typeof createTemplateLoader<{ t: PlanType; d: string; ti: string; w: string }, DraftCard[]>> | null>(null);
  if (!loader.current) {
    loader.current = createTemplateLoader(
      async ({ t, d, ti, w }) => {
        const r = await api<{ cards: Omit<DraftCard, "on">[] }>(`/plan/template?type=${t}&date=${d}&title=${encodeURIComponent(ti || "...")}`);
        return r.cards.map((c) => ({ ...c, owner: w === "parent" ? options.me : c.owner, on: true }));
      },
      setCards, () => setCards([]),
    );
  }
  const mounted = useRef(false);
  const cardsEdited = useRef(false);
  const typeChanged = useRef(false); // a new Soort loads its prep cards at once; typing in Titel/Datum is debounced
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; if (!prefill?.date) return; } // a prefilled idea loads its prep cards like any Uitje
    if (cardsEdited.current) return;
    if (typeChanged.current) { typeChanged.current = false; loader.current!.load({ t: type, d: date, ti: title, w: who }); return; }
    const h = setTimeout(() => loader.current!.load({ t: type, d: date, ti: title, w: who }), 300);
    return () => clearTimeout(h);
  }, [type, date, title, who]);
  useEffect(() => () => loader.current?.cancel(), []);
  const applyType = (t: PlanType) => {
    cardsEdited.current = false;
    if (t !== type) typeChanged.current = true;
    setType(t);
    setLevel(options.types.find((x) => x.id === t)?.level ?? "cockpit");
  };
  /** A hand edit: the field is the user's from now on (the smart bar leaves it alone) and its error clears. */
  const edit = (f: Field, set: () => void) => {
    set();
    setTouched({ ...touched, [f]: true });
    setAuto({ ...auto, [f]: false });
    if (errors[f]) setErrors({ ...errors, [f]: undefined });
  };
  const patchCard = (i: number, p: Partial<DraftCard>) => { cardsEdited.current = true; setCards(cards.map((c, j) => (j === i ? { ...c, ...p } : c))); };

  /** Smart bar: fill every field the user has not edited; a field an earlier parse filled and this one no longer does goes back to its default. */
  const smart = (text: string) => {
    const r = parseQuick(text, { ...amsterdamNow(), kids: options.kids, types: options.types.map((t) => t.id) });
    const nextAuto = { ...auto };
    const fill = (f: Field, value: string | undefined, set: (v: string) => void, dflt: string) => {
      if (touched[f]) return;
      if (value !== undefined) { set(value); nextAuto[f] = true; } else if (auto[f]) { set(dflt); nextAuto[f] = false; }
    };
    fill("date", r.date, setDate, initial ?? options.today);
    fill("time", r.time, setTime, "");
    fill("who", r.kidId ? `kid:${r.kidId}` : undefined, setWho, "family");
    if (!touched.type) {
      if (r.type) { if (r.type !== type) applyType(r.type as PlanType); nextAuto.type = true; }
      else if (auto.type) { applyType("anders"); nextAuto.type = false; }
    }
    if (!touched.title) setTitle(r.title);
    if (r.time) setMore(true);
    setAuto(nextAuto);
    setErrors({});
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (!title.trim()) e.title = "Vul een titel in.";
    if (!date) e.date = "Kies een datum.";
    if (!who) e.who = "Kies bij Voor wie een persoon.";
    if (endDate && date && endDate < date) e.endDate = "Tot en met mag niet voor Datum liggen.";
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) { if (e.endDate) setMore(true); return; }
    setBusy(true);
    const child = who.startsWith("kid:");
    try {
      const made = cards.filter((c) => c.on && c.title.trim());
      const r = await api<{ dateId: string }>("/plan", {
        method: "POST",
        body: {
          title, date, endDate: endDate || null, time: time || null, who: child ? "child" : who, kidId: child ? who.slice(4) : null, type, level,
          projectId: projectId || null, ...(notes.trim() ? { notes: notes.trim() } : {}),
          cards: made.map((c) => ({ title: c.title, owner: c.owner, type: c.type, due: c.due || null })),
        },
      });
      saved?.();
      const undo = async () => {
        try { await api("/plan/undo", { method: "POST", body: { dateId: r.dateId } }); onNotice?.("Ongedaan gemaakt"); }
        catch (e) { onNotice?.(String((e as Error)?.message).endsWith("409") ? "Ongedaan maken kan niet meer: er is al iets aan gewijzigd" : "Ongedaan maken is niet gelukt"); }
        saved?.(); // the lists show the removal (or the state as it is after a refusal)
      };
      onNotice?.(plannedMessage(title, made.length), r?.dateId ? () => void undo() : undefined);
      onClose();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      const m = status === 400 ? /^(\w+):\s*(.*)$/.exec((err as ApiError).detail ?? "") : null;
      const f = m ? SERVER_FIELD[m[1]!] : undefined;
      if (f) {
        setErrors({ [f]: m![2] || `Controleer ${FIELD_LABEL[f]}.` });
        if (MORE_FIELDS.includes(f)) setMore(true);
      } else if (status === 409) setFormError("Dit staat al in de agenda.");
      else setFormError("Opslaan lukt nu niet. Probeer het zo nog eens.");
    } finally {
      setBusy(false);
    }
  };

  const hint = (f: Field) => (errors[f] ? <small class="field-error" id={`plan-err-${f}`}>{errors[f]}</small> : null);
  const a11y = (f: Field) => ({ "aria-invalid": errors[f] ? ("true" as const) : undefined, "aria-describedby": errors[f] ? `plan-err-${f}` : undefined, class: auto[f] ? "filled" : undefined });

  return (
    <form class="plan-form form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div class="plan-head">
        <h2>Plannen</h2>
        <button type="button" class="icon-btn" aria-label="Sluiten" onClick={onClose}>×</button>
      </div>
      <input ref={smartRef} class="plan-smart" aria-label="Slim invullen" placeholder="Typ bijv. 'Zaterdag 14:00 naar oma' om automatisch in te vullen" onInput={(e) => smart(val(e))} />
      <label>Titel <input value={title} maxLength={500} {...a11y("title")} onInput={(e) => edit("title", () => setTitle(val(e)))} />{hint("title")}</label>
      <div class="plan-row grid">
        <label>Datum <input type="date" value={date} {...a11y("date")} onInput={(e) => edit("date", () => setDate(val(e)))} />{hint("date")}</label>
        <label hidden={!more}>Tijd <input type="time" value={time} {...a11y("time")} onInput={(e) => edit("time", () => setTime(val(e)))} />{hint("time")}</label>
      </div>
      <label hidden={!more}>Tot en met <input type="date" value={endDate} min={date} {...a11y("endDate")} onInput={(e) => edit("endDate", () => setEndDate(val(e)))} />{hint("endDate")}</label>
      <div class="plan-row grid">
        <label>Soort <select value={type} {...a11y("type")} onChange={(e) => edit("type", () => applyType(val(e) as PlanType))}>{options.types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>{hint("type")}</label>
        <label>Voor wie
          <select value={who} {...a11y("who")} onChange={(e) => edit("who", () => setWho(val(e)))}>
            <option value="">Kies...</option>
            <option value="family">{WHO_LABELS.family}</option>
            <option value="parent">{WHO_LABELS.parent}</option>
            {options.kids.map((k) => <option key={k.id} value={`kid:${k.id}`}>{k.name}</option>)}
          </select>{hint("who")}
        </label>
      </div>
      <label hidden={!more}>Agenda <select value={level} {...a11y("level")} onChange={(e) => edit("level", () => setLevel(val(e) as Visibility))}>{(["cockpit", "family", "work"] as Visibility[]).map((l) => <option key={l} value={l}>{LAYER_LABELS[l]}</option>)}</select>{hint("level")}</label>
      <label hidden={!more}>Notities (optioneel) <textarea rows={3} maxLength={1000} value={notes} {...a11y("notes")} onInput={(e) => edit("notes", () => setNotes(val(e)))} />{hint("notes")}</label>
      <label hidden={!more}>Project <select value={projectId} {...a11y("projectId")} onChange={(e) => edit("projectId", () => setProjectId(val(e)))}><option value="">Geen</option>{options.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>{hint("projectId")}</label>
      <button type="button" class="btn slim plan-more" aria-expanded={more ? "true" : "false"} onClick={() => setMore(!more)}>Meer opties</button>
      {cards.length ? (
        <fieldset>
          <legend>Voorbereiding</legend>
          {cards.map((c, i) => (
            <div key={i} class="form-card">
              <label class="check-row"><input type="checkbox" checked={c.on} aria-label="Meenemen in plan" onChange={() => patchCard(i, { on: !c.on })} /> Meenemen</label>
              <textarea rows={2} value={c.title} aria-label="Taak" onInput={(e) => patchCard(i, { title: val(e) })} />
              <select value={c.owner} aria-label="Eigenaar" onChange={(e) => patchCard(i, { owner: val(e) as Owner })}>{(Object.keys(OWNER_LABELS) as Owner[]).map((o) => <option key={o} value={o}>{OWNER_LABELS[o]}</option>)}</select>
            </div>
          ))}
        </fieldset>
      ) : null}
      <div class="form-actions plan-actions">
        <ErrorNote message={formError} />
        <button type="submit" class="btn primary" disabled={busy}>Opslaan</button>
      </div>
    </form>
  );
}

export function Plan({ onClose, date, onNotice, prefill }: { onClose: () => void; date?: string; onNotice?: Notify; prefill?: PlanPrefill }) {
  const { data, error, reload } = usePoll<PlanOptions>("/plan/options", undefined, 60000);
  return (
    <div>
      <ErrorNote message={data ? error : null} />
      {data ? <PlanForm options={data} date={date} prefill={prefill} onClose={onClose} onNotice={onNotice} /> : <Loading error={error} onRetry={reload} />}
    </div>
  );
}

export interface Drafts { drafts: { id: string; text: string; createdAt: string }[] }
export function DraftsView({ data, discard }: { data: Drafts; discard: (id: string) => void }) {
  if (!data.drafts.length) return <Empty>Geen concepten.</Empty>;
  return (
    <ul class="rows card">
      {data.drafts.map((d) => (
        <li key={d.id}>
          <span class="grow">{d.text} <span class="pill">concept</span></span>
          <button type="button" class="btn" onClick={() => discard(d.id)}>Weggooien</button>
        </li>
      ))}
    </ul>
  );
}

/** "Concepten": one row when collapsed (the default on a phone, so the task list keeps the room), the list when open. */
function DraftsSection(p: SectionProps) {
  const { data, error, reload } = usePoll<Drafts>("/plan/drafts", p.onUnauthorized);
  const [open, setOpen] = useState(() => layoutFor(typeof window === "undefined" ? 1280 : window.innerWidth) !== "phone");
  if (data && !data.drafts.length) return null;
  const discard = async (id: string) => { try { await api(`/plan/drafts/${id}/discard`, { method: "POST", body: {} }); } finally { await reload(); } };
  return (
    <div class="drafts">
      <button type="button" class="drafts-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Concepten</span> <span class="mono muted">{data?.drafts.length ?? ""}</span> <span aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {open ? <><ErrorNote message={error} />{data ? <DraftsView data={data} discard={(id) => void discard(id)} /> : null}</> : null}
    </div>
  );
}

export const ui: UiContribution = {
  plan: Plan,
  tabsSections: { taken: [{ id: "concepten", component: DraftsSection }] },
};
