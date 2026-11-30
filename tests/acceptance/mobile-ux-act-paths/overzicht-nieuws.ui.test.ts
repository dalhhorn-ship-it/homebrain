// HC-32 slice 6 (PRD mobile-ux-act-paths, criteria 39-46): Overzicht on a phone, Schoolnieuws and the run report. Through the Shell.
// Approximated (no browser): c39/c40 heights and positions come from tests/acceptance/mobile-ux-act-paths/layout.ts (a rough block/flex
// layout over the shipped CSS: characters x 0.55 x font size, wrap and grow), the first viewport = viewport height minus the tab bar;
// c41 = the due-date element cannot wrap (white-space nowrap) in the resolved CSS. The PRD names no payload field for the mail subject or
// sender of a summary: the fixtures give them under several plausible keys (manifest questions). The summary text is the one triage
// stores today ("- bullet" lines, then "Wat we ermee deden: 2 Dates, 1 Card, ..."), so existing rows are handled too.
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, P2, cls, fixtures, gotoMeer, gotoTab, holding, installEnv, loadAll, mountApp, pathTo, runView, styleOf, textOf, visibleName, ownLine, px, type Mount, type N, type VP } from "./helpers";
import { layoutTree } from "./layout";
import { CARDS, TODAY, cardRow, dateRow, kids } from "../ipad-kanban-layout/data";
import { buildOverview, toCardView } from "../../../src/features/views/domain/views";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

// ---------------------------------------------------------------------------------------------------------------- fixtures
const BODY = [
  "- Studiedag op 3 december, de kinderen zijn vrij.",
  "- Neem [link verwijderd] mee naar school.",
  "- Zwemmen gaat gewoon door.",
  "Wat we ermee deden: 2 Dates, 1 Card, 0 voor controle, 3 verwijderd omdat voorbij.",
].join("\n");
const withMeta = (o: { subject?: string; sender?: string }) => ({
  subject: o.subject, mailSubject: o.subject, sourceSubject: o.subject, title: o.subject,
  sender: o.sender, from: o.sender, senderName: o.sender, fromName: o.sender, sourceSender: o.sender,
  source: { kind: "mail", label: o.subject ?? o.sender, subject: o.subject, sender: o.sender, from: o.sender },
});
const summary = (id: string, o: { subject?: string; sender?: string; text?: string; createdAt?: string }) => ({
  id, text: o.text ?? BODY, kidId: null, groupName: "Groep 6B", createdAt: o.createdAt ?? "2026-11-24T10:00:00Z", ...withMeta(o),
});
function loadNews(items: ReturnType<typeof summary>[]) {
  loadAll();
  const base = fixtures["/views/overview"] as any;
  fixtures["/views/overview"] = { ...base, news: items };
  fixtures["/views/news"] = { me: "Dan", kids, news: items };
}
type Where = "overzicht" | "meer";
async function toNews(where: Where, items: ReturnType<typeof summary>[], vp: VP = P1) {
  installEnv(vp); loadNews(items);
  const m = await mountApp(vp);
  if (where === "meer") await gotoMeer(m, "Schoolnieuws");
  return m;
}
const WHERES: Where[] = ["overzicht", "meer"];
const summaryBlock = (m: Mount, needle: string): N => {
  // the summary's outer block: the outermost li holding the needle (with one li per bullet, the last match is only a bullet)
  const hits = m.all((n) => n.tag === "li" && textOf(n).includes(needle));
  return hits.find((n) => !hits.some((o) => o !== n && m.all((k) => k === n, o.kids).length > 0)) ?? hits[0]!;
};

// ---------------------------------------------------------------------------------------------------------------- c39-c41 density
const AGENDA = ["26", "27", "28", "29", "30", "01"].map((d, i) => dateRow({ id: `a${i}`, title: `Afspraak ${i + 1}`, start: i < 5 ? `2026-11-${d}` : "2026-12-01", kind: "event", kid_id: i % 2 ? "edial" : "loui", status: "confirmed" }));
const MINE = [
  cardRow({ id: "m1", title: "Pasfoto's laten maken", owner: "Dan", due: "2026-11-27" }),
  cardRow({ id: "m2", title: "Lunchgeld overmaken", owner: "Dan", due: "2026-12-01" }),
  cardRow({ id: "m3", title: "Zwemspullen controleren", owner: "Dan" }),
];
function loadDense() {
  loadAll({ cards: MINE });
  fixtures["/views/overview"] = { ...buildOverview({ me: "Dan", today: TODAY, dates: AGENDA, cards: MINE, summaries: [], reviewOpen: 0 }), kids };
}
const agendaRows = (m: Mount) => m.all((n) => n.tag === "li" && cls(n).includes("agenda-card"));
const taskRows = (m: Mount) => m.all((n) => n.tag === "li" && textOf(n).includes("Klaar: ") === false && /Pasfoto|Lunchgeld|Zwemspullen/.test(textOf(n)) && m.all((k) => k.tag === "li", n.kids).length === 0);
const px0 = (v: string | undefined, fb: number) => px(v, { w: 360, fs: 16 }) ?? fb;

