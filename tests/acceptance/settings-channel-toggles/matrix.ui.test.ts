// HC-38 slice 2 (PRD settings-channel-toggles c6, c7, c8 UI half, c12 confirm step): Instellingen > "Wat de app verstuurt" (HC-62; was Meer > Instellingen > "Wat gaat waarheen") through the Shell
// (tiny vnode renderer, shipped CSS cascade for tap areas, effects on, fake document), laptop = matrix, phone = one card per kind.
// The screen's data path and payload are not named by the PRD: they come from the matrixFixture adapter (helpers.ts, ADR 0017: GET /settings/channels).
// Elements are found by role="switch" and the accessible name "<kind> in <channel>" only; "row"/"card" = the smallest element holding the kind's
// label and exactly its own switches. Layout is approximated (no browser): see tests/acceptance/mobile-ux-act-paths/helpers.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, P2, fixtures, installEnv, openMenu, loadAll, mountApp, net, pathTo, pressKey, tapArea, textOf, writes, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";
import { ALL_KINDS, APPLICABLE, CHANNELS, DEFAULTS, NOT_APPLICABLE, isApplicable, matrixFixture, type Channel, type Kind } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); });

const KIND_SRC: Record<Kind, string> = { study_day: "studiedag(en)?", holiday: "vakantie(s)?", birthday: "verjaardag(en)?", event: "afspra(ak|ken)", test: "toets(en)?", deadline: "deadline(s)?", other: "overig", schedule: "schema", taak: "taken", oefenen: "oefenen", meenemen: "meenemen" };
const CHANNEL_SRC: Record<Channel, string> = { agenda: "agenda", wall: "wandscherm", weekmail: "weekmail", kanban: "kanban" };
const nameRe = (k: Kind, c: Channel) => new RegExp(`^${KIND_SRC[k]}\\b.*\\bin\\b.*${CHANNEL_SRC[c]}`, "i");
const labelRe = (k: Kind) => new RegExp(`\\b${KIND_SRC[k]}\\b`, "i");
const norm = (x: string) => x.replace(/\s+/g, " ").trim();

const defaultsMap = () => new Map<string, boolean>(DEFAULTS.map(([k, c, on]) => [`${k}|${c}`, on]));

/** Accessible name: aria-label, else aria-labelledby target, else an enclosing label, else own text. */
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
const disabled = (n: N) => n.props.disabled === true || n.props["aria-disabled"] === true || n.props["aria-disabled"] === "true";
const find = (m: Mount, k: Kind, c: Channel) => switches(m).filter((n) => nameRe(k, c).test(accName(m, n)));
const must = (m: Mount, k: Kind, c: Channel): N => { const f = find(m, k, c); if (f.length === 0) throw new Error(`no switch named "${k} in ${c}" on the screen`); return f[0]!; };
const isOn = (n: N) => String(n.props["aria-checked"]);

/** Smallest element holding the kind's label and exactly its own `want` switches (and no other kind's). */
function holder(m: Mount, k: Kind): N | undefined {
  const mine = Channel_s(k).flatMap((c) => find(m, k, c));
  if (mine.length === 0) return undefined;
  const all = switches(m).filter((n) => !disabled(n));
  const path = pathTo(m, mine[0]!);
  for (let i = path.length - 2; i >= 0; i--) {
    const sw = m.all((n) => n.props.role === "switch", path[i]!.kids).filter((n) => !disabled(n));
    if (sw.some((n) => !mine.includes(n))) return undefined;
    if (mine.every((n) => sw.includes(n)) && labelRe(k).test(norm(textOf(path[i]!)))) return path[i];
  }
  void all;
  return undefined;
}
const Channel_s = (k: Kind): Channel[] => CHANNELS.filter((c) => isApplicable(k, c));

