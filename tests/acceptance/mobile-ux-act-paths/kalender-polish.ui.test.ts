// HC-32 slice 8 (PRD mobile-ux-act-paths, criteria 53-66): Kalender on a phone, touch targets, wording. Through the Shell with fixtures.
// Approximated (no browser): tap areas, font sizes, nowrap and opacity come from the resolved shipped CSS (helpers.ts); "first viewport"
// positions (c56), the top bar fit (c62) and the strip above the tab bar (c66) come from the rough layout in layout.ts; markers (c53, c54)
// are found as day-cell children without letters or digits (dots, bars, glyphs); a legend is any element called "Legenda" that lists the
// kinds. The PRD names no marker or legend markup: see the manifest questions. c58 "remembered" = still Week/Maand after a reload.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { P1, P2, T, L, cls, columns, computed, fixtures, gotoMeer, gotoTab, holding, installEnv, isSel, loadAll, mountApp, net, pathTo, px, route, styleOf, tapArea, textOf, typeInto, visibleName, wait, win, type Mount, type N, type VP } from "./helpers";
import { layoutTree, maxContent } from "./layout";
import { dateRow, kids } from "../ipad-kanban-layout/data";
import { toDateView } from "../../../src/features/views/domain/views";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

// ---------------------------------------------------------------------------------------------------------------- fixtures
const CAL = [
  dateRow({ id: "k1", title: "Topografietoets", start: "2026-11-14", kind: "test", kid_id: "loui" }),
  dateRow({ id: "k2", title: "Schoolvoorstelling", start: "2026-11-14", kind: "event", kid_id: "edial" }),
  dateRow({ id: "k3", title: "Inleveren werkstuk", start: "2026-11-14", kind: "deadline", kid_id: "loui" }),
  dateRow({ id: "k4", title: "Herfstvakantie", start: "2026-11-02", end: "2026-11-04", kind: "holiday" }),
  dateRow({ id: "k5", title: "Studiedag leraren", start: "2026-11-10", kind: "study_day" }),
  dateRow({ id: "k6", title: "Kerstviering", start: "2026-12-02", kind: "event" }),
];
function loadCal(today = "2026-11-25") {
  loadAll();
  fixtures["/views/calendar"] = { me: "Dan", today, kids, dates: CAL.map((r) => toDateView(r)) };
}
async function toKalender(vp: VP, o: { today?: string; month?: boolean } = {}) {
  installEnv(vp);
  if (o.today) vi.setSystemTime(new Date(`${o.today}T09:00:00+01:00`));
  loadCal(o.today);
  const m = await mountApp(vp);
  await gotoTab(m, "Kalender");
  if (o.month !== false && m.button("Maand") && !isSel(m.button("Maand")!)) await m.click(m.button("Maand")!);
  return m;
}
const dayCell = (m: Mount, d: number, month: string) => m.all((n) => n.tag === "button" && new RegExp(`\\b${d} ${month}\\b`).test(String(n.props["aria-label"] ?? "")))[0]!;
const hasText = (s: string) => /[\p{L}\p{N}]/u.test(s);
/** Markers = descendants of a day cell that carry no letters or digits (dots, bars, glyphs), except the day number. */
const markers = (m: Mount, cell: N) => m.all((n) => n !== cell && !cls(n).includes("num") && !hasText(textOf(n)) && (cls(n).length > 0 || Object.keys(n.props).some((k) => k.startsWith("data-"))) && n.kids.every((k) => typeof k === "string"), cell.kids);
const kindOf = (n: N) => n.props["data-kind"] ?? n.props["data-type"] ?? cls(n).join(" ");

