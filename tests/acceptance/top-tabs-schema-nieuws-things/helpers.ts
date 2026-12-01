// HC-35 acceptance (PRD top-tabs-schema-nieuws-things). Shared helpers. Public surface only: the signed-in Shell (src/ui/App.tsx) with the
// real feature registry (src/generated/features.ui), rendered by the shared stateful test renderer (tests/acceptance/ipad-kanban-layout/
// harness.ts); the tab bar is the nav labelled "Hoofdmenu" (same convention as the HC-29/30/31/32 suites). No browser: markup is
// serialised from the vnode tree. Slices are grouped by file so they can go green one at a time:
//   slice2.schoolnieuws.ui.test.ts  (criteria 7, 8)
//   slice1.schema.api.test.ts / slice1.schema.ui.test.ts / slice1.schema.live.ui.test.ts  (criteria 1-6)
//   slice3.things.ui.test.ts / slice3.plan.ui.test.ts  (criteria 9-14)
//   phone.menu.ui.test.ts / phone.back.ui.test.ts  (criteria 15-19)
import { h } from "preact";
import { Mount, type N } from "../ipad-kanban-layout/harness";

export const TAB_ORDER = ["Overzicht", "Mijn week", "Kalender", "Schema", "Toetsen", "Taken", "Schoolnieuws", "Things to do", "Meer"] as const;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string) => esc(s).replace(/"/g, "&quot;");
const VOID = new Set(["br", "hr", "img", "input"]);
export function html(x: N | string | (N | string)[]): string {
  if (Array.isArray(x)) return x.map(html).join("");
  if (typeof x === "string") return esc(x);
  const attrs = Object.entries(x.props)
    .filter(([k, v]) => !["children", "key", "ref", "style", "dangerouslySetInnerHTML"].includes(k) && typeof v !== "function" && v != null && v !== false && typeof v !== "object")
    .map(([k, v]) => ` ${k === "className" ? "class" : k}${v === true ? "" : `="${escAttr(String(v))}"`}`).join("");
  const inner = x.props.dangerouslySetInnerHTML?.__html ?? html(x.kids);
  return VOID.has(x.tag) ? `<${x.tag}${attrs}>` : `<${x.tag}${attrs}>${inner}</${x.tag}>`;
}
export const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, "&");
export const textOfHtml = (s: string) => decode(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
export const tags = (s: string, tag: string) => [...s.matchAll(new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => ({ attrs: m[1] ?? "", inner: m[2] }));
export const attr = (attrs: string, name: string) => { const m = attrs.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? decode(m[1]) : undefined; };

/** A registry contribution whose Meer section offers one button per deep-link id; it calls the public SectionProps.onOpenSection(id). */
export async function probeUi() {
  const Probe = (p: { onOpenSection?: (id: string) => void }) =>
    h("div", {}, ["schema", "schoolnieuws", "uitjes"].map((id) => h("button", { type: "button", onClick: () => p.onOpenSection?.(id) }, `probe-open-${id}`)));
  return { probe: { meerSections: [{ id: "probe", title: "Probe", component: Probe }] } };
}

/** The signed-in Shell with the real feature UIs plus the probe section. */
export async function mountShell(layout: "phone" | "tablet" | "laptop" = "laptop", opts: { probe?: boolean } = {}) {
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { Shell } = await import("../../../src/ui/App");
  const uis: Record<string, any> = { ...(featureUis as any), ...(opts.probe === false ? {} : await probeUi()) };
  const m = new Mount(h(Shell as any, { me: "Dan", registry: buildRegistry(uis), layout, onUnauthorized: () => undefined, onLogout: () => undefined }));
  await m.settle();
  return m;
}

export const hoofdmenu = (m: Mount) => m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0];
export const tabBtn = (m: Mount, name: string) => m.buttons(hoofdmenu(m)?.kids).find((b) => m.text([b]) === name);
export async function gotoTop(m: Mount, name: string) {
  const t = tabBtn(m, name);
  if (!t) throw new Error(`top tab ${name} missing`);
  await m.click(t);
  await m.settle();
}
export const isCurrent = (n: N) => [n.props["aria-current"], n.props["aria-selected"], n.props["aria-pressed"]].some((v) => v === true || v === "true" || v === "page");
/** Buttons in the page that are not part of the tab bar (e.g. the rows of the Meer menu). */
export function outsideTabBar(m: Mount): N[] {
  const bar = new Set<N>(m.buttons(hoofdmenu(m)?.kids));
  return m.buttons().filter((b) => !bar.has(b));
}
export const meerHas = (m: Mount, name: string | RegExp) => outsideTabBar(m).some((b) => (typeof name === "string" ? m.text([b]) === name : name.test(m.text([b]))));
export async function openProbe(m: Mount) {
  await gotoTop(m, "Meer");
  const b = outsideTabBar(m).find((x) => m.text([x]) === "Probe");
  if (!b) throw new Error("probe section missing in Meer");
  await m.click(b);
  await m.settle();
}
export async function deepLink(m: Mount, id: string) {
  await openProbe(m);
  const b = m.button(`probe-open-${id}`);
  if (!b) throw new Error(`probe button ${id} missing`);
  await m.click(b);
  await m.settle();
}