async function open(vp: VP, matrix = defaultsMap()): Promise<Mount> {
  installEnv(vp);
  loadAll();
  const fx = matrixFixture(matrix);
  fixtures[fx.path] = fx.body;
  const m = await mountApp(vp);
  // RETARGETED by HC-62 (PRD settings-screen): Instellingen is its own destination (phone: last hamburger row; iPad/laptop: the gear), the
  // matrix is the section "Wat de app verstuurt" on that page; no Meer > Instellingen > "Wat gaat waarheen" any more.
  if (vp.layout === "phone") {
    await openMenu(m);
    const nav = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0]!;
    await m.click(m.buttons(nav.kids).find((b) => norm(textOf(b)) === "Instellingen")!);
  } else {
    await m.click(m.buttons().find((b) => b.props["aria-label"] === "Instellingen")!);
  }
  await m.settle();
  return m;
}
async function toggle(m: Mount, sw: N) {
  const h = ["onClick", "onChange", "onInput"].find((p) => typeof sw.props[p] === "function");
  if (!h) throw new Error("switch has no handler");
  await m.fire(sw, h, { checked: isOn(sw) !== "true" });
}

for (const vp of [L, P2]) {
  const shape = vp.layout === "laptop" ? "matrix" : "cards";
  describe(`HC-38 matrix UI (${vp.w}px, ${shape})`, () => {
    // RETARGETED by HC-62 (location: Instellingen page; section 'Wat de app verstuurt'; title text kept so the test id stays stable)
    it("c6: the screen is reachable in Meer, Instellingen, titled 'Wat gaat waarheen', with the three channel labels", async () => {
      const m = await open(vp);
      const t = m.text();
      expect(t).toMatch(/Wat de app verstuurt/i);
      for (const c of ["Agenda + uitnodiging", "Wandscherm", "Weekmail", "Kanban"]) expect(t, c).toContain(c);
      expect(t).toContain("Standaard herstellen");
    });

    it("c6: every applicable cell has exactly one switch named '<kind> in <channel>' with role=switch and aria-checked reflecting the stored state", async () => {
      const stored = defaultsMap();
      stored.set("test|agenda", true);
      stored.set("study_day|wall", false);
      stored.set("taak|weekmail", false);
      const m = await open(vp, stored);
      for (const [k, c] of APPLICABLE) {
        const f = find(m, k, c);
        expect(f, `${k} in ${c}`).toHaveLength(1);
        expect(isOn(f[0]!), `${k} in ${c} aria-checked`).toBe(String(stored.get(`${k}|${c}`)));
      }
      expect(switches(m).filter((n) => !disabled(n))).toHaveLength(APPLICABLE.length);
    });

    it(`c6: ${vp.layout === "laptop" ? "one row per kind of a matrix with the three channels as columns" : "one card per kind"}, each holding exactly its own switches (3 for date kinds, 2 for Schema, Taken, Oefenen, Meenemen)`, async () => {
      const m = await open(vp);
      const seen = new Set<N>();
      for (const k of ALL_KINDS) {
        const h = holder(m, k);
        expect(h, `${k}: row/card`).toBeTruthy();
        seen.add(h!);
        expect(m.all((n) => n.props.role === "switch" && !disabled(n), h!.kids), `${k}: switches in its row/card`).toHaveLength(Channel_s(k).length);
      }
      expect(seen.size, "distinct rows/cards").toBe(ALL_KINDS.length);
    });

    it("c6: every switch has a tap target of at least 44 px", async () => {
      const m = await open(vp);
      for (const [k, c] of APPLICABLE) {
        const a = tapArea(m, must(m, k, c), vp.w);
        expect(Math.min(a.width, a.height), `${k} in ${c}: ${Math.round(a.width)}x${Math.round(a.height)}`).toBeGreaterThanOrEqual(44);
      }
    });

    it("c6: a switch toggles by keyboard (Space): a native button/input does it through click, anything else must handle the Space key", async () => {
      const m = await open(vp);
      const sw = must(m, "test", "wall");
      expect(sw.props.tabIndex ?? sw.props.tabindex, "reachable by Tab").not.toBe(-1);
      const native = sw.tag === "button" || sw.tag === "input";
      if (native) {
        expect(typeof sw.props.onClick === "function" || typeof sw.props.onChange === "function", "native switch has a handler").toBe(true);
        expect(sw.props.type === undefined || sw.props.type === "button" || sw.props.type === "checkbox").toBe(true);
        await toggle(m, sw); // browsers turn Space on a focused button/checkbox into this click
      } else {
        expect(typeof sw.props.onKeyDown === "function", "non-native switch handles keys").toBe(true);
        await pressKey(m, " ", pathTo(m, sw));
      }
      expect(writes().length, "Space saved the switch").toBeGreaterThanOrEqual(1);
      expect(isOn(must(m, "test", "wall"))).toBe("false");
    });

    it("c7: a toggle saves at once (no Opslaan button needed) and shows a confirmation", async () => {
      const m = await open(vp);
      await toggle(m, must(m, "test", "wall"));
      expect(writes()).toHaveLength(1);
      expect(m.text()).toMatch(/opgeslagen|bewaard/i);
      expect(isOn(must(m, "test", "wall"))).toBe("false");
    });

    it("c7: when the save fails the switch goes back and a message says so", async () => {
      const m = await open(vp);
      net.fail = true;
      const sw = must(m, "study_day", "weekmail");
      expect(isOn(sw)).toBe("true");
      await toggle(m, sw);
      expect(writes().length, "a save was attempted").toBeGreaterThanOrEqual(1);
      expect(isOn(must(m, "study_day", "weekmail")), "reverted").toBe("true");
      expect(m.text()).toMatch(/niet gelukt|mislukt|lukte niet|fout|probeer|niet opgeslagen/i);
      expect(m.text(), "no false confirmation").not.toMatch(/opgeslagen(?!\s*niet)/i);
    });

    // RETARGETED by HC-62 (title kept so the id stays stable): the grid shows a dash, the phone cards do not show n/a channels at all
    it("c8: not-applicable cells (Schema, Taken, Oefenen, Meenemen in Agenda) are not interactive and show a dash", async () => {
      const m = await open(vp);
      for (const [k, c] of NOT_APPLICABLE) {
        for (const n of find(m, k, c)) expect(disabled(n), `${k} in ${c} must be disabled`).toBe(true);
        if (vp.layout === "phone") expect(find(m, k, c), `${k} in ${c}: hidden on a phone (HC-62 c10)`).toHaveLength(0);
      }
      for (const k of ["schedule", "taak", "oefenen", "meenemen"] as const) {
        const h = holder(m, k);
        expect(h, `${k}: row/card`).toBeTruthy();
        if (vp.layout === "phone") expect(norm(textOf(h!)), `${k}: no dash on a phone card`).not.toMatch(/[–—]/); // RETARGETED by HC-62: n/a channels are hidden on phone
        else expect(norm(textOf(h!)), `${k}: dash in the not-applicable cell`).toMatch(/[–—-]/);
      }
      const before = writes().length;
      for (const [k, c] of NOT_APPLICABLE) for (const n of find(m, k, c)) { const h = ["onClick", "onChange"].find((p) => typeof n.props[p] === "function"); if (h && !n.props.disabled) { /* aria-disabled only: handler must be inert */ await m.fire(n, h, {}); } }
      expect(writes().length, "no write for a not-applicable cell").toBe(before);
    });

    // RETARGETED by HC-62 (title kept so the id stays stable): in-page alertdialog, never window.confirm
    it("c12: 'Standaard herstellen' asks for confirmation: declined (or not confirmed) nothing is saved; confirmed, a restore is sent", async () => {
      let m = await open(vp);
      vi.stubGlobal("confirm", () => { throw new Error("window.confirm must not be used"); });
      expect(m.button(/Standaard herstellen/i)).toBeTruthy();
      await m.click(m.button(/Standaard herstellen/i)!);
      expect(m.all((n) => n.props.role === "alertdialog"), "an in-page confirm step").toHaveLength(1);
      expect(writes(), "nothing saved before the user confirms").toHaveLength(0);
      await m.click(m.button(/^Annuleren$/)!);
      expect(writes(), "cancelled: nothing saved").toHaveLength(0);
      m = await open(vp);
      await m.click(m.button(/Standaard herstellen/i)!);
      expect(writes(), "nothing saved until the in-page confirm is pressed").toHaveLength(0);
      await m.click(m.button(/^Ja, herstel$/i)!);
      expect(writes(), "exactly one restore request").toHaveLength(1);
    });
  });
}
