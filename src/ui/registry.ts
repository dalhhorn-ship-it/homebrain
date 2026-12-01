// UI side of the feature registry (ADR 0004): src/features/<name>/ui/index.tsx exports `ui`, merged here.
// Contract (FeatureUi in platform/feature.ts types the fields loosely; this file is the source of truth):
//   tabsSections: extra sections rendered at the bottom of a tab, keyed by tab id
//   topTabs:      extra top tabs (Schema, Schoolnieuws, Things to do; ADR 0015), merged with the core tabs by `order`
//   meerSections: entries of the "Meer" tab (review queue, Schoolnieuws archive, Automatisering, ...); order: Controleren 10, Automatisering 30, Wandscherm 40 (keep orders unique)
//   pages:        reserved for full-page entries
//   plan:         the "+ Plan" sheet content (HC-10); until a feature supplies it a placeholder shows
import type { ComponentType } from "preact";
import type { FeatureUi } from "../platform/feature";
import type { Notify } from "./toast";

/** The shell's own tabs; features add more through `topTabs` (ADR 0015). Orders leave room between them. */
export const TABS = [
  { id: "overzicht", label: "Overzicht", order: 10 },
  { id: "kalender", label: "Kalender", order: 20 },
  { id: "toetsen", label: "Toetsen", order: 40 },
  { id: "taken", label: "Taken", order: 50 },
  { id: "meer", label: "Meer", order: 1000 },
] as const;
export type CoreTabId = (typeof TABS)[number]["id"];
export type TabId = string;
export interface TopTab { id: string; label: string; order: number; component?: ComponentType<SectionProps> }
export type FeatureTab = TopTab & { component: ComponentType<SectionProps> };

/** What "+ Agenda" on a Things to do idea hands to the Plan sheet (nothing is saved until the parent confirms). */
export interface PlanPrefill { title: string; type: "uitje"; date?: string; notes: string }

export interface SectionProps { onUnauthorized?: () => void; /** Short messages with an optional undo (the shell toast). */ onNotice?: Notify; /** Item to show highlighted when the section opens (a proposal reached from the agenda). */ focusId?: string | null; /** Open a section by id: a top tab, else a Meer section (the week links to Schema). */ onOpenSection?: (id: string, focusId?: string) => void; /** Open the Plan sheet prefilled (Things to do, "+ Agenda"). */ onPlan?: (prefill: PlanPrefill) => void }
export interface MeerSection { id: string; title: string; order?: number; component: ComponentType<SectionProps> }
export interface UiContribution {
  tabsSections?: Partial<Record<CoreTabId, { id: string; component: ComponentType<SectionProps> }[]>>;
  topTabs?: FeatureTab[];
  meerSections?: MeerSection[];
  plan?: ComponentType<{ onClose: () => void; date?: string; onNotice?: Notify; prefill?: PlanPrefill }>;
}

export interface UiRegistry {
  tabSections(tab: string): { id: string; component: ComponentType<SectionProps> }[];
  /** Core and feature tabs, sorted by order. */
  topTabs: TopTab[];
  meerSections: MeerSection[];
  plan: ComponentType<{ onClose: () => void; date?: string; onNotice?: Notify; prefill?: PlanPrefill }> | null;
}

export function buildRegistry(uis: Record<string, FeatureUi>): UiRegistry {
  const list = Object.keys(uis).sort().map((k) => uis[k] as UiContribution);
  return {
    tabSections: (tab) => list.flatMap((u) => (u.tabsSections as Record<string, { id: string; component: ComponentType<SectionProps> }[]> | undefined)?.[tab] ?? []),
    topTabs: [...TABS, ...list.flatMap((u) => u.topTabs ?? [])].map((t): TopTab => t).sort((a, b) => a.order - b.order),
    meerSections: list.flatMap((u) => u.meerSections ?? []).sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.title.localeCompare(b.title)),
    plan: list.find((u) => u.plan)?.plan ?? null,
  };
}
