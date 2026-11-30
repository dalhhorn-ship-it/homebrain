// Test helper (not a test): on a phone the tabs live behind the "Menu" button (ADR 0015), so a test opens it first.
// Wraps the acceptance helpers without changing them.
import { gotoTab, tabButton, type Mount } from "../../tests/acceptance/mobile-ux-act-paths/helpers";

export async function goTab(m: Mount, name: string): Promise<void> {
  if (!tabButton(m, name)) {
    const menu = m.all((n) => n.props["data-menu"] === "button")[0];
    if (!menu) throw new Error("no tab bar and no Menu button");
    await m.click(menu);
  }
  await gotoTab(m, name);
}

/** Meer -> section (by visible title). */
export async function goMeer(m: Mount, section: string | RegExp): Promise<void> {
  await goTab(m, "Meer");
  const b = m.button(section);
  if (!b) throw new Error(`Meer section ${String(section)} missing`);
  await m.click(b);
}
