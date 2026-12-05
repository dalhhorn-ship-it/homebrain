// HC-57 criterion 3 (Back): with the panel open, the browser/phone Back closes it without leaving the app. Real App with the history model
// of tests/acceptance/mobile-ux-act-paths/conn.ts. Focus return is manual (not observable here).
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, fixtures, loadAll } from "../mobile-ux-act-paths/helpers";
import { bootApp, bootEnv, settleAll, spy } from "../mobile-ux-act-paths/conn";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/conn")).hooks);
afterEach(() => { vi.unstubAllGlobals(); });

const hamburger = (m: any) => m.buttons().find((b: any) => String(b.props["aria-label"] ?? "") === "Menu");
const panel = (m: any) => m.all((n: any) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0];

describe("HC-57 c3: Back closes the panel", () => {
  it("c3: Back closes the open panel, stays on the section and does not leave the app", async () => {
    bootEnv(P1); loadAll(); fixtures["/me"] = { owner: "Dan" };
    const m = await bootApp(P1);
    const header = m.all((n: any) => n.tag === "header")[0];
    expect(m.all((n: any) => n === hamburger(m), header?.kids ?? []).length, "the hamburger sits in the top bar").toBe(1);
    await m.click(hamburger(m));
    await m.click(m.buttons(panel(m).kids).find((b: any) => m.text([b]) === "Taken")!); await settleAll(m);
    await m.click(hamburger(m));
    expect(panel(m), "panel open").toBeTruthy();
    (globalThis as any).history.back(); await settleAll(m);
    expect(panel(m), "closed by Back").toBeUndefined();
    expect(spy.left, "the app was not left").toBe(false);
    expect(String(hamburger(m).props["aria-expanded"])).toBe("false");
    await m.click(hamburger(m));
    expect(m.buttons(panel(m).kids).filter((b: any) => b.props["aria-current"] === "page").map((b: any) => m.text([b]))).toEqual(["Taken"]);
  });
});
