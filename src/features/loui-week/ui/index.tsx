// Meer > "Mijn week" (HC-40, ADR 0018) replaces the sections "Week van Loui" / "Week van Edial" (and "Wandscherm") at this place (order 30).
// The section itself lives in my-week/ui/section.tsx; it is registered from this module because this is the module the acceptance mount
// helper (mountApp, locked) loads for the Meer entry that used to be "Week van Loui". The loui-week server routes stay until the ADR 0016 TECH-DEBT removal.
import type { UiContribution } from "../../../ui/registry";
import { MyWeekSection } from "../../my-week/ui/section";

export const ui: UiContribution = {
  meerSections: [{ id: "mijn-week", title: "Mijn week", order: 30, component: MyWeekSection }],
};
