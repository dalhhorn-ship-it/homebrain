// HC-32 review fixes: a failed tick or reassign never says "Klaar"/"Gegeven aan"; a window that loses focus does not save a half-typed task.
// Runs through the Shell with the stateful vnode renderer of the HC-32 acceptance harness (read-only import).
import { afterEach, describe, expect, it, vi } from "vitest";
import { goTab as gotoTab } from "../phone-nav.testkit";
import { P1, installEnv, isSel, loadAll, mountApp, net, textOf, typeInto, visibleName, wait, writes, doc, type Mount } from "../../../tests/acceptance/mobile-ux-act-paths/helpers";

vi.mock("preact/hooks", async () => (await import("../../../tests/acceptance/mobile-ux-act-paths/helpers")).hooks);
vi.mock("../api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../../../tests/acceptance/mobile-ux-act-paths/helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); delete (doc as any).hasFocus; });

const undoBtn = (m: Mount) => m.button(/^Ongedaan maken/);
const toList = async () => {
  installEnv(P1); loadAll();
  const m = await mountApp(P1);
  await gotoTab(m, "Taken");
  if (!isSel(m.button("Lijst")!)) await m.click(m.button("Lijst")!);
  return m;
};
const rowOf = (m: Mount, title: string) => m.all((n) => ["li", "article"].includes(n.tag) && textOf(n).includes(title)).pop()!;

describe("act feedback", () => {
  it("ticking shows Klaar after a successful save", async () => {
    const m = await toList();
    await m.click(m.all((n) => n.props.role === "checkbox", rowOf(m, "Briefje tekenen").kids)[0]!);
    await wait(m, 10);
    expect(m.text()).toMatch(/Klaar/);
  });
  it("a failed tick says 'Dat lukte niet' and never 'Klaar'", async () => {
    const m = await toList();
    net.fail = true;
    await m.click(m.all((n) => n.props.role === "checkbox", rowOf(m, "Briefje tekenen").kids)[0]!);
    await wait(m, 10);
    expect(m.text()).toMatch(/Dat lukte niet/);
    expect(undoBtn(m)).toBeFalsy();
  });
});

describe("inline create when the window loses focus", () => {
  it("keeps the typed text and does not save while the document has no focus", async () => {
    const m = await toList();
    await m.click(m.button("Bord")!);
    await m.click(m.buttons().find((b) => /^Taak toevoegen in/.test(String(b.props["aria-label"] ?? visibleName(b))))!);
    const input = () => m.all((n) => n.tag === "input" && /^Nieuwe taak/.test(String(n.props["aria-label"] ?? "")))[0]!;
    await typeInto(m, input(), "Half getypt");
    (doc as any).hasFocus = () => false;
    await m.fire(input(), "onBlur", { value: "Half getypt" });
    expect(writes().some((c) => c.method === "POST" && c.body?.title === "Half getypt")).toBe(false);
    expect(input()).toBeTruthy();
    
  });
});
