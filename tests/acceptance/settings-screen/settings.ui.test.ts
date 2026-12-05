// HC-62 (PRD settings-screen c1-c16): Instellingen as its own screen. Real Shell, tiny vnode renderer, shipped CSS cascade, effects on, fake
// document (see tests/acceptance/mobile-ux-act-paths/helpers.ts). Approximations: no browser, so focus, sticky behaviour and horizontal scroll
// are read from resolved CSS / the element tree only. Data comes through usePoll fixtures: /settings/channels (ADR 0017 shape, HC-38 helpers)
// and /settings/parents (HC-46 CONTRACT.md). Elements are found by role/name/visible text, never by class.
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, P2, T, computed, doc, fixtures, installEnv, loadAll, mountApp, net, openMenu, pathTo, pressKey, px, tapArea, textOf, typeInto, win, writes, gotoTab, type Mount, type N, type VP } from "../mobile-ux-act-paths/helpers";
import { ALL_KINDS, APPLICABLE, NOT_APPLICABLE, DEFAULTS, matrixFixture, type Channel, type Kind } from "../settings-channel-toggles/helpers";

const ctl = vi.hoisted(() => ({ failing: new Set<string>(), loading: new Set<string>(), reloads: [] as string[] }));
vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => {
  const helpers = await import("../mobile-ux-act-paths/helpers");
  return {
  ...(await orig<any>()),
  usePoll: (path: string | null) => {
    if (path && ctl.failing.has(path.split("?")[0]!)) return { data: null, error: new Error("boom"), reload: async () => { ctl.reloads.push(path); } };
    if (path && ctl.loading.has(path.split("?")[0]!)) return { data: null, error: null, reload: async () => undefined };
    const p = helpers.poll(path) as any;
    return { ...p, reload: async () => { if (path) ctl.reloads.push(path); } };
  },
  };
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); ctl.failing.clear(); ctl.loading.clear(); ctl.reloads.length = 0; });

const SECTIONS = ["Gezin", "Agenda en meldingen", "Weergave", "Wandscherm", "Automatisering", "Account"];
const norm = (x: string) => x.replace(/\s+/g, " ").trim();
const name = (n: N) => norm(String(n.props["aria-label"] ?? "") || textOf(n));
const isCur = (n: N) => n.props["aria-current"] === "page" || n.props["aria-current"] === true || n.props["aria-current"] === "true";
const KIND_SRC: Record<Kind, string> = { study_day: "studiedag(en)?", holiday: "vakantie(s)?", birthday: "verjaardag(en)?", event: "afspra(ak|ken)", test: "toets(en)?", deadline: "deadline(s)?", other: "overig", schedule: "schema", taak: "taken", oefenen: "oefenen", meenemen: "meenemen" };
const CH_SRC: Record<Channel, string> = { agenda: "agenda", wall: "wandscherm", weekmail: "weekmail", kanban: "kanban" };
const nameRe = (k: Kind, c: Channel) => new RegExp(`^${KIND_SRC[k]}\\b.*\\bin\\b.*${CH_SRC[c]}`, "i");
const switches = (m: Mount) => m.all((n) => n.props.role === "switch");
const disabled = (n: N) => n.props.disabled === true || n.props["aria-disabled"] === true || n.props["aria-disabled"] === "true";
const find = (m: Mount, k: Kind, c: Channel) => switches(m).filter((n) => nameRe(k, c).test(name(n)));
const must = (m: Mount, k: Kind, c: Channel): N => { const f = find(m, k, c); if (!f.length) throw new Error(`no switch "${k} in ${c}"`); return f[0]!; };
const isOn = (n: N) => String(n.props["aria-checked"]);
const heads = (m: Mount, tag: string) => m.all((n) => n.tag === tag).map((n) => norm(textOf(n)));
const defaults = () => new Map<string, boolean>(DEFAULTS.map(([k, c, on]) => [`${k}|${c}`, on]));
const PARENTS = (a = true, b = true) => ({ parents: [{ owner: "Dan", email: "dan@example.test", active: a }, { owner: "Partner", email: "partner@example.test", active: b }], audit: [] });
async function toggle(m: Mount, sw: N) { const h = ["onClick", "onChange", "onInput"].find((p) => typeof sw.props[p] === "function"); if (!h) throw new Error("switch has no handler"); await m.fire(sw, h, { checked: isOn(sw) !== "true" }); }

