// HC-51 UI (PRD settings-kanban-channel c1 matrix half, c11): the fourth column "Kanban" in Instellingen > "Wat de app verstuurt" (HC-62; was Meer > Instellingen > "Wat gaat waarheen"), laptop = matrix,
// phone = one card per row. Same harness as settings-channel-toggles/matrix.ui.test.ts. The data path and payload are not named by the PRD: the fixture
// is the ADR 0017 payload (GET /settings/channels) with a `kanban` channel whose cells are applicable only for taak|oefenen|meenemen.
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, P2, fixtures, installEnv, openMenu, loadAll, mountApp, net, pathTo, pressKey, textOf, writes, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";
import { matrixFixture } from "../settings-channel-toggles/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); });

const ROWS = ["taak", "oefenen", "meenemen"] as const;
const WORD: Record<string, string> = { taak: "taken", oefenen: "oefenen", meenemen: "meenemen" };
const norm = (x: string) => x.replace(/\s+/g, " ").trim();
const nameRe = (k: string) => new RegExp(`^${WORD[k]}\\b.*\\bin\\b.*kanban`, "i");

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
const switches = (m: Mount) => m.all((n) => n.props.role === "switch");
const find = (m: Mount, k: string) => switches(m).filter((n) => nameRe(k).test(accName(m, n)));
const must = (m: Mount, k: string): N => { const f = find(m, k); if (f.length === 0) throw new Error(`no switch named "${k} in Kanban" on the screen`); return f[0]!; };
const isOn = (n: N) => String(n.props["aria-checked"]);

/** ADR 0017 payload for the HC-38 matrix, plus the kanban channel (applicable for card rows only, default on). */
function payload(kanban: Record<string, boolean> = {}) {
  const fx = matrixFixture(new Map());
  const body: any = JSON.parse(JSON.stringify(fx.body));
  body.channels = [...body.channels.filter((c: any) => c.id !== "kanban"), { id: "kanban", label: "Kanban" }];
  for (const r of body.rows) {
    const card = (ROWS as readonly string[]).includes(r.id);
    r.cells.kanban = card ? { applicable: true, value: kanban[r.id] ?? true, default: true } : { applicable: false, value: false, default: false };
  }
  return { path: fx.path, body };
}
async function open(vp: VP, kanban: Record<string, boolean> = {}): Promise<Mount> {
  installEnv(vp);
  loadAll();
  const fx = payload(kanban);
  fixtures[fx.path] = fx.body;
  const m = await mountApp(vp);
  // RETARGETED by HC-62 (PRD settings-screen): Instellingen is its own destination (phone: last hamburger row; iPad/laptop: the gear); the matrix is
  // the section "Wat de app verstuurt" on that page, no longer Meer > Instellingen > "Wat gaat waarheen".
  if (vp.layout === "phone") {
    await openMenu(m);
    const menu = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0]!;
    await m.click(m.buttons(menu.kids).find((b) => norm(textOf(b)) === "Instellingen")!);
  } else {
    await m.click(m.buttons().find((b) => b.props["aria-label"] === "Instellingen")!);
  }
  await m.settle();
  // the one piece of Kanban UI the screen does not render from the payload alone (PRD Scope: helper line); keeps every test here failing until the column is built
  expect(norm(m.text()), "Kanban helper line").toMatch(/geldt voor nieuwe kaarten uit mail/i);
  return m;
}
async function toggle(m: Mount, sw: N) {
  const h = ["onClick", "onChange", "onInput"].find((p) => typeof sw.props[p] === "function");
  if (!h) throw new Error("switch has no handler");
  await m.fire(sw, h, { checked: isOn(sw) !== "true" });
}

for (const vp of [L, P2]) {
  describe(`HC-51 Kanban column UI (${vp.w}px, ${vp.layout === "laptop" ? "matrix" : "cards"})`, () => {
    it("c1: a fourth channel 'Kanban' is shown with the helper line, and Taken, Oefenen, Meenemen each have exactly one Kanban switch, on", async () => {
      const m = await open(vp);
      const t = norm(m.text());
      expect(t).toContain("Kanban");
      expect(t).toMatch(/geldt voor nieuwe kaarten uit mail/i);
      expect(t).toMatch(/bestaande kaarten blijven staan/i);
      for (const k of ROWS) { expect(find(m, k), `${k} in Kanban`).toHaveLength(1); expect(isOn(find(m, k)[0]!)).toBe("true"); }
      expect(switches(m).filter((n) => /kanban/i.test(accName(m, n))), "only three Kanban switches").toHaveLength(3);
    });

    it("c1: aria-checked reflects the stored Kanban state", async () => {
      const m = await open(vp, { oefenen: false });
      expect(isOn(must(m, "oefenen"))).toBe("false");
      expect(isOn(must(m, "taak"))).toBe("true");
    });
  });
}

describe("HC-51 phone cards (390px)", () => {
  it("c11: each of Taken, Oefenen, Meenemen shows its Kanban switch with the accessible name '<rij> in Kanban'", async () => {
    const m = await open(P2);
    expect(accName(m, must(m, "oefenen"))).toMatch(/^Oefenen in Kanban$/i);
    expect(accName(m, must(m, "taak"))).toMatch(/^Taken in Kanban$/i);
    expect(accName(m, must(m, "meenemen"))).toMatch(/^Meenemen in Kanban$/i);
  });

  it("c11: Space toggles the Kanban switch and saves it at once", async () => {
    const m = await open(P2);
    const sw = must(m, "oefenen");
    expect(isOn(sw)).toBe("true");
    if (sw.tag === "button" || sw.tag === "input") await toggle(m, sw);
    else { expect(typeof sw.props.onKeyDown === "function", "non-native switch handles keys").toBe(true); await pressKey(m, " ", pathTo(m, sw)); }
    expect(writes().length, "a save was sent").toBeGreaterThanOrEqual(1);
    expect(isOn(must(m, "oefenen"))).toBe("false");
  });

  it("c11: when the save fails the switch goes back and a message says so", async () => {
    const m = await open(P2);
    net.fail = true;
    const sw = must(m, "oefenen");
    expect(isOn(sw)).toBe("true");
    await toggle(m, sw);
    expect(writes().length, "a save was attempted").toBeGreaterThanOrEqual(1);
    expect(isOn(must(m, "oefenen")), "reverted").toBe("true");
    expect(m.text()).toMatch(/niet gelukt|mislukt|lukte niet|fout|probeer|niet opgeslagen/i);
    expect(m.text(), "no false confirmation").not.toMatch(/opgeslagen(?!\s*niet)/i);
  });
});
