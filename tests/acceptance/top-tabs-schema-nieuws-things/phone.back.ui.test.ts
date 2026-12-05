// HC-35 phone, criterion 17 (Back): "when I press Back ... then it closes without navigating". Runs the real App with the history stack model
// and the real usePoll of tests/acceptance/mobile-ux-act-paths/conn.ts (history.back() fires popstate/hashchange; leaving the app at the first
// entry is recorded). Focus returning to the hamburger cannot be observed here (manual).
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, fixtures, loadAll } from "../mobile-ux-act-paths/helpers";
import { bootApp, bootEnv, settleAll, spy } from "../mobile-ux-act-paths/conn";
import { TAB_ORDER } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/conn")).hooks);
afterEach(() => { vi.unstubAllGlobals(); });

const hamburger = (m: any) => m.buttons().find((b: any) => /\bMenu\b/.test(m.text([b])) || /\bMenu\b/.test(String(b.props["aria-label"] ?? "")));
const panelOpen = (m: any) => TAB_ORDER.every((n) => m.buttons().some((b: any) => m.text([b]) === n));

describe("HC-35 phone: Back closes the menu", () => {
  it("c17: with the menu open, the browser/phone Back closes it, stays on the section and does not leave the app", async () => {
    bootEnv(P1); loadAll(); fixtures["/me"] = { owner: "Dan" };
    const m = await bootApp(P1);
    await m.click(hamburger(m));
    await m.click(m.buttons().find((b: any) => m.text([b]) === "Taken")!); await settleAll(m);
    await m.click(hamburger(m));
    expect(panelOpen(m), "menu open").toBe(true);
    (globalThis as any).history.back(); await settleAll(m);
    expect(panelOpen(m), "closed by Back").toBe(false);
    expect(m.text(m.all((n: any) => String(n.props["class"] ?? "") === "topbar-title")), "still on Taken").toContain("Taken");
    expect(spy.left, "the app was not left").toBe(false);
    expect(String(hamburger(m).props["aria-expanded"])).toBe("false");
  });
});
