// HC-51 helpers: the signed-in Shell through the test renderer (as tests/acceptance/mijn-week-tab-print-margins-theme), with a week model the
// test controls. Public surface only. The model shape is the ADR 0016 one (MyWeek). CSS is read from the shipped files via the shared cascade engine.
import { readFileSync } from "node:fs";
import { Mount as MountCls, doc, fixtures, gotoTab, installEnv, loadAll, route, pathTo, computed, visibleName, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";
export { gotoTab, pathTo, computed, visibleName, type Mount, type N, type VP };
export { L, T, P1 } from "../mobile-ux-act-paths/helpers";
export { tapArea, isSel } from "../mobile-ux-act-paths/helpers";

export const BOARD_CSS = readFileSync("public/board.css", "utf8");
export interface B { start: string | null; end: string | null; title: string; tag: string }
export interface Task { id: string; title: string; done: boolean }
export interface Opts { days?: Record<number, B[]>; tasks?: Task[]; kid?: "Loui" | "Edial" }

const KIDS = [{ id: "k-loui", name: "Loui" }, { id: "k-edial", name: "Edial" }];
export const model = (kid: string, o: Opts) => {
  const tasks = (o.tasks ?? []).map((t) => ({ ...t, due: "2026-11-26", late: false }));
  return {
    kid: KIDS.find((k) => k.id === kid || k.name === kid) ?? KIDS[0], kids: KIDS, today: "2026-11-25",
    week: { monday: "2026-11-23", sunday: "2026-11-29", isoWeek: 48, label: "23 - 29 november" }, prev: "2026-11-16", next: "2026-12-02",
    days: Array.from({ length: 7 }, (_, i) => ({ date: `2026-11-${23 + i}`, note: null, blocks: o.days?.[i] ?? [] })),
    tasks, more: 0, progress: { done: tasks.filter((t) => t.done).length, total: tasks.length },
  };
};

/** The real Shell with `o` served as the week of every kid. Opens on the Mijn week tab. */
export async function mountWeek(vp: VP, o: Opts = {}, kid: string | null = null) {
  installEnv(vp); loadAll();
  route(/\/wall\/link$/, () => ({ active: false, mode: null, createdAt: null }));
  route(/\/wall\/ticks/, () => ({ ticks: [] }));
  route(/week/, (c) => (c.method === "GET" ? model(new URL(c.url, "http://x").searchParams.get("kid") ?? kid ?? "Loui", o) : undefined));
  for (const p of ["/my-week", "/wall/week", "/loui-week", "/my-week/week"]) fixtures[p] = model(kid ?? "Loui", o);
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { h } = await import("preact");
  const mk = () => new MountCls(h(Shell as any, { me: "Dan", registry: buildRegistry(featureUis as Record<string, any>), layout: vp.layout, onUnauthorized: () => undefined, onLogout: () => undefined }));
  const m = mk();
  await m.settle();
  await gotoTab(m, "Mijn week");
  await m.settle();
  return { m, mk };
}

export const text = (m: Mount) => m.text().replace(/\s+/g, " ");
export const named = (m: Mount, re: RegExp) => m.all((n) => (n.tag === "button" || n.tag === "a" || n.props.role === "button" || n.props.role === "radio") && re.test(visibleName(n) || String(n.props["aria-label"] ?? "")));
export const exact = (m: Mount, name: string) => named(m, new RegExp(`^${name}$`))[0];
export const printLink = (m: Mount) => m.all((n) => n.tag === "a" && (/^Afdrukken \(A4\)$/.test(visibleName(n)) || n.props["aria-label"] === "Afdrukken (A4)"))[0];
export const css = (path: N[], w: number) => computed(path, w, BOARD_CSS);
export const holds = (m: Mount, needle: string) => m.all((n) => visibleName(n).includes(needle));
/** The deepest element whose text holds every needle (a card, a tile). */
export function deepestWith(m: Mount, needles: string[]): N | undefined {
  const hit = m.all((n) => { const t = visibleName(n); return needles.every((x) => t.includes(x)); });
  return hit[hit.length - 1];
}
export const ancestors = (m: Mount, n: N) => pathTo(m, n);
export { doc };