describe("HC-32 slice 6: Overzicht density on a phone", () => {
  for (const vp of [P1, P2]) {
    if (vp.w === P1.w) it(`c39: the first viewport of Overzicht shows the next three dates and the count or first row of my open tasks (${vp.w}px)`, async () => {
      installEnv(vp); loadDense();
      const m = await mountApp(vp);
      const main = m.all((n) => n.tag === "main")[0]!;
      const header = m.all((n) => n.tag === "header")[0]!;
      const nav = m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu").pop()!;
      const top = layoutTree(m, header, vp.w, vp.w).get(header)?.h ?? 48;
      const bar = px0(styleOf(m, nav, vp.w)["--tabbar-height"], 56);
      const rec = layoutTree(m, main, vp.w, vp.w, top);
      const bottom = vp.h - bar;
      const rows = agendaRows(m);
      expect(rows.length, "agenda rows").toBeGreaterThanOrEqual(5);
      const third = rec.get(rows[2]!)!;
      expect(third.top + third.h, `third date ends at ${Math.round(third.top + third.h)} px, the first viewport ends at ${bottom} px`).toBeLessThanOrEqual(bottom);
      const count = m.button(/^Mijn taken \(\d+\)/);
      expect(count, "the 'Mijn taken (n)' count").toBeTruthy();
      const first = taskRows(m)[0];
      const seen = [count, first].filter(Boolean).map((n) => rec.get(n!)).filter(Boolean).some((b) => b!.top + b!.h <= bottom);
      expect(seen, "the task count or the first task row ends inside the first viewport").toBe(true);
    });

    it(`c40: an agenda row with a one-line title is at most 72 px high (${vp.w}px)`, async () => {
      installEnv(vp); loadDense();
      const m = await mountApp(vp);
      const main = m.all((n) => n.tag === "main")[0]!;
      const rec = layoutTree(m, main, vp.w, vp.w, 48);
      const rows = agendaRows(m);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) expect(rec.get(r)!.h, `row "${visibleName(r).slice(0, 30)}" is ${Math.round(rec.get(r)!.h)} px`).toBeLessThanOrEqual(72);
    });
  }
  // c41 (due date never wraps in a task row) was already delivered by the slice 3 build (.task-row .due { white-space: nowrap }): see the manifest note.
});

