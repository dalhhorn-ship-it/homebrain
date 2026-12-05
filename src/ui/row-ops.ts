// What a swipe, the detail sheet or the Delete key does to a row (HC-61): hide it at once, tell the server, show the undo toast.
// A Date delete is a soft delete on the server (status rejected); a card delete parks the card in column "deleted" (ADR 0022).
import { useState } from "preact/hooks";
import type { CardView, DateView } from "../features/views/domain/views";
import { api } from "./api";
import type { Notify } from "./toast";

export interface RowOps {
  removeDate(d: DateView): void;
  removeCard(c: CardView): void;
  /** Tick a task off ("'title' afgevinkt", undo puts it back where it was). */
  finish(c: CardView): void;
  /** "Terug naar open" on a done task. */
  reopen(c: CardView): void;
}

const post = (path: string, body: unknown = {}) => api(path, { method: "POST", body }).then(() => true, () => false);
const FAILED = "Dat lukte niet";

export function useRowOps(o: {
  notify?: Notify;
  reload: () => unknown;
  /** Save done / open for a card; `column` is the column it should end in. Resolves to whether it worked. */
  setDone?: (c: CardView, done: boolean, column: string) => Promise<boolean>;
  /** The row leaves the list when ticked (Overzicht); in Taken it moves to Klaar instead. */
  hideOnDone?: boolean;
}): { hidden: ReadonlySet<string>; ops: RowOps } {
  const [ids, setIds] = useState<readonly string[]>([]);
  const hide = (id: string) => setIds((h) => (h.includes(id) ? h : [...h, id]));
  const show = (id: string) => setIds((h) => h.filter((x) => x !== id));
  const said = (text: string, undo?: () => void) => o.notify?.(text, undo);
  const settle = async () => { await o.reload(); };

  /** Hide, save, offer undo. `restore` is the undo request; it waits for the first save so the two never cross. */
  const remove = (id: string, title: string, removePath: string, restorePath: string, restoreBody: unknown) => {
    hide(id);
    const first = post(removePath);
    void first.then(async (ok) => {
      if (!ok) { show(id); said(FAILED); }
      await settle();
    });
    said(`'${title}' verwijderd`, () => {
      show(id);
      void first.then(async (ok) => {
        if (!ok) return;
        if (!(await post(restorePath, restoreBody))) { hide(id); said(FAILED); }
        await settle();
      });
    });
  };

  const setDone = o.setDone ?? (async () => true);
  const ops: RowOps = {
    removeDate: (d) => remove(d.id, d.title, `/dates/${d.id}/remove`, `/dates/${d.id}/restore`, { status: d.status === "proposed" ? "proposed" : "confirmed" }),
    removeCard: (c) => remove(c.id, c.title, `/views/cards/${c.id}/remove`, `/views/cards/${c.id}/restore`, { column: c.column }),
    finish: (c) => {
      if (o.hideOnDone) hide(c.id);
      const saved = setDone(c, true, "done");
      void saved.then((ok) => { if (!ok) { show(c.id); said(FAILED); } });
      said(`'${c.title}' afgevinkt`, () => { show(c.id); void saved.then((ok) => (ok ? setDone(c, false, c.column) : undefined)); });
    },
    reopen: (c) => {
      const saved = setDone(c, false, "todo");
      void saved.then((ok) => { if (!ok) said(FAILED); });
      said(`'${c.title}' weer open`, () => void saved.then((ok) => (ok ? setDone(c, true, "done") : undefined)));
    },
  };
  return { hidden: new Set(ids), ops };
}
