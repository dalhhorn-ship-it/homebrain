// HC-60 (PRD mobile-cockpit-dws, slice 4, criteria 14-19): Overzicht on a phone is a cockpit. Real Shell, real Overzicht tab, shipped CSS through the
// fake-browser renderer of tests/acceptance/mobile-ux-act-paths/helpers.ts. Data = the public Overview answer of GET /views/overview (fixture); today is
// Wednesday 2026-11-25 (the shared fixture day), so no DWS date (2027 Tuesdays) is touched. Blocks are found by their heading text (a heading element or
// role=heading; the Schoolnieuws toggle may be a button), the block of a heading = its widest ancestor holding no other block heading.
// Dan 2026-12-05: the range switcher is hidden on phone Overzicht (Kalender keeps it). Tablet/laptop 'unchanged' and 'Kalender keeps the switcher' pass
// before the build, so they are not admitted here (covered by earlier suites).
// APPROXIMATED, not a browser: the 48 px height comes from resolved CSS (tapArea), skeleton cards are recognised by a class containing "skeleton".
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, cls, fixtures, installEnv, isSel, loadAll, mountApp, pathTo, tapArea, textOf, visibleName, type Mount, type N } from "../mobile-ux-act-paths/helpers";
import { TODAY, cardRow, dateRow, kids } from "../ipad-kanban-layout/data";
import { buildOverview } from "../../../src/features/views/domain/views";

const ctl = vi.hoisted(() => ({ ov: null as null | { data: unknown; error: string | null; reload: () => Promise<void> } }));
vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => {
  const poll = (await import("../mobile-ux-act-paths/helpers")).poll;
  return { ...(await orig<any>()), usePoll: (path: string | null) => (path === "/views/overview" && ctl.ov ? ctl.ov : poll(path)) };
});
afterEach(() => { vi.unstubAllGlobals(); ctl.ov = null; });

const OFFLINE_TEXT = "Geen verbinding";
type Row = ReturnType<typeof dateRow>;
const ev = (id: string, title: string, day: string, o: Partial<Row> = {}) => dateRow({ id, title, start: day, kind: "event", kid_id: "loui", status: "confirmed", ...o });
const sched = (entry: string, title: string, day: string, kidId: string) => ({
  id: `schedule:${entry}:${day}`, title, day, endDay: null, time: null, allDay: true, kind: "event" as const, kidId, layer: "family" as const,
  status: "confirmed" as const, attend: false, approvedAt: null, mail: null,
});
interface Setup { dates?: Row[]; cards?: any[]; schedule?: ReturnType<typeof sched>[]; review?: number; news?: any[]; patch?: (o: any) => void }
function overview(s: Setup = {}) {
  const base = buildOverview({ me: "Dan", today: TODAY, dates: s.dates ?? [], cards: s.cards ?? [], summaries: s.news ?? [], reviewOpen: s.review ?? 0 }) as any;
  const o = { ...base, dates: [...base.dates, ...(s.schedule ?? [])].sort((a: any, b: any) => a.day.localeCompare(b.day)), kids };
  s.patch?.(o);
  return o;
}
async function open(s: Setup = {}) {
  installEnv(P1); loadAll({ review: s.review ?? 0 });
  fixtures["/views/overview"] = overview(s);
  const m = await mountApp(P1);
  await m.settle();
  return m;
}

const isHead = (n: N) => /^h[1-6]$/.test(n.tag) || n.props.role === "heading";
const NAMES = { vandaag: /^Vandaag\b/, morgen: /^Morgen\b/, aandacht: /^Jouw aandacht\b/, taken: /^Mijn taken\b/, nieuws: /^Schoolnieuws\b/, komende: /^Komende afspraken\b/ } as const;
type Blk = keyof typeof NAMES;
const headOf = (m: Mount, b: Blk): N | undefined =>
  m.all((n) => (isHead(n) || (b === "nieuws" && n.tag === "button")) && NAMES[b].test(visibleName(n)))[0];
function region(m: Mount, b: Blk): N | undefined {
  const h = headOf(m, b); if (!h) return undefined;
  const others = (Object.keys(NAMES) as Blk[]).filter((k) => k !== b).map((k) => headOf(m, k)).filter(Boolean) as N[];
  let best = h;
  for (const a of [...pathTo(m, h)].reverse()) {
    if (others.some((o) => m.all((k) => k === o, a.kids).length > 0)) break;
    best = a;
  }
  return best;
}
const textIn = (m: Mount, b: Blk) => { const r = region(m, b); return r ? visibleName(r) : ""; };
const leaves = (m: Mount, root: N, pred: (n: N) => boolean) => m.all((n) => pred(n) && !m.all((k) => k !== n && pred(k), n.kids).length, root.kids);
const rowsIn = (m: Mount, b: Blk) => { const r = region(m, b); return r ? m.all((n) => n.tag === "li" && !m.all((k) => k.tag === "li", n.kids).length, r.kids) : []; };
const page = (m: Mount) => visibleName(m.all((n) => n.tag === "main")[0] ?? m.all(() => true)[0]!);
const topTitle = (m: Mount) => visibleName(m.all((n) => n.props["data-menu"] === "current")[0]!);