// ---------------------------------------------------------------------------------------------------------------- c53-c58 month grid
describe("HC-32 slice 8: the month grid on a phone", () => {
  for (const vp of [P1, P2]) {
    it(`c53: a day's marker can not be read as part of the date (dots or bars, no number beside the day number) and a legend is available (${vp.w}px)`, async () => {
      const m = await toKalender(vp);
      const cell = dayCell(m, 14, "november");
      expect(cell, "the 14 november cell").toBeTruthy();
      const num = m.all((n) => cls(n).includes("num"), cell.kids)[0]!;
      expect(visibleName(num)).toBe("14");
      const numbers = m.all((n) => n !== num && n.kids.some((k) => typeof k === "string" && /^\s*\+?\d+\s*$/.test(k)), cell.kids);
      expect(numbers.map(visibleName), "no count or number next to the day number").toHaveLength(0);
      expect(markers(m, cell).length, "markers for the three items of the day").toBeGreaterThanOrEqual(3);
      const legend = m.all((n) => /legenda/i.test(visibleName(n)) && (n.tag === "button" || n.tag === "details" || n.tag === "summary" || n.tag === "section" || n.tag === "div" || n.tag === "p" || n.tag === "h2" || n.tag === "h3"))[0];
      expect(legend, "a legend (Legenda)").toBeTruthy();
      const hit = m.all((n) => typeof n.props.onClick === "function" && /legenda/i.test(visibleName(n)))[0];
      if (hit && !/toets/i.test(m.text(pathTo(m, hit).slice(-3)))) await m.click(hit);
      const holder = m.all((n) => { const t = textOf(n); return /legenda/i.test(t) && /toets/i.test(t) && /afspraak|activiteit/i.test(t) && /deadline/i.test(t) && !n.tag.match(/^(main|body|html)$/) && !cls(n).includes("cal"); }).pop();
      expect(holder, "the legend names the kinds (toets, afspraak, deadline)").toBeTruthy();
    });
  }

  it("c54: test, event and deadline markers differ from each other, and from the holiday and study-day tint, without tapping", async () => {
    const m = await toKalender(P1);
    const cell = dayCell(m, 14, "november");
    const sig = (n: N) => {
      const s = styleOf(m, n, P1.w);
      return JSON.stringify([kindOf(n), cls(n).filter((c) => !/^(dot|marker|bar|mark)$/.test(c)).sort(), s["background-color"] ?? s.background ?? "", s.color ?? "", visibleName(n), n.props["aria-label"] ?? "", s["border-radius"] ?? "", s.width ?? "", s.height ?? ""]);
    };
    const ms = markers(m, cell);
    expect(ms.length).toBeGreaterThanOrEqual(3);
    expect(new Set(ms.map(sig)).size, "every marker of the day looks different").toBe(ms.length);
    const tints = [styleOf(m, dayCell(m, 3, "november"), P1.w), styleOf(m, dayCell(m, 10, "november"), P1.w)].map((s) => (s["background-color"] ?? s.background ?? "").trim());
    expect(tints.every((t) => t !== ""), "holiday and study-day cells are tinted").toBe(true);
    for (const mk of ms) {
      const s = styleOf(m, mk, P1.w);
      expect(tints, "a marker is not painted in a day tint").not.toContain((s["background-color"] ?? s.background ?? "x").trim());
    }
  });

  it("c55: tapping an empty day selects it and shows '+ Plan op deze dag'; the + Plan sheet does not open by itself", async () => {
    const m = await toKalender(P1);
    const cell = dayCell(m, 18, "november");
    expect(cell, "an empty day").toBeTruthy();
    expect(m.all((n) => n.props.role === "dialog"), "no sheet before").toHaveLength(0);
    await m.click(cell);
    expect(m.all((n) => n.props.role === "dialog"), "the sheet did not open by itself").toHaveLength(0);
    expect(isSel(dayCell(m, 18, "november")), "the day is selected").toBe(true);
    const plan = m.button(/^\+ Plan op deze dag$/);
    expect(plan, "'+ Plan op deze dag'").toBeTruthy();
    await m.click(plan!);
    expect(m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Plan"), "the sheet opens on the button").toHaveLength(1);
  });

  it("c56: 'Maand / Week' is visible without scrolling the filter row and the selected day's list starts in the first viewport (360px)", async () => {
    const m = await toKalender(P1);
    const maand = m.button("Maand")!, week = m.button("Week")!;
    expect(maand && week, "Maand and Week").toBeTruthy();
    const sub = pathTo(m, maand).find((a) => a.props["data-slot"] === "subbar" || cls(a).includes("subbar"))!;
    expect(sub, "sub-bar").toBeTruthy();
    const items = m.all((n) => n.tag === "button", sub.kids);
    const wraps = [sub, ...pathTo(m, maand)].some((a) => /^wrap/.test(computed(pathTo(m, a), P1.w)["flex-wrap"] ?? "") && (a === sub || cls(a).includes("filters")));
    if (!wraps) {
      let x = 0; const end = new Map<N, number>();
      for (const b of items) { x += Math.max(tapArea(m, b, P1.w).width, 44) + 8; end.set(b, x); }
      expect(end.get(week)!, "Week ends inside the screen width").toBeLessThanOrEqual(P1.w);
    }
    for (const a of pathTo(m, maand).filter((a) => a !== sub)) expect(["auto", "scroll"], `<${a.tag}> scrolls sideways`).not.toContain(styleOf(m, a, P1.w)["overflow-x"]);
    const header = m.all((n) => n.tag === "header")[0]!;
    const range = m.all((n) => cls(n).includes("rangebar"))[0];
    const top = (layoutTree(m, header, P1.w, P1.w).get(header)?.h ?? 48) + (range ? layoutTree(m, range, P1.w, P1.w).get(range)?.h ?? 0 : 0);
    const main = m.all((n) => n.tag === "main")[0]!;
    const rec = layoutTree(m, main, P1.w, P1.w, top);
    // HC-35 c15: no bottom tab bar on phone any more; the bottom edge is cut by the 44 px "Menu" button instead
    const bottom = P1.h - 44;
    const heading = m.all((n) => n.tag === "h2" && /^(zondag|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag) \d+ [a-z]+$/.test(visibleName(n)))[0];
    expect(heading, "the selected day's heading").toBeTruthy();
    expect(rec.get(heading!)!.top, `the selected day's list starts at ${Math.round(rec.get(heading!)!.top)} px, the first viewport ends at ${bottom} px`).toBeLessThan(bottom - 20);
  });

  it("c57: with today in the last week of a month, the upcoming days of the next month in the greyed row are at normal strength", async () => {
    const m = await toKalender(P1, { today: "2026-11-30" });
    const cells = m.all((n) => n.tag === "button" && /afspraken$/.test(String(n.props["aria-label"] ?? "")));
    const at = cells.findIndex((n) => cls(n).includes("today"));
    expect(at, "today's cell").toBeGreaterThan(-1);
    const upcoming = cells.slice(at + 1).filter((n) => cls(n).includes("out"));
    expect(upcoming.length, "days of December after today in the grid").toBeGreaterThan(0);
    const normal = cells.find((n) => !cls(n).includes("out") && !cls(n).includes("today") && !cls(n).includes("holiday") && !cls(n).includes("study"))!;
    const strength = (n: N) => { const s = styleOf(m, n, P1.w); const num = m.all((k) => cls(k).includes("num"), n.kids)[0]; return { opacity: s.opacity ?? "1", color: (num ? styleOf(m, num, P1.w).color : s.color) ?? "" }; };
    const base = strength(normal);
    for (const u of upcoming) {
      const st = strength(u);
      expect(Number(st.opacity), `${u.props["aria-label"]} is dimmed (opacity ${st.opacity})`).toBeGreaterThanOrEqual(Number(base.opacity));
      expect(st.color, "same text colour as a normal day").toBe(base.color);
    }
  });

  it("c58: on a phone with no stored choice Kalender opens in Week; Maand is one tap away and the choice is remembered", async () => {
    installEnv(P1); loadCal();
    const m1 = await mountApp(P1);
    await gotoTab(m1, "Kalender");
    expect(isSel(m1.button("Week")!), "Week by default").toBe(true);
    expect(m1.all((n) => n.props.role === "grid"), "no month grid by default").toHaveLength(0);
    await m1.click(m1.button("Maand")!);
    expect(m1.all((n) => n.props.role === "grid").length, "Maand after one tap").toBeGreaterThan(0);
    const m2 = await mountApp(P1); // reload: fresh app, same browser storage
    await gotoTab(m2, "Kalender");
    expect(isSel(m2.button("Maand")!), "the choice is remembered").toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------- c59 tap areas
const CONTROL = (n: N) => {
  const c = cls(n);
  if (n.tag !== "button" && n.tag !== "a" && n.tag !== "input" && n.tag !== "select") return false;
  return c.some((x) => ["chip", "icon-btn", "search-btn", "plan", "range-label", "hit"].includes(x)) || n.props.role === "switch" || /^‹/.test(visibleName(n)) || /^(Vorige|Volgende|Zoeken)$/.test(String(n.props["aria-label"] ?? visibleName(n)));
};
const segButtons = (m: Mount) => m.all((n) => n.tag === "button" && pathTo(m, n).some((a) => cls(a).includes("seg")));
async function checkTargets(m: Mount, vp: VP, where: string) {
  const all = [...new Set([...m.all(CONTROL), ...segButtons(m)])];
  for (const c of all) {
    const a = tapArea(m, c, vp.w);
    const name = (visibleName(c) || String(c.props["aria-label"] ?? c.props.title ?? c.tag)).slice(0, 30);
    expect(Math.min(a.width, a.height), `${where}: "${name}" (${vp.w}px) tap area ${Math.round(a.width)}x${Math.round(a.height)}`).toBeGreaterThanOrEqual(44);
  }
  return all.length;
}
describe("HC-32 slice 8: touch targets, login, shortcuts, top bar", () => {
  for (const vp of [P1, P2]) {
    it(`c59: chips, switches, '‹ Meer', range arrows, search results, the top-bar search and + Plan have a tap area of at least 44x44 (${vp.w}px)`, async () => {
      installEnv(vp); loadCal();
      const m = await mountApp(vp);
      let seen = await checkTargets(m, vp, "Overzicht");
      await gotoTab(m, "Kalender"); seen += await checkTargets(m, vp, "Kalender");
      if (m.button("Maand") && !isSel(m.button("Maand")!)) await m.click(m.button("Maand")!);
      seen += await checkTargets(m, vp, "Kalender maand");
      await gotoTab(m, "Taken"); seen += await checkTargets(m, vp, "Taken");
      await gotoMeer(m, "Controleren"); seen += await checkTargets(m, vp, "Meer > Controleren");
      await m.click(m.all((n) => n.props["data-action"] === "search")[0]!);
      const input = m.all((n) => n.tag === "input")[0]!;
      await typeInto(m, input, "Studiedag");
      expect(m.all((n) => cls(n).includes("hit")).length, "search results").toBeGreaterThan(0);
      seen += await checkTargets(m, vp, "Zoeken");
      expect(seen, "controls were found").toBeGreaterThan(15);
    });
  }

  it("c60: on the login screen at 360 px the text keeps a side margin of at least 16 px", async () => {
    installEnv(P1);
    const { LoginScreen } = await import("../../../src/ui/App");
    const { h } = await import("preact");
    const { Mount: M } = await import("./helpers");
    const m = new M(h(LoginScreen as any, {}));
    await m.settle();
    const main = m.all((n) => n.tag === "main")[0]!;
    const st = styleOf(m, main, P1.w);
    const box = (side: "left" | "right") => {
      const explicit = px(st[`margin-${side}`], { w: P1.w, fs: 16 });
      const short = st.margin?.split(/\s+/); const fromShort = short ? px(short.length === 1 ? short[0] : short[side === "left" ? (short.length > 3 ? 3 : 1) : 1], { w: P1.w, fs: 16 }) : null;
      return (explicit ?? fromShort ?? 0) + (px(st[`padding-${side}`], { w: P1.w, fs: 16 }) ?? 0);
    };
    const maxW = px(st["max-width"], { w: P1.w, fs: 16 });
    const auto = maxW !== null && /auto/.test(st.margin ?? "") ? Math.max(0, (P1.w - maxW) / 2) : 0;
    expect(Math.min(box("left"), box("right")) + auto, "side margin of the login text").toBeGreaterThanOrEqual(16);
    expect(m.text()).toContain("Inloggen");
  });

  it("c61: a touch layout shows no keyboard-shortcut hint (⌘K) anywhere, also in the search dialog", async () => {
    installEnv(P1); loadCal();
    const m = await mountApp(P1);
    const strings = (root: (N | string)[]) => m.flat(root).flatMap((n) => [textOf(n), ...Object.entries(n.props).filter(([k, v]) => ["title", "aria-label", "placeholder", "aria-keyshortcuts", "alt"].includes(k) && typeof v === "string").map(([, v]) => String(v))]);
    expect(strings(m.tree).filter((s) => /⌘|ctrl\s*\+?\s*k/i.test(s)), "Overzicht").toHaveLength(0);
    await m.click(m.all((n) => n.props["data-action"] === "search")[0]!);
    expect(strings(m.tree).filter((s) => /⌘|ctrl\s*\+?\s*k/i.test(s)), "search dialog").toHaveLength(0);
  });

  for (const w of [768, 820, 900]) {
    it(`c62: at ${w} px the top bar stays on one line, the range label and + Plan do not wrap`, async () => {
      const vp: VP = { w, h: 1024, layout: "tablet" };
      for (const tab of ["Overzicht", "Kalender"]) {
        installEnv(vp); loadCal();
        const m = await mountApp(vp);
        if (tab !== "Overzicht") await gotoTab(m, tab);
        const header = m.all((n) => n.tag === "header")[0]!;
        // HC-35 (Scope + risks, top bar): with eight tabs the tab nav may scroll within itself, never the page. So the tab nav is
        // not counted into the width the rest of the bar must fit in, but it must be its own horizontal scroller (shrinkable).
        const tabNav = header.kids.find((k): k is N => typeof k !== "string" && k.tag === "nav" && k.props["aria-label"] === "Hoofdmenu");
        if (tabNav) {
          const ts = styleOf(m, tabNav, w);
          expect(["auto", "scroll"], `${tab}: the tab nav scrolls within itself`).toContain(ts["overflow-x"]);
          expect(ts["min-width"], `${tab}: the tab nav can shrink`).toBe("0");
        }
        const items = header.kids.filter((k): k is N => typeof k !== "string" && !cls(k).includes("spacer") && k !== tabNav);
        const natural = items.reduce((a, n) => a + maxContent(m, n, w), 0);
        const hs = computed(pathTo(m, header), w);
        const gap = px(hs.gap, { w, fs: 16 }) ?? 8; const pad = (px(hs["padding-left"], { w, fs: 16 }) ?? 0) + (px(hs["padding-right"], { w, fs: 16 }) ?? 0);
        expect(natural + gap * items.length + pad, `${tab}: the bar's content (${Math.round(natural)} px) fits in ${w} px`).toBeLessThanOrEqual(w);
        for (const n of [m.all((k) => cls(k).includes("range-label"), header.kids)[0], m.all((k) => cls(k).includes("plan"), header.kids)[0]]) {
          expect(n, `${tab}: range label and + Plan are in the top bar`).toBeTruthy();
          expect(styleOf(m, n!, w)["white-space"] ?? "normal", `${tab}: "${visibleName(n!)}" can wrap`).toMatch(/nowrap/);
        }
      }
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------- c63 wording
async function everyScreen(vp: VP, o: { drafts?: boolean } = {}) {
  installEnv(vp);
  loadAll(o.drafts ? { drafts: [{ id: "dr1", text: "iets met oma en een cadeau", createdAt: "2026-11-24T10:00:00Z" }] } : {});
  return mountApp(vp);
}
const allStrings = (m: Mount) => m.flat().flatMap((n) => [textOf(n), ...Object.entries(n.props).filter(([k, v]) => ["title", "aria-label", "placeholder"].includes(k) && typeof v === "string").map(([, v]) => String(v))]).join(" | ");
describe("HC-32 slice 8: agreed wording", () => {
  it("c63: the board column is 'Nieuw' (not 'Triage')", async () => {
    const m = await everyScreen(T);
    await gotoTab(m, "Taken");
    const labels = columns(m).map((n) => String(n.props["aria-label"]).split(",")[0]);
    expect(labels[0]).toBe("Nieuw");
    expect(labels).not.toContain("Triage");
    expect(m.button("Taak toevoegen in Nieuw"), "+ button named per column").toBeTruthy();
  });

  it("c63: 'Alleen app' reads 'Alleen in de app' in Kalender", async () => {
    const m = await everyScreen(P1);
    await gotoTab(m, "Kalender");
    expect(m.button(/^Alleen in de app$/), "the layer chip").toBeTruthy();
    expect(allStrings(m)).not.toMatch(/Alleen app/);
  });

  it("c63: 'Print week' reads 'Week afdrukken' on Loui's and Edial's week", async () => {
    const m = await everyScreen(P1);
    await gotoMeer(m, /^Week van Loui/);
    const link = m.all((n) => (n.tag === "a" || n.tag === "button") && /afdrukken/i.test(visibleName(n)))[0];
    expect(link && visibleName(link)).toBe("Week afdrukken");
    expect(allStrings(m)).not.toMatch(/Print week/);
  });

  it("c63: 'Weg' reads 'Weggooien' on a draft concept", async () => {
    const m = await everyScreen(P1, { drafts: true });
    await gotoTab(m, "Taken");
    const concepts = m.button(/^Concepten/);
    if (concepts && !m.text().includes("iets met oma")) await m.click(concepts);
    expect(m.text(), "the draft is shown").toContain("iets met oma");
    expect(m.button("Weggooien"), "Weggooien").toBeTruthy();
    expect(m.button("Weg"), "no 'Weg'").toBeUndefined();
  });

  it("c63: in + Plan 'Project (optioneel)' has an explanatory hint and the modal has no Claude-ronde wording (concept line removed by HC-29)", async () => {
    const m = await everyScreen(P1);
    await m.click(m.button("+ Plan")!);
    const dlg = m.all((n) => n.props.role === "dialog")[0]!;
    const label = m.all((n) => n.tag === "label" && /^Project/.test(visibleName(n)), dlg.kids)[0]!;
    expect(label, "Project (optioneel)").toBeTruthy();
    const parent = pathTo(m, label).slice(-2)[0]!;
    const at = parent.kids.indexOf(label);
    const near = [label, parent.kids[at + 1], parent.kids[at - 1]].filter((x): x is N => !!x && typeof x !== "string");
    const hint = near.map((n) => textOf(n)).join(" ").replace(/Project \(optioneel\)/, "").replace(/Geen|Verhuizing/g, "").replace(/\s+/g, " ").trim();
    const described = String(label.props["aria-describedby"] ?? "") !== "";
    expect(hint.length >= 20 || described, `an explanatory hint next to the Project field (found: "${hint.slice(0, 40)}")`).toBe(true);
    expect(m.text()).not.toContain("Het volgende Claude-ronde");
  });

  it("c63: no parent-facing text names 'Claude': screens, Meer sections, + Plan, and the run error reasons the server sends to Automatisering", async () => {
    const m = await everyScreen(P1, { drafts: true });
    const seen: string[] = [allStrings(m)];
    for (const tab of ["Kalender", "Toetsen", "Taken"]) { await gotoTab(m, tab); seen.push(allStrings(m)); }
    await gotoTab(m, "Meer");
    const sectionButtons = (mm: Mount) => mm.all((n) => n.tag === "li", mm.all((n) => n.tag === "ul" && cls(n).includes("rows"))[0]?.kids).map((li) => mm.buttons(li.kids)[0]).filter(Boolean) as N[];
    const count = sectionButtons(m).length;
    expect(count, "Meer sections").toBeGreaterThan(3);
    for (let i = 0; i < count; i++) { // a fresh app per section: leaving a section by the Meer tab is criterion 64
      const mm = await everyScreen(P1, { drafts: true });
      await gotoTab(mm, "Meer");
      await mm.click(sectionButtons(mm)[i]!);
      seen.push(allStrings(mm));
    }
    await m.click(m.button("+ Plan")!); seen.push(allStrings(m));
    const bad = seen.join(" | ").match(/[^|]*Claude[^|]*/g);
    expect(bad, "text naming Claude").toBeNull();
    // the texts that reach Automatisering from the server (error reasons) too
    const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
    const { createStore } = await import("../../../src/core");
    const store = createStore(t.db, t.clock);
    const cookie = await signIn(t, "parent-a@example.test");
    const run = await store.createRunReport({ automation: "triage" });
    await store.updateRunReport(run.id, { counts: { mails: 1, skipped: 0, dates: 0, cards: 0, review: 0, dropped: 0, droppedPast: 0, droppedBoilerplate: 0, duplicates: 0 }, errors: ["m1:bad_json", "m2:wrong_schema", "m3:too_long"], status: "partial", finishedAt: "2026-12-02T09:00:00Z" });
    const res = await t.request("/api/app/runs", { headers: { cookie, accept: "application/json" } });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text, "the run payload carries error reasons").toMatch(/JSON|geldig|antwoord/i);
    expect(text).not.toMatch(/Claude/);
  });
});

// ---------------------------------------------------------------------------------------------------------------- c64-c66
const SCREENS: { name: string; go: (m: Mount) => Promise<void>; h1: RegExp }[] = [
  { name: "Overzicht", go: async () => undefined, h1: /Overzicht/i },
  { name: "Kalender", go: (m) => gotoTab(m, "Kalender"), h1: /Kalender/i },
  { name: "Toetsen", go: (m) => gotoTab(m, "Toetsen"), h1: /Toetsen/i },
  { name: "Taken", go: (m) => gotoTab(m, "Taken"), h1: /Taken/i },
  { name: "Meer", go: (m) => gotoTab(m, "Meer"), h1: /Meer/i },
  { name: "Meer > Controleren", go: (m) => gotoMeer(m, /^Controleren/), h1: /Controleren/i },
  { name: "Schoolnieuws (HC-35 c7: top tab, no longer in Meer)", go: (m) => gotoTab(m, "Schoolnieuws"), h1: /Schoolnieuws/i },
  { name: "Meer > Automatisering", go: (m) => gotoMeer(m, "Automatisering"), h1: /Automatisering/i },
  { name: "Meer > Week van Loui", go: (m) => gotoMeer(m, /^Week van Loui/), h1: /Week van Loui|Loui/i },
];
describe("HC-32 slice 8: navigation and structure", () => {
  it("c64: inside a Meer section, tapping the active Meer tab again shows the Meer menu", async () => {
    installEnv(P1); loadCal();
    const m = await mountApp(P1);
    await gotoMeer(m, "Automatisering");
    // HC-35 c6/c7/c14: Schoolnieuws is a top tab now; the Meer menu is recognised by "Week van Loui" instead
    expect(m.button(/^Week van Loui/), "inside a section: no menu").toBeUndefined();
    await gotoTab(m, "Meer");
    expect(m.button(/^Week van Loui/), "the Meer menu").toBeTruthy();
    expect(m.button("Automatisering"), "the Meer menu").toBeTruthy();
  });

  it("c65: every screen has exactly one h1 that names the screen", async () => {
    for (const sc of SCREENS) {
      installEnv(P1); loadCal();
      const m = await mountApp(P1);
      await sc.go(m);
      const h1s = m.all((n) => n.tag === "h1");
      expect(h1s.map(visibleName), `${sc.name}: h1 elements`).toHaveLength(1);
      expect(visibleName(h1s[0]!), `${sc.name}: the h1 describes the screen`).toMatch(sc.h1);
    }
  });

  // c66 (no empty strip above the tab bar) is already delivered by the slice 3 build: the empty .extras block no longer takes space on a
  // phone (a throwaway check was green before this slice); see the manifest note, no test here.
});

void [L, net, route, holding, win, wait];
