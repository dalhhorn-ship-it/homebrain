// HC-33 review points 1-2: an undo that is offered always works, and no discard waits without a visible undo.
// Runs through the Shell with the acceptance fixtures (helpers only; nothing in tests/acceptance is changed).
import { afterEach, describe, expect, it, vi } from "vitest";
import { goMeer as gotoMeer, goTab as gotoTab } from "../../../ui/phone-nav.testkit";
import { P1, fixtures, installEnv, loadAll, mountApp, textOf, visibleName, wait, writes, type Mount, type N } from "../../../../tests/acceptance/mobile-ux-act-paths/helpers";

// The harness never unmounts, so effect cleanups are recorded and run by hand to simulate leaving the screen.
const cleanups = vi.hoisted(() => [] as (() => void)[]);
vi.mock("preact/hooks", async () => {
  const hooks = (await import("../../../../tests/acceptance/mobile-ux-act-paths/helpers")).hooks;
  const useEffect = (fn: () => void | (() => void), deps?: unknown[]) => hooks.useEffect(() => { const c = fn(); if (typeof c === "function") cleanups.push(c); return c; }, deps);
  return { ...hooks, useEffect };
});
vi.mock("../../../ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../../../../tests/acceptance/mobile-ux-act-paths/helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

const item = (id: string, title: string) => ({
  id, reason: "low_confidence", reasonLabel: "Onzeker", confidence: 0.5, createdAt: "2026-11-24T10:00:00Z", targetType: "date", targetId: `t-${id}`, title,
  targetMissing: false, needs: null, proposed: { start: "2026-12-03", end: null, allDay: true, kind: "event", kidId: "loui", visibility: "family", due: null },
  summary: null, sources: [], mail: null,
});
const rowOf = (m: Mount, needle: string) => m.all((n) => n.tag === "li" && textOf(n).includes(needle)).at(-1);
const btnIn = (m: Mount, root: N | undefined, name: RegExp) => (root ? m.buttons(root.kids).find((b) => name.test(visibleName(b))) : undefined);
const discards = () => writes().filter((c) => /\/review\/[^/]+\/discard/.test(c.url)).map((c) => c.url.match(/review\/([^/]+)\/discard/)![1]);

async function open() {
  installEnv(P1); loadAll({ review: 2 });
  fixtures["/review"] = { items: [item("a", "Ouderavond A"), item("b", "Rapportgesprek B")] };
  const m = await mountApp(P1);
  await gotoMeer(m, /^Controleren/);
  return m;
}

describe("Weggooien with undo", () => {
  it("leaving the screen withdraws the offer and does not send the discard: the item stays", async () => {
    const m = await open();
    await m.click(btnIn(m, rowOf(m, "Ouderavond A"), /^Weggooien$/)!);
    expect(m.button(/^Ongedaan maken$/)).toBeTruthy();
    await gotoTab(m, "Overzicht");
    cleanups.forEach((c) => c()); // the Controleren screen unmounts
    await m.settle();
    expect(m.button(/^Ongedaan maken$/), "no undo offered for something that is not pending").toBeFalsy();
    await wait(m, 15000);
    expect(discards(), "nothing was discarded behind the user's back").toEqual([]);
  });

  it("discarding a second proposal commits the first at once (no hidden pending discard), and the second can still be undone", async () => {
    const m = await open();
    await m.click(btnIn(m, rowOf(m, "Ouderavond A"), /^Weggooien$/)!);
    expect(discards()).toEqual([]);
    await m.click(btnIn(m, rowOf(m, "Rapportgesprek B"), /^Weggooien$/)!);
    expect(discards(), "A went through when B replaced its toast").toEqual(["a"]);
    await m.click(m.button(/^Ongedaan maken$/)!);
    expect(rowOf(m, "Rapportgesprek B"), "B is back").toBeTruthy();
    await wait(m, 15000);
    expect(discards()).toEqual(["a"]);
  });
});