const TOMORROW = "2026-11-26";
const FULL: Setup = {
  dates: [
    ev("t1", "Tandarts Loui", TODAY),
    ...[1, 2, 3, 4, 5, 6].map((i) => ev(`m${i}`, `Morgenafspraak ${i}`, TOMORROW, { kid_id: i % 2 ? "loui" : "edial" })),
    ev("a1", "Ouderavond groep 6B", "2026-11-30"),
    ev("a2", "Schoolreisje", "2026-12-03", { kid_id: "edial" }),
  ],
  cards: ["A", "B", "C", "D", "E", "F"].map((x, i) => cardRow({ id: `k${x}`, title: `Taak ${x}`, owner: "Dan", due: `2026-12-0${i + 1}`, column: "todo" })),
  review: 1,
  news: [{ id: "s1", text: "- Studiedag volgende week.", group_name: "Groep 6B", kid_id: null, created_at: "2026-11-24T10:00:00Z" }],
};

describe("HC-60 c14: block order on a phone", () => {
  it("c14: Vandaag, Morgen, Jouw aandacht, Mijn taken, Schoolnieuws, Komende afspraken appear in that order", async () => {
    const m = await open(FULL);
    const flat = m.flat();
    const at = (Object.keys(NAMES) as Blk[]).map((b) => { const h = headOf(m, b); expect(h, `block ${b}`).toBeTruthy(); return flat.indexOf(h!); });
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(new Set(at).size).toBe(6);
  });

  it("c14: Vandaag shows today's items; with nothing planned it still shows, with 'Niets gepland vandaag.', and an empty Morgen is hidden", async () => {
    const m = await open({ ...FULL, dates: [ev("a1", "Ouderavond groep 6B", "2026-11-30")] });
    expect(headOf(m, "vandaag"), "Vandaag heading").toBeTruthy();
    expect(textIn(m, "vandaag")).toContain("Niets gepland vandaag.");
    expect(headOf(m, "morgen"), "Morgen is hidden when empty").toBeUndefined();
    const m2 = await open(FULL);
    expect(textIn(m2, "vandaag")).toContain("Tandarts Loui");
    expect(textIn(m2, "vandaag")).not.toContain("Niets gepland vandaag.");
  });

  it("c14: Morgen shows at most 5 rows, then a link to Kalender", async () => {
    const m = await open(FULL);
    const t = textIn(m, "morgen");
    const shown = [1, 2, 3, 4, 5, 6].filter((i) => t.includes(`Morgenafspraak ${i}`));
    expect(shown).toHaveLength(5);
    const link = m.all((n) => (n.tag === "button" || n.tag === "a") && /Kalender/.test(visibleName(n)), region(m, "morgen")!.kids)[0];
    expect(link, "a link or button to Kalender inside Morgen").toBeTruthy();
  });

  it("c14: Mijn taken shows the first 4 tasks and an 'Alle taken (n)' button with the total", async () => {
    const m = await open(FULL);
    const t = textIn(m, "taken");
    expect(["A", "B", "C", "D", "E", "F"].filter((x) => t.includes(`Taak ${x}`))).toHaveLength(4);
    expect(m.button(/^Alle taken \(6\)/), "'Alle taken (6)'").toBeTruthy();
  });

  it("c14: Schoolnieuws is collapsed even with news, and opens on tap", async () => {
    const m = await open(FULL);
    expect(textIn(m, "nieuws")).toMatch(/Schoolnieuws/);
    expect(page(m)).not.toContain("Studiedag volgende week");
    await m.click(headOf(m, "nieuws")!.tag === "button" ? headOf(m, "nieuws")! : m.all((n) => n.tag === "button", region(m, "nieuws")!.kids)[0]!);
    expect(page(m)).toContain("Studiedag volgende week");
  });

  it("c14: Komende afspraken lists the dates from the day after tomorrow on, not today's or tomorrow's", async () => {
    const m = await open(FULL);
    const t = textIn(m, "komende");
    expect(t).toContain("Ouderavond groep 6B");
    expect(t).toContain("Schoolreisje");
    expect(t).not.toContain("Tandarts Loui");
    expect(t).not.toContain("Morgenafspraak");
  });
});

