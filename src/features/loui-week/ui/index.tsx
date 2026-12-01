// Top tab "Mijn week" (HC-48, right after Overzicht; before: Meer > Mijn week, HC-40, ADR 0018) and the Meer row "Wandscherm" (link card + tick log).
// The week lives in my-week/ui/section.tsx; it is registered from this module because this is the module the acceptance mount
// helper (mountApp, locked) loads for the Meer entry that used to be "Week van Loui". The loui-week server routes stay until the ADR 0016 TECH-DEBT removal.
import type { UiContribution } from "../../../ui/registry";
import { MyWeekSection } from "../../my-week/ui/section";
import { WallSection } from "../../wall/ui";

export const ui: UiContribution = {
  topTabs: [{ id: "mijn-week", label: "Mijn week", order: 15, component: MyWeekSection }],
  meerSections: [{ id: "wandscherm", title: "Wandscherm", order: 40, component: WallSection }],
};