async function openSettings(vp: VP, o: { parents?: unknown; matrix?: Map<string, boolean>; before?: () => void } = {}): Promise<Mount> {
  installEnv(vp);
  loadAll();
  const fx = matrixFixture(o.matrix ?? defaults());
  fixtures[fx.path] = fx.body;
  fixtures["/settings/parents"] = o.parents ?? PARENTS();
  o.before?.();
  const m = await mountApp(vp);
  if (vp.layout === "phone") {
    await openMenu(m);
    const nav = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0]!;
    const row = m.buttons(nav.kids).find((b) => name(b) === "Instellingen");
    if (!row) throw new Error("hamburger menu has no Instellingen row");
    await m.click(row);
  } else {
    const gear = m.buttons().find((b) => b.props["aria-label"] === "Instellingen");
    if (!gear) throw new Error("no gear button with aria-label Instellingen");
    await m.click(gear);
  }
  await m.settle();
  return m;
}

describe("HC-62 navigation", () => {
  it("c1: on a phone the hamburger menu ends with 'Instellingen' after a divider; one tap opens the page; Meer no longer lists it", async () => {
    installEnv(P2); loadAll();
    const m = await mountApp(P2);
    await openMenu(m);
    const nav = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0]!;
    const rows = m.buttons(nav.kids);
    const last = rows[rows.length - 1]!;
    expect(name(last), "last row").toBe("Instellingen");
    const flat = m.flat(nav.kids);
    const dividerBefore = flat.slice(0, flat.indexOf(last)).some((n) => n.tag === "hr" || n.props.role === "separator" || /divider|separator/i.test(String(n.props.class ?? n.props.className ?? "")));
    expect(dividerBefore, "a divider sits above the Instellingen row").toBe(true);
    await m.click(last);
    await m.settle();
    expect(heads(m, "h1")).toContain("Instellingen");
    await gotoTab(m, "Meer");
    expect(m.buttons().filter((b) => /^Instellingen/.test(name(b))).length, "Meer lists no Instellingen").toBe(0);
  });

  it("c2: on iPad the tab bar has a 44x44 gear button named Instellingen, aria-current=page while the page is open", async () => {
    installEnv(T); loadAll();
    const m = await mountApp(T);
    const gear = () => m.buttons().find((b) => b.props["aria-label"] === "Instellingen");
    expect(gear(), "gear button").toBeTruthy();
    const a = tapArea(m, gear()!, T.w);
    expect(a.width).toBeGreaterThanOrEqual(44);
    expect(a.height).toBeGreaterThanOrEqual(44);
    expect(isCur(gear()!), "not current before opening").toBe(false);
    await m.click(gear()!);
    await m.settle();
    expect(isCur(gear()!), "current while open").toBe(true);
    expect(heads(m, "h1")).toContain("Instellingen");
  });

  it("c3: the old Meer deep link to Instellingen shows the Instellingen page", async () => {
    installEnv(T); loadAll();
    (globalThis as any).location.search = "?tab=meer&section=instellingen";
    (globalThis as any).location.href = "http://localhost/?tab=meer&section=instellingen";
    const m = await mountApp(T);
    expect(heads(m, "h1")).toContain("Instellingen");
    expect(heads(m, "h2")).toContain("Gezin");
  });
});

describe("HC-62 page structure", () => {
  for (const vp of [P2, T]) {
    it(`c4: one h1 Instellingen and exactly the six h2 sections in order; the filler is gone (${vp.w}px)`, async () => {
      const m = await openSettings(vp);
      expect(heads(m, "h1")).toEqual(["Instellingen"]);
      expect(heads(m, "h2")).toEqual(SECTIONS);
      expect(m.text()).not.toContain("Meer instellingen volgen.");
    });
  }

  it("c5: on iPad a nav 'Instellingen' lists the six sections with the current one marked", async () => {
    const m = await openSettings(T);
    const nav = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Instellingen")[0];
    expect(nav, "sticky section list").toBeTruthy();
    const items = m.all((n) => (n.tag === "a" || n.tag === "button") && SECTIONS.includes(name(n)), nav!.kids);
    expect(items.map(name)).toEqual(SECTIONS);
    expect(items.filter(isCur), "exactly one current").toHaveLength(1);
    const st = computed(pathTo(m, nav!), T.w);
    expect(st.position === "sticky" || pathTo(m, nav!).some((a) => computed(pathTo(m, a), T.w).position === "sticky"), "sticky").toBe(true);
  });

  it("c5: on a phone the section list is hidden and nothing forces horizontal scroll at 390 px", async () => {
    const m = await openSettings(P2);
    const nav = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Instellingen")[0];
    if (nav) expect(computed(pathTo(m, nav), P2.w).display, "section list hidden").toBe("none");
    for (const n of m.all(() => true)) {
      const st = computed(pathTo(m, n), P2.w);
      expect(["auto", "scroll"], `<${n.tag}> overflow-x`).not.toContain(st["overflow-x"] ?? "visible");
      const mw = px(st["min-width"], { w: P2.w, fs: 16 });
      if (mw !== null) expect(mw, `<${n.tag}> min-width`).toBeLessThanOrEqual(P2.w);
    }
  });
});

