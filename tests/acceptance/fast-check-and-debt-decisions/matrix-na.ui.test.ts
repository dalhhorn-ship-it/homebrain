// HC-42 (PRD fast-check-and-debt-decisions c12): a not-applicable cell in the settings matrix is announced as a disabled switch in the off state,
// labelled "niet van toepassing". Same DOM harness and ADR 0017 fixture as settings-channel-toggles/matrix.ui.test.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, P2, fixtures, installEnv, openMenu, loadAll, mountApp, pathTo, textOf, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";
import { DEFAULTS, NOT_APPLICABLE, matrixFixture } from "../settings-channel-toggles/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); });

const norm = (x: string) => x.replace(/\s+/g, " ").trim();
function accName(m: Mount, n: N): string {
  if (typeof n.props["aria-label"] === "string") return norm(n.props["aria-label"]);
  const by = n.props["aria-labelledby"];
  if (typeof by === "string") {
    const t = by.split(/\s+/).map((id) => m.all((x) => x.props.id === id)[0]).filter(Boolean).map((x) => textOf(x!)).join(" ");
    if (norm(t)) return norm(t);
  }
  const lab = pathTo(m, n).reverse().find((a) => a.tag === "label");
  return norm(lab ? textOf(lab) : textOf(n));
}
const isTrue = (v: unknown) => v === true || v === "true";
const isFalse = (v: unknown) => v === false || v === "false";

for (const vp of [L, P2] as VP[]) {
  describe(`HC-42 matrix not-applicable cells (${vp.w}px)`, () => {
    it("c12: every not-applicable cell is role=switch, aria-checked=false, aria-disabled=true and named 'niet van toepassing'", async () => {
      installEnv(vp);
      loadAll();
      const fx = matrixFixture(new Map(DEFAULTS.map(([k, c, on]) => [`${k}|${c}`, on])));
      fixtures[fx.path] = fx.body;
      const m = await mountApp(vp);
      // RETARGETED by HC-62 (PRD settings-screen): Instellingen is its own destination (phone: last hamburger row; laptop: the gear).
      if (vp.layout === "phone") {
        await openMenu(m);
        const menu = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0]!;
        await m.click(m.buttons(menu.kids).find((b) => norm(textOf(b)) === "Instellingen")!);
      } else {
        await m.click(m.buttons().find((b) => b.props["aria-label"] === "Instellingen")!);
      }
      await m.settle();
      const na = m.all((n) => n.props.role === "switch").filter((n) => /niet van toepassing/i.test(accName(m, n)));
      // RETARGETED by HC-62 (PRD settings-screen c10): the phone cards do not show not-applicable channels at all; the grid keeps one disabled switch per cell.
      expect(na.length, vp.layout === "phone" ? "phone: no not-applicable switches" : "one switch per not-applicable cell").toBe(vp.layout === "phone" ? 0 : NOT_APPLICABLE.length);
      for (const n of na) {
        expect(isFalse(n.props["aria-checked"]), `aria-checked=false, got ${String(n.props["aria-checked"])}`).toBe(true);
        expect(isTrue(n.props["aria-disabled"]), `aria-disabled=true, got ${String(n.props["aria-disabled"])}`).toBe(true);
      }
    });
  });
}