describe("HC-60 c15: recurring Schema rows", () => {
  const S: Setup = {
    ...FULL,
    schedule: [
      sched("s1", "BSO Loui middag", TODAY, "loui"), sched("s2", "Zwemmen Edial", TODAY, "edial"),
      sched("s1", "BSO Loui middag", TOMORROW, "loui"), sched("s1", "BSO Loui middag", "2026-12-01", "loui"), sched("s2", "Zwemmen Edial", "2026-12-02", "edial"),
    ],
  };
  it("c15: today's recurring rows show in Vandaag, one line per kid (each in its own element), and in no other block", async () => {
    const m = await open(S);
    const v = region(m, "vandaag")!;
    expect(textIn(m, "vandaag")).toContain("BSO Loui middag");
    expect(textIn(m, "vandaag")).toContain("Zwemmen Edial");
    const a = leaves(m, v, (n) => textOf(n).includes("BSO Loui middag"))[0]!, b = leaves(m, v, (n) => textOf(n).includes("Zwemmen Edial"))[0]!;
    expect(a).not.toBe(b);
    for (const blk of ["morgen", "aandacht", "taken", "komende"] as Blk[]) {
      const t = textIn(m, blk);
      expect(t, blk).not.toContain("BSO Loui middag");
      expect(t, blk).not.toContain("Zwemmen Edial");
    }
  });
  it("c15: the page shows each of today's recurring rows exactly once, and the later occurrences nowhere", async () => {
    const m = await open(S);
    const text = page(m);
    expect(text.split("BSO Loui middag").length - 1).toBe(1);
    expect(text.split("Zwemmen Edial").length - 1).toBe(1);
  });
});

describe("HC-60 c16: Jouw aandacht", () => {
  const ATT: Setup = {
    dates: [],
    cards: [
      cardRow({ id: "o1", title: "Pasfoto laten maken", owner: "Dan", due: "2026-11-20" }),
      cardRow({ id: "o2", title: "Briefje tekenen", owner: "Dan", due: "2026-11-22" }),
      cardRow({ id: "u1", title: "Ballen halen", owner: "Unassigned" }), cardRow({ id: "u2", title: "Boeken terugbrengen", owner: "Unassigned" }), cardRow({ id: "u3", title: "Lunchgeld overmaken", owner: "Unassigned" }),
    ],
    review: 1,
  };
  const rows = (m: Mount) => m.all((n) => n.tag === "button", region(m, "aandacht")!.kids).filter((b) => visibleName(b));
  const find = (m: Mount, re: RegExp) => rows(m).find((b) => re.test(visibleName(b)))!;

  it("c16: with 2 overdue tasks, 1 proposal and 3 unassigned cards there are exactly three rows, each a button of at least 48 px", async () => {
    const m = await open(ATT);
    const r = rows(m);
    expect(r, r.map(visibleName).join(" | ")).toHaveLength(3);
    expect(find(m, /2.*(laat|achter)/i), "overdue row").toBeTruthy();
    expect(find(m, /1.*voorstel/i), "proposal row").toBeTruthy();
    expect(find(m, /3.*niet toegewezen/i), "unassigned row").toBeTruthy();
    for (const b of r) expect(tapArea(m, b, P1.w).height, visibleName(b)).toBeGreaterThanOrEqual(48);
    expect(textIn(m, "aandacht")).not.toContain("Alles onder controle.");
  });
  it("c16: the proposal row opens Controleren", async () => {
    const m = await open(ATT);
    await m.click(find(m, /1.*voorstel/i));
    expect(page(m)).toContain("Voorstel 1");
    expect(headOf(m, "aandacht")).toBeUndefined();
  });
  it("c16: the overdue row opens Taken", async () => {
    const m = await open(ATT);
    await m.click(find(m, /2.*(laat|achter)/i));
    expect(topTitle(m)).toBe("Taken");
  });
  it("c16: the unassigned row opens Taken on the tab 'Niet toegewezen'", async () => {
    const m = await open(ATT);
    await m.click(find(m, /3.*niet toegewezen/i));
    expect(topTitle(m)).toBe("Taken");
    const tab = m.all((n) => /^Niet toegewezen\b/.test(visibleName(n)) && typeof pathTo(m, n).find((a) => a.props["aria-pressed"] !== undefined || a.props["aria-selected"] !== undefined || a.props["aria-current"] !== undefined) !== "undefined")[0];
    expect(tab, "the tab 'Niet toegewezen'").toBeTruthy();
    expect(pathTo(m, tab!).some(isSel), "it is the selected tab").toBe(true);
  });
  it("c16: with nothing to do it shows 'Alles onder controle.' and no rows", async () => {
    const m = await open({ dates: [], cards: [], review: 0 });
    expect(textIn(m, "aandacht")).toContain("Alles onder controle.");
    expect(rows(m)).toHaveLength(0);
  });
});