describe("HC-62 saving", () => {
  it("c6: a toggle shows exactly one 'Opgeslagen.' toast and no inline status line", async () => {
    const m = await openSettings(P2);
    await toggle(m, must(m, "test", "wall"));
    expect(writes()).toHaveLength(1);
    expect(m.text().split("Opgeslagen.").length - 1, "confirmations").toBe(1);
    const statuses = m.all((n) => n.props.role === "status" && /opgeslagen/i.test(textOf(n)));
    expect(statuses, "one live region carries the confirmation").toHaveLength(1);
    expect(isOn(must(m, "test", "wall"))).toBe("false");
  });

  it("c6: the theme applies instantly with no toast", async () => {
    const m = await openSettings(P2);
    const dark = m.all((n) => n.props.role === "radio" && name(n) === "Donker")[0];
    expect(dark, "Donker radio").toBeTruthy();
    await m.click(dark!);
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(m.text()).not.toMatch(/Opgeslagen\./);
    expect(writes(), "theme is local").toHaveLength(0);
  });

  it("c7: a failed save snaps the switch back and shows the retry toast", async () => {
    const m = await openSettings(P2);
    net.fail = true;
    expect(isOn(must(m, "study_day", "weekmail"))).toBe("true");
    await toggle(m, must(m, "study_day", "weekmail"));
    expect(writes().length).toBeGreaterThanOrEqual(1);
    expect(isOn(must(m, "study_day", "weekmail")), "reverted").toBe("true");
    expect(m.text()).toContain("Opslaan lukte niet. Probeer het opnieuw.");
    expect(m.text()).not.toContain("Opgeslagen.");
  });
});

describe("HC-62 load and offline states", () => {
  it("c8: a failing section shows '<naam> laden lukte niet.' with 'Opnieuw proberen', other sections keep working", async () => {
    const m = await openSettings(P2, { before: () => ctl.failing.add("/settings/parents") });
    expect(m.text()).toContain("Ouders laden lukte niet.");
    const retry = m.button(/^Opnieuw proberen$/);
    expect(retry, "retry button").toBeTruthy();
    await m.click(retry!);
    expect(ctl.reloads.some((p) => p.startsWith("/settings/parents")), "retry reloads that section").toBe(true);
    expect(switches(m).length, "matrix still works").toBeGreaterThan(0);
    expect(heads(m, "h2")).toEqual(SECTIONS);
  });

  it("c8: while a section loads it shows two skeleton rows, not the word Laden", async () => {
    const m = await openSettings(P2, { before: () => ctl.loading.add("/settings/parents") });
    const gezin = m.all((n) => n.tag === "h2" && norm(textOf(n)) === "Gezin")[0]!;
    const card = pathTo(m, gezin).reverse().find((a) => m.all((n) => /skeleton/i.test(String(n.props.class ?? n.props.className ?? "")), a.kids).length > 0);
    expect(card, "skeleton inside the Gezin section").toBeTruthy();
    expect(m.all((n) => /skeleton/i.test(String(n.props.class ?? n.props.className ?? "")), card!.kids).length).toBeGreaterThanOrEqual(2);
    expect(m.text()).not.toMatch(/Laden\.\.\./);
  });

  it("c9: offline disables the switches with the message, Thema still works", async () => {
    installEnv(P2);
    vi.stubGlobal("navigator", { onLine: false });
    const m = await openSettings(P2);
    win.dispatch("offline", {});
    await m.settle();
    expect(m.text()).toContain("Geen verbinding. Wijzigen kan straks weer.");
    const all = switches(m);
    expect(all.length).toBeGreaterThan(0);
    for (const s of all) expect(disabled(s), name(s)).toBe(true);
    const light = m.all((n) => n.props.role === "radio" && name(n) === "Licht")[0]!;
    await m.click(light);
    expect(localStorage.getItem("theme")).toBe("light");
  });
});

