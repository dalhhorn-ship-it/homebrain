// Yearly rollover: on/after 1 Aug (Amsterdam) a Card asks Dan to confirm the new groups. Never guessed.
import { localParts, type Clock } from "../../../platform/clock";
import type { Store } from "../../../core/store";

export const ROLLOVER_TITLE = "Bevestig nieuwe groepen";
export const rolloverKey = (year: number): string => `rollover:${year}`;

/** Returns the year during August (Amsterdam), the window in which the card is created if missing. */
export function inRolloverWindow(clock: Clock): { year: number } | null {
  const d = localParts(clock.now()).date;
  return d.slice(5, 7) === "08" ? { year: Number(d.slice(0, 4)) } : null;
}

export async function runRollover(store: Store, clock: Clock): Promise<boolean> {
  const w = inRolloverWindow(clock);
  if (!w) return false;
  const { created } = await store.createCard({
    title: ROLLOVER_TITLE,
    notes: "Nieuw schooljaar: controleer de groepen van Loui en Edial en werk de groepskoppeling bij.",
    due: `${w.year}-08-01`,
    owner: "Dan",
    systemKey: rolloverKey(w.year),
  });
  return created;
}
