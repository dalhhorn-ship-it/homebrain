// UI side of the feature registry (ADR 0004): src/features/<name>/ui/index.tsx exports `ui`, merged here.
// Contract (FeatureUi in platform/feature.ts types the fields loosely; this file is the source of truth):
//   tabsSections: extra sections rendered at the bottom of a tab, keyed by tab id
//   meerSections: entries of the "Meer" tab (review queue, Schoolnieuws archive, Automatisering, ...)
//   pages:        reserved for full-page entries
//   plan:         the "+ Plan" sheet content (HC-10); until a feature supplies it a placeholder shows
import type { ComponentType } from "preact";
import type { FeatureUi } from "../platform/feature";
import type { Notify } from "./toast";

export const TABS = [
  { id: "overzicht", label: "Overzicht" },
  { id: "kalender", label: "Kalender" },
  { id: "toetsen", label: "Toetsen" },
  { id: "taken", label: "Taken" },
  { id: "meer", label: "Meer" },
] as const;
export type TabId = (typeof TABS)[number]["id"];

export interface SectionProps { onUnauthorized?: () => void; /** Short messages with an optional undo (the shell toast). */ onNotice?: Notify; /** Item to show highlighted when the section opens (a proposal reached from the agenda). */ focusId?: string | null; /** Open another Meer section by id (the week links to Schema). */ onOpenSection?: (id: string) => void }
export interface MeerSection { id: string; title: string; order?: number; component: ComponentType<SectionProps> }
export interface UiContribution {
  tabsSections?: Partial<Record<TabId, { id: string; component: ComponentType<SectionProps> }[]>>;
  meerSections?: MeerSection[];
  plan?: ComponentType<{ onClose: () => void; date?: string; onNotice?: Notify }>;
}

export interface UiRegistry {
  tabSections(tab: TabId): { id: string; component: ComponentType<SectionProps> }[];
  meerSections: MeerSection[];
  plan: ComponentType<{ onClose: () => void; date?: string; onNotice?: Notify }> | null;
}

export function buildRegistry(uis: Record<string, FeatureUi>): UiRegistry {
  const list = Object.keys(uis).sort().map((k) => uis[k] as UiContribution);
  return {
    tabSections: (tab) => list.flatMap((u) => u.tabsSections?.[tab] ?? []),
    meerSections: list.flatMap((u) => u.meerSections ?? []).sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.title.localeCompare(b.title)),
    plan: list.find((u) => u.plan)?.plan ?? null,
  };
}