describe("HC-62 matrix", () => {
  it("c10: on a phone one card per kind, one row per applicable channel, 44x44 switches, n/a channels not shown", async () => {
    const m = await openSettings(P2);
    for (const [k, c] of APPLICABLE) {
      const f = find(m, k, c);
      expect(f, `${k} in ${c}`).toHaveLength(1);
      const a = tapArea(m, f[0]!, P2.w);
      expect(Math.min(a.width, a.height), `${k} in ${c} target`).toBeGreaterThanOrEqual(44);
    }
    for (const [k, c] of NOT_APPLICABLE) expect(find(m, k, c), `${k} in ${c} hidden`).toHaveLength(0);
    expect(switches(m).filter((n) => !disabled(n) && APPLICABLE.some(([k, c]) => nameRe(k, c).test(name(n))))).toHaveLength(APPLICABLE.length);
    const cards = new Set<N>();
    for (const k of ALL_KINDS) {
      const mine = APPLICABLE.filter(([kk]) => kk === k).map(([, c]) => must(m, k, c));
      const path = pathTo(m, mine[0]!);
      let holder: N | undefined;
      for (let i = path.length - 2; i >= 0; i--) { const sw = m.all((n) => n.props.role === "switch", path[i]!.kids); if (sw.some((s) => !mine.includes(s))) break; if (mine.every((s) => sw.includes(s))) holder = path[i]; }
      expect(holder, `${k} card`).toBeTruthy();
      expect(new RegExp(KIND_SRC[k], "i").test(norm(textOf(holder!))), `${k} card shows the kind`).toBe(true);
      cards.add(holder!);
    }
    expect(cards.size).toBe(ALL_KINDS.length);
  });

  it("c11: on iPad the matrix is a grid with a sticky header and 44x44 switch cells; n/a cells are not interactive", async () => {
    const m = await openSettings(T);
    const grid = m.all((n) => n.tag === "table" || n.props.role === "grid" || n.props.role === "table")[0];
    expect(grid, "grid").toBeTruthy();
    const head = m.all((n) => n.tag === "thead" || n.tag === "th" || n.props.role === "columnheader", grid!.kids)[0];
    expect(head, "header cells").toBeTruthy();
    expect(pathTo(m, head!).some((a) => computed(pathTo(m, a), T.w).position === "sticky"), "sticky header").toBe(true);
    for (const [k, c] of APPLICABLE) { const a = tapArea(m, must(m, k, c), T.w); expect(Math.min(a.width, a.height), `${k} in ${c}`).toBeGreaterThanOrEqual(44); }
    for (const [k, c] of NOT_APPLICABLE) for (const n of find(m, k, c)) expect(disabled(n)).toBe(true);
    const before = writes().length;
    for (const [k, c] of NOT_APPLICABLE) for (const n of find(m, k, c)) { const h = ["onClick", "onChange"].find((p) => typeof n.props[p] === "function"); if (h && !n.props.disabled) await m.fire(n, h, {}); }
    expect(writes().length).toBe(before);
  });

  for (const vp of [P2, T]) {
    it(`c12: switches keep role, aria-checked, the name '<kind> in <channel>' and toggle with Space (${vp.w}px)`, async () => {
      const stored = defaults(); stored.set("test|agenda", true); stored.set("study_day|wall", false);
      const m = await openSettings(vp, { matrix: stored });
      for (const [k, c] of APPLICABLE) expect(isOn(must(m, k, c)), `${k} in ${c}`).toBe(String(stored.get(`${k}|${c}`)));
      const sw = must(m, "test", "wall");
      expect(sw.props.tabIndex ?? sw.props.tabindex).not.toBe(-1);
      if (sw.tag === "button" || sw.tag === "input") await toggle(m, sw);
      else { expect(typeof sw.props.onKeyDown).toBe("function"); await pressKey(m, " ", pathTo(m, sw)); }
      expect(writes().length).toBeGreaterThanOrEqual(1);
      expect(isOn(must(m, "test", "wall"))).toBe("false");
    });
  }

  it("c13: the change log is a closed details 'Laatste wijzigingen' under the matrix; 'Standaard herstellen' asks in an alertdialog", async () => {
    const m = await openSettings(P2);
    const det = m.all((n) => n.tag === "details")[0];
    expect(det, "details").toBeTruthy();
    expect(det!.props.open === true || det!.props.open === "" || det!.props.open === "open", "closed").toBe(false);
    const summary = m.all((n) => n.tag === "summary", det!.kids)[0];
    expect(norm(textOf(summary!))).toContain("Laatste wijzigingen");
    const flat = m.flat();
    const lastSwitch = Math.max(...switches(m).filter((s) => /\bin\b/i.test(name(s)) && APPLICABLE.some(([k, c]) => nameRe(k, c).test(name(s)))).map((s) => flat.indexOf(s)));
    expect(flat.indexOf(det!), "log under the matrix").toBeGreaterThan(lastSwitch);
    vi.stubGlobal("confirm", () => { throw new Error("window.confirm must not be used"); });
    const restore = m.button(/Standaard herstellen/i);
    expect(restore).toBeTruthy();
    await m.click(restore!);
    expect(m.all((n) => n.props.role === "alertdialog"), "alertdialog").toHaveLength(1);
    expect(writes(), "nothing saved before confirming").toHaveLength(0);
  });
});