describe("HC-60 c17: tests in the next 7 days", () => {
  const tst = (id: string, title: string, day: string, kid: string) => ev(id, title, day, { kind: "test", kid_id: kid });
  const T: Setup = {
    dates: [
      tst("x1", "Rekentoets A", "2026-11-28", "loui"),
      tst("x2", "Taaltoets B", "2026-11-26", "edial"), tst("x3", "Topotoets C", "2026-11-29", "edial"), tst("x4", "Leestoets D", "2026-12-01", "edial"),
      tst("x5", "Verre toets E", "2026-12-04", "loui"),
    ],
    cards: [],
  };
  const toets = (m: Mount) => leaves(m, region(m, "aandacht")!, (n) => /^Toets over/.test(visibleName(n)));
  it("c17: a test in 3 days reads 'Toets over 3 dagen: title'; one tomorrow reads 'Toets over 1 dag: title'", async () => {
    const m = await open(T);
    const t = textIn(m, "aandacht");
    expect(t).toContain("Toets over 3 dagen: Rekentoets A");
    expect(t).toContain("Toets over 1 dag: Taaltoets B");
  });
  it("c17: at most 2 per kid (the nearest two), and none beyond 7 days", async () => {
    const m = await open(T);
    const t = textIn(m, "aandacht");
    expect(t).toContain("Topotoets C");
    expect(t).not.toContain("Leestoets D");
    expect(t).not.toContain("Verre toets E");
    expect(toets(m)).toHaveLength(3);
  });
  it("c17: a card with testDay within 7 days shows the same kind of row", async () => {
    const m = await open({ dates: [], cards: [cardRow({ id: "q1", title: "Leren voor topotoets", owner: "Dan", kid_id: "edial", type: "oefenen" })], patch: (o) => { o.myCards[0].testDay = "2026-11-27"; } });
    expect(textIn(m, "aandacht")).toMatch(/Toets over 2 dagen: /);
  });
});

describe("HC-60 c18: controls that leave Overzicht on a phone", () => {
  it("c18: no range switcher, no sub-bar review button and no 'Mijn taken' jump button", async () => {
    const m = await open(FULL);
    const btn = (re: RegExp) => m.all((n) => n.tag === "button" && re.test(`${visibleName(n)} ${String(n.props["aria-label"] ?? "")}`));
    expect(btn(/Vorige|Volgende/), "range switcher").toHaveLength(0);
    expect(btn(/ga naar de lijst|↓/), "'Mijn taken' jump button").toHaveLength(0);
    const review = btn(/voorstel.*wacht/i);
    expect(review, "the review button exists only as the Jouw aandacht row").toHaveLength(1);
    expect(m.all((n) => n === review[0], region(m, "aandacht")!.kids)).toHaveLength(1);
  });
});

describe("HC-60 c19: loading, error, offline", () => {
  const set = (o: { data?: unknown; error?: string | null; reload?: () => Promise<void> }) => { ctl.ov = { data: o.data ?? null, error: o.error ?? null, reload: o.reload ?? (async () => undefined) }; };
  const mountWith = async () => { installEnv(P1); loadAll(); const m = await mountApp(P1); await m.settle(); return m; };
  const skeletons = (m: Mount) => { const all = m.all((n) => cls(n).some((c) => /skeleton/i.test(c))); return all.filter((n) => !pathTo(m, n).slice(0, -1).some((a) => all.includes(a))); };
  it("c19: while loading, 3 skeleton cards show and no block text", async () => {
    set({});
    const m = await mountWith();
    expect(skeletons(m)).toHaveLength(3);
    expect(page(m)).not.toContain("Niets gepland vandaag.");
    expect(page(m)).not.toContain("Laden...");
  });
  it("c19: on error without data, 'Kon het overzicht niet laden.' shows with 'Opnieuw proberen', which reloads", async () => {
    const reload = vi.fn(async () => undefined);
    set({ error: "De server antwoordt niet goed. Ik probeer het opnieuw.", reload });
    const m = await mountWith();
    expect(page(m)).toContain("Kon het overzicht niet laden.");
    const retry = m.button(/^Opnieuw proberen$/);
    expect(retry, "retry button").toBeTruthy();
    await m.click(retry!);
    expect(reload).toHaveBeenCalled();
  });
  it("c19: offline with earlier data keeps the blocks and shows the existing notice", async () => {
    set({ data: overview(FULL), error: `Geen verbinding. Ik probeer het opnieuw.` });
    const m = await mountWith();
    expect(page(m)).toContain(OFFLINE_TEXT);
    expect(textIn(m, "vandaag")).toContain("Tandarts Loui");
    expect(page(m)).not.toContain("Kon het overzicht niet laden.");
  });
});