// ---------------------------------------------------------------------------------------------------------------- c42-c45 Schoolnieuws
describe("HC-32 slice 6: Schoolnieuws summaries", () => {
  for (const where of WHERES) {
    it(`c42: ${where}: a summary has a heading with the mail subject and the date; without a subject the sender and the date`, async () => {
      const m = await toNews(where, [
        summary("s1", { subject: "Klassenbrief 4 december", createdAt: "2026-11-24T10:00:00Z" }),
        summary("s2", { sender: "Juf Anna", createdAt: "2026-11-21T09:00:00Z" }),
      ]);
      for (const [needle, date] of [["Klassenbrief 4 december", /24 nov/i], ["Juf Anna", /21 nov/i]] as const) {
        const node = holding(m, [needle]);
        expect(node, `"${needle}" is shown`).toBeTruthy();
        // the heading block = the widest ancestor of the subject/sender that does not yet contain the summary body
        const path = pathTo(m, node!);
        let head = node!;
        for (const a of [...path].reverse()) { if (textOf(a).includes("Studiedag op 3 december")) break; head = a; }
        expect(textOf(head), `heading of "${needle}" has the date`).toMatch(date);
        expect(textOf(head), "heading is separate from the body").not.toContain("Zwemmen gaat gewoon door");
      }
    });

    it(`c43: ${where}: the bullets render as a list with one item per bullet and no literal '- ' dashes`, async () => {
      const m = await toNews(where, [summary("s1", { subject: "Klassenbrief 4 december" })]);
      const li = summaryBlock(m, "Studiedag op 3 december");
      expect(li, "summary shown").toBeTruthy();
      const lists = m.all((n) => (n.tag === "ul" || n.tag === "ol"), li.kids);
      expect(lists.length, "a list inside the summary").toBeGreaterThan(0);
      const items = m.all((n) => n.tag === "li", lists[0]!.kids).map((n) => visibleName(n));
      expect(items.some((t) => t.includes("Studiedag op 3 december"))).toBe(true);
      expect(items.some((t) => t.includes("Zwemmen gaat gewoon door"))).toBe(true);
      expect(items.filter((t) => /Studiedag op 3|Neem|Zwemmen gaat/.test(t)), "one list item per bullet").toHaveLength(3);
      expect(textOf(li)).not.toMatch(/(^|\s)-\s+(Studiedag|Neem|Zwemmen)/);
    });

    it(`c44: ${where}: 'Wat we ermee deden' is separate from the bullets and says '2 data, 1 taak', never 'Dates' or 'Cards'`, async () => {
      const m = await toNews(where, [summary("s1", { subject: "Klassenbrief 4 december" })]);
      const line = holding(m, ["Wat we ermee deden"]);
      expect(line, "the line").toBeTruthy();
      const t = visibleName(line!);
      expect(t).toMatch(/2 data\b/); expect(t).toMatch(/1 taak\b/);
      expect(textOf(summaryBlock(m, "Studiedag op 3 december")), "no English words").not.toMatch(/\b(Dates?|Cards?)\b/);
      const inBullet = pathTo(m, line!).some((a) => a.tag === "li" && /Studiedag op 3 december/.test(textOf(a)) && m.all((k) => k.tag === "li" && textOf(k).includes("Studiedag op 3"), a.kids).length === 0);
      expect(inBullet, "not one of the bullets").toBe(false);
      expect(ownLine(m, line!, P1.w), "on a line of its own").toBe(true);
    });

    it(`c45: ${where}: a stripped link does not show as the placeholder '[link verwijderd]' in the sentence`, async () => {
      const m = await toNews(where, [summary("s1", { subject: "Klassenbrief 4 december" })]);
      const t = textOf(summaryBlock(m, "Studiedag op 3 december"));
      expect(t).not.toContain("[link verwijderd]");
      expect(t).not.toMatch(/\[[^\]]*verwijderd[^\]]*\]/);
      expect(t, "the rest of the sentence is still there").toMatch(/Neem\s.*mee naar school/);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------- c46 run report
const shown = (m: Mount, from?: (N | string)[]): string => {
  const walk = (xs: (N | string)[]): string => xs.map((x) => (typeof x === "string" ? x : x.props.hidden === true ? "" : walk(x.kids))).join(" ");
  return walk(from ?? m.tree).replace(/\s+/g, " ");
};
describe("HC-32 slice 6: run report in plain words", () => {
  it("c46: Automatisering shows no internal identifiers by default, closed or opened (details may sit behind an explicit action)", async () => {
    installEnv(P1); loadAll();
    fixtures["/runs"] = { runs: [{ ...runView(), status: "partial", statusLabel: "Deels gelukt", errorReasons: ["fx-import-001:low_confidence"], items: [{ title: "Studiedag", source: "fx-import-001" }] }] };
    const m = await mountApp(P1);
    await gotoMeer(m, "Automatisering");
    const check = (when: string) => {
      const t = shown(m);
      expect(t, `${when}: no mail id`).not.toMatch(/fx-import-\d+/);
      expect(t, `${when}: no reason code`).not.toMatch(/low_confidence|ambiguous_date|unknown_group|drive_source/);
    };
    check("closed");
    const row = m.button(/Schoolmail/)!;
    expect(row, "run row").toBeTruthy();
    await m.click(row);
    check("opened");
    const t = shown(m);
    for (const k of ["Gelezen", "Gemaakt", "Weggelaten", "Doorgestuurd", "Kosten", "Fouten"]) expect(t, `report keeps ${k}`).toContain(k);
    expect(t, "the errors are still said in words").toMatch(/Fouten\s+\S/);
  });
});

void [CARDS, toCardView];
