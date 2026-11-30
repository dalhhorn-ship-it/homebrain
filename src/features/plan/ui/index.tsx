// UI contribution of the plan feature: the "+ Plan" sheet (date + prep cards, or a free-text concept) and the
// "Concepten" list at the bottom of Taken. App.tsx passes `date` (a civil day) when Kalender opens + Plan from an empty day.
import { useEffect, useState } from "preact/hooks";
import type { Kid, Owner, Visibility } from "../../../core/model";
import { api, usePoll } from "../../../ui/api";
import { Empty, ErrorNote, Loading } from "../../../ui/components";
import { LAYER_LABELS, OWNER_LABELS } from "../../../ui/format";
import type { SectionProps, UiContribution } from "../../../ui/registry";
import type { Notify } from "../../../ui/toast";
import { layoutFor } from "../../views/domain/views";
import type { PlanType, Who } from "../domain/plan";

export interface PlanOptions {
  me: Owner; today: string; kids: Kid[];
  projects: { id: string; name: string }[];
  types: { id: PlanType; label: string; level: Visibility }[];
}
export interface DraftCard { title: string; owner: Owner; type: string; due: string; on: boolean }
export const WHO_LABELS: Record<Who, string> = { family: "Gezin", child: "Kind", parent: "Ouder" };

const val = (e: Event) => (e.target as HTMLInputElement).value;

/** "Verjaardag oma Riet gepland, 2 taken gemaakt" */
export const plannedMessage = (title: string, cards: number): string => `${title.trim()} gepland${cards ? `, ${cards} ${cards === 1 ? "taak" : "taken"} gemaakt` : ""}`;

export function PlanForm({ options, date: initial, onClose, saved, onNotice }: { options: PlanOptions; date?: string; onClose: () => void; saved?: () => void; onNotice?: Notify }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(initial ?? options.today);
  const [endDate, setEndDate] = useState("");
  const [time, setTime] = useState("");
  const [who, setWho] = useState<Who>("family");
  const [kidId, setKidId] = useState(options.kids[0]?.id ?? "");
  const [type, setType] = useState<PlanType>("anders");
  const [level, setLevel] = useState<Visibility>("cockpit");
  const [projectId, setProjectId] = useState("");
  const [cards, setCards] = useState<DraftCard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (initial) setDate(initial); }, [initial]);

  const loadTemplate = async (t: PlanType, d: string, ti: string) => {
    try {
      const r = await api<{ cards: Omit<DraftCard, "on">[] }>(`/plan/template?type=${t}&date=${d}&title=${encodeURIComponent(ti || "...")}`);
      setCards(r.cards.map((c) => ({ ...c, owner: who === "parent" ? options.me : c.owner, on: true })));
    } catch { setCards([]); }
  };
  const pickType = (t: PlanType) => {
    setType(t);
    setLevel(options.types.find((x) => x.id === t)?.level ?? "cockpit");
    void loadTemplate(t, date, title);
  };
  const patchCard = (i: number, p: Partial<DraftCard>) => setCards(cards.map((c, j) => (j === i ? { ...c, ...p } : c)));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const made = cards.filter((c) => c.on && c.title.trim());
      const r = await api<{ dateId: string }>("/plan", {
        method: "POST",
        body: {
          title, date, endDate: endDate || null, time: time || null, who, kidId: who === "child" ? kidId : null, type, level,
          projectId: projectId || null,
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
    } catch {
      setError("Opslaan is niet gelukt. Controleer titel, datum en kind.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="plan-form form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2>Plannen</h2>
      <label>Titel <input value={title} required maxLength={500} onInput={(e) => setTitle(val(e))} /></label>
      <label>Soort <select value={type} onChange={(e) => pickType(val(e) as PlanType)}>{options.types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
      <label>Datum <input type="date" value={date} required onInput={(e) => setDate(val(e))} /></label>
      <label>Tot en met (optioneel) <input type="date" value={endDate} min={date} onInput={(e) => setEndDate(val(e))} /></label>
      <label>Tijd (optioneel) <input type="time" value={time} onInput={(e) => setTime(val(e))} /></label>
      <label>Voor wie <select value={who} onChange={(e) => setWho(val(e) as Who)}>{(Object.keys(WHO_LABELS) as Who[]).map((w) => <option key={w} value={w}>{WHO_LABELS[w]}</option>)}</select></label>
      {who === "child" ? <label>Kind <select value={kidId} onChange={(e) => setKidId(val(e))}>{options.kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label> : null}
      <label>Agenda <select value={level} onChange={(e) => setLevel(val(e) as Visibility)}>{(["cockpit", "family", "work"] as Visibility[]).map((l) => <option key={l} value={l}>{LAYER_LABELS[l]}</option>)}</select></label>
      <label>Project (optioneel) <span class="hint">Een project bundelt taken die bij elkaar horen, zoals een verhuizing. Je mag het leeg laten.</span><select value={projectId} onChange={(e) => setProjectId(val(e))}><option value="">Geen</option>{options.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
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
      <ErrorNote message={error} />
      <div class="form-actions">
        <button type="button" class="btn" onClick={onClose}>Annuleren</button>
        <button type="submit" class="btn primary" disabled={busy}>Opslaan</button>
      </div>
    </form>
  );
}

export function ConceptForm({ onClose, saved }: { onClose: () => void; saved?: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    try {
      await api("/plan/drafts", { method: "POST", body: { text } });
      saved?.();
      onClose();
    } catch { setError("Bewaren is niet gelukt."); }
  };
  return (
    <form class="plan-form form plan-concept" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label>Of schrijf het kort op <input value={text} maxLength={1000} placeholder="Bijv. iets met oma en een cadeau" onInput={(e) => setText(val(e))} /></label>
      <p class="muted">De volgende ronde zoekt de datum erbij; jij controleert het onder Meer.</p>
      <ErrorNote message={error} />
      <div class="form-actions"><button type="submit" class="btn" disabled={!text.trim()}>Bewaar als concept</button></div>
    </form>
  );
}

export function Plan({ onClose, date, onNotice }: { onClose: () => void; date?: string; onNotice?: Notify }) {
  const { data, error, reload } = usePoll<PlanOptions>("/plan/options", undefined, 60000);
  return (
    <div>
      <ErrorNote message={data ? error : null} />
      {data ? <PlanForm options={data} date={date} onClose={onClose} onNotice={onNotice} /> : <Loading error={error} onRetry={reload} />}
      <ConceptForm onClose={onClose} />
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
