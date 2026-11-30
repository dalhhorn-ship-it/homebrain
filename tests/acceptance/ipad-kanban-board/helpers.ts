// Board helpers: locate columns and cards in the rendered tree using only the contract the PRD states
// (aria-labels, names, roles), never class names or tag choices.
import { nameOf, textOf, type Mount, type N } from "../ipad-kanban-layout/harness";

export const COLS = ["Nieuw", "Te doen", "Bezig", "Klaar"] as const;
export const colLabel = (n: N) => /^(Nieuw|Triage|Te doen|Bezig|Klaar), \d+ taken?$/.test(String(n.props["aria-label"] ?? ""));

/** Outermost element that holds exactly one column-labelled node (and so the column's cards). */
export function column(m: Mount, name: string): N {
  const label = m.all((n) => colLabel(n) && String(n.props["aria-label"]).startsWith(`${name},`))[0];
  if (!label) throw new Error(`no column labelled "${name}, N taken"`);
  let best = label;
  const holders = m.all((n) => m.flat(n.kids).includes(label)).filter((n) => m.flat(n.kids).filter(colLabel).length === 1);
  if (holders.length) best = holders[0]!; // outermost first (walk is pre-order)
  return best;
}
export const inCol = (m: Mount, name: string) => m.text([column(m, name)]);

/** Innermost element whose text holds every needle. */
export function holding(m: Mount, needles: string[]): N | undefined {
  const hits = m.all((n) => { const t = textOf(n); return needles.every((x) => t.includes(x)); });
  return hits[hits.length - 1];
}
/** Ancestors-or-self of `target`, innermost first. */
export function chain(m: Mount, target: N): N[] {
  return m.all((n) => n === target || m.flat(n.kids).includes(target)).reverse();
}
export const withHandler = (m: Mount, target: N, handler: string) => chain(m, target).find((n) => typeof n.props[handler] === "function");
export const switchNamed = (m: Mount, name: RegExp) =>
  m.all((n) => name.test(nameOf(n)) && (["switch", "checkbox"].includes(n.props.role) || n.tag === "input" || (n.tag === "button" && (n.props["aria-pressed"] !== undefined || n.props["aria-checked"] !== undefined))))[0];

export async function typeInto(m: Mount, input: N, value: string) {
  for (const h of ["onInput", "onChange"]) if (typeof input.props[h] === "function") await m.fire(input, h, { value });
}