describe("HC-62 Weergave, Gezin, Account", () => {
  it("c14: Thema is a radiogroup Systeem/Licht/Donker, 44 px, Systeem on a fresh device, helper 'Alleen op dit apparaat.'", async () => {
    const m = await openSettings(P2);
    const group = m.all((n) => n.props.role === "radiogroup")[0];
    expect(group, "radiogroup").toBeTruthy();
    const radios = m.all((n) => n.props.role === "radio", group!.kids);
    expect(radios.map(name)).toEqual(["Systeem", "Licht", "Donker"]);
    for (const r of radios) expect(tapArea(m, r, P2.w).height, name(r)).toBeGreaterThanOrEqual(44);
    expect(radios.map((r) => String(r.props["aria-checked"]))).toEqual(["true", "false", "false"]);
    expect(m.text()).toContain("Alleen op dit apparaat.");
  });

  it("c15: Ouders: the last active parent's switch is disabled with its hint; both active means both enabled", async () => {
    let m = await openSettings(P2, { parents: PARENTS(true, true) });
    expect(m.text()).not.toContain("Er moet minimaal één ouder actief blijven.");
    m = await openSettings(P2, { parents: PARENTS(true, false) });
    expect(m.text()).toContain("Er moet minimaal één ouder actief blijven.");
    const own = switches(m).filter((s) => !APPLICABLE.some(([k, c]) => nameRe(k, c).test(name(s))));
    expect(own.filter(disabled), "exactly the last active parent's switch is disabled").toHaveLength(1);
  });

  it("c15: an invalid e-mail is rejected inline under the field and not saved; a valid one is saved on Enter", async () => {
    const m = await openSettings(P2, { parents: PARENTS() });
    const field = () => m.all((n) => n.tag === "input" && (n.props.type === "email" || /dan@example/.test(String(n.props.value ?? ""))))[0]!;
    expect(field(), "e-mail field").toBeTruthy();
    await typeInto(m, field(), "geen-adres");
    await m.fire(field(), "onBlur", {});
    expect(writes(), "invalid e-mail not sent").toHaveLength(0);
    expect(m.text()).toMatch(/geen geldig|ongeldig/i);
    await typeInto(m, field(), "nieuw@example.test");
    await pressKey(m, "Enter", pathTo(m, field()));
    const w = writes();
    expect(w).toHaveLength(1);
    expect(JSON.stringify(w[0]!.body)).toContain("nieuw@example.test");
  });

  it("c16: Uitloggen is the last button on the page; Wandscherm and Automatisering rows open the existing screens", async () => {
    const m = await openSettings(P2);
    const buttons = m.buttons();
    expect(name(buttons[buttons.length - 1]!)).toBe("Uitloggen");
    const h2s = m.all((n) => n.tag === "h2");
    const flat = m.flat();
    expect(flat.indexOf(h2s[h2s.length - 1]!), "Account is last").toBeGreaterThan(flat.indexOf(h2s[0]!));
    for (const target of ["Wandscherm", "Automatisering"]) {
      const mm = await openSettings(P2);
      const h2 = mm.all((n) => n.tag === "h2" && norm(textOf(n)) === target)[0]!;
      const card = pathTo(mm, h2).reverse().find((a) => mm.buttons(a.kids).some((b) => new RegExp(target, "i").test(name(b))) || mm.all((n) => n.tag === "a", a.kids).length > 0);
      const row = card && (mm.buttons(card.kids).find((b) => new RegExp(target, "i").test(name(b))) ?? mm.all((n) => n.tag === "a", card.kids)[0]);
      expect(row, `${target} row`).toBeTruthy();
      await mm.click(row!);
      await mm.settle();
      expect(heads(mm, "h2"), `${target} opened another screen`).not.toContain("Gezin");
    }
  });
});
void doc;
