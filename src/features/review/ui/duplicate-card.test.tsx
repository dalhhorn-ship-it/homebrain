// HC-51: the possible_duplicate card in Controleren (exact Dutch labels from the design) and its undo window.
import { afterEach, describe, expect, it, vi } from "vitest";
import { goMeer as gotoMeer } from "../../../ui/phone-nav.testkit";
import { P1, fixtures, installEnv, loadAll, mountApp, textOf, visibleName, wait, writes, type Mount, type N } from "../../../../tests/acceptance/mobile-ux-act-paths/helpers";

vi.mock("preact/hooks", async () => (await import("../../../../tests/acceptance/mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../../../../tests/acceptance/mobile-ux-act-paths/helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

const dup = (over: Record<string, unknown> = {}) => ({
  id: "d1", reason: "possible_duplicate", reasonLabel: "Mogelijke dubbeling", confidence: 1, createdAt: "2026-11-24T10:00:00Z", targetType: "date", targetId: "t1",
  title: "Topografie Groningen", targetMissing: false, needs: null, proposed: null, summary: null, sources: [], mail: null,
  duplicate: {
    existing: { id: "t1", title: "Topografie 'Groningen'", start: "2026-12-07", hasTime: false, kidId: null, source: "m1", notes: "", hasPracticeCards: true },
    proposed: { title: "Topografie Groningen", start: "2026-12-07T08:00:00.000Z", hasTime: true, kidId: "loui", source: "m2", notes: "" },
    fill: ["kind", "tijd"],
  },
  ...over,
});
const btn = (m: Mount, name: RegExp) => m.all((n: N) => n.tag === "button" && name.test(visibleName(n)))[0];
const posts = () => writes().filter((c) => /\/review\/d1\/accept/.test(c.url));

async function open(item = dup()) {
  installEnv(P1); loadAll({ review: 1 });
  fixtures["/review"] = { items: [item] };
  const m = await mountApp(P1);
  await gotoMeer(m, /^Controleren/);
  return m;
}

describe("possible_duplicate card", () => {
  it("shows the question, the comparison, the preview and only the two decisions", async () => {
    const m = await open();
    const all = m.all((n: N) => n.tag === "li").map(textOf).join(" ");
    expect(all).toContain("Lijkt op ‘Topografie 'Groningen'’: samenvoegen of apart houden?");
    for (const w of ["Al in agenda", "Nieuw in mail", "Titel", "Dag", "Tijd", "Kind", "Bron", "Verschilt", "Vult aan"]) expect(all).toContain(w);
    expect(all).toContain("Vult aan: kind Loui, tijd 09:00");
    expect(btn(m, /^Samenvoegen$/)).toBeTruthy();
    expect(btn(m, /^Apart houden$/)).toBeTruthy();
    expect(btn(m, /^Accepteren$/)).toBeFalsy();
    expect(btn(m, /^Weggooien$/)).toBeFalsy();
    expect(btn(m, /^Aanpassen$/)).toBeFalsy();
  });

  it("Samenvoegen hides the card, offers undo, and sends the decision after the window", async () => {
    const m = await open();
    await m.click(btn(m, /^Samenvoegen$/)!);
    expect(m.button(/^Ongedaan maken$/)).toBeTruthy();
    expect(posts()).toEqual([]);
    await wait(m, 15000);
    expect(posts().map((c) => c.body)).toEqual([{ decision: "merge" }]);
  });

  it("undo restores the card and sends nothing", async () => {
    const m = await open();
    await m.click(btn(m, /^Apart houden$/)!);
    await m.click(m.button(/^Ongedaan maken$/)!);
    expect(btn(m, /^Apart houden$/)).toBeTruthy();
    await wait(m, 15000);
    expect(posts()).toEqual([]);
  });

  it("when the existing item is gone only Apart houden is offered, as the primary action", async () => {
    const item = dup();
    item.targetMissing = true;
    item.duplicate.existing = null as never;
    const m = await open(item);
    expect(m.all((n: N) => n.tag === "li").map(textOf).join(" ")).toContain("Het bijbehorende item bestaat niet meer.");
    expect(btn(m, /^Samenvoegen$/)).toBeFalsy();
    expect(btn(m, /^Apart houden$/)).toBeTruthy();
  });
});
