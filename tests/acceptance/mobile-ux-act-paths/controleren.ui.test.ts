// HC-32 slice 4 (PRD mobile-ux-act-paths, criteria 25-30): Controleren, decide with context. Through the Shell with fixtures.
// The PRD does not name the review payload fields that carry the source mail subject, so the fixtures offer the subject under every
// plausible key at once (see manifest questions). Approximated (no browser): c28 "primary style" = the cascade gives Accepteren its own
// fill that Weggooien does not have; c29 "at once" = the next render without a server round trip (the poll fixture never reloads).
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, P2, T, aliveCards, cls, fixtures, gotoMeer, gotoTab, installEnv, loadAll, mountApp, net, styleOf, textOf, typeInto, visibleName, wait, writes, route, type Mount, type N, type VP } from "./helpers";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

interface Prop { id: string; title: string; start?: string; kind?: string; kidId?: string | null; subject?: string; reasonLabel?: string; needs?: string | null; targetId?: string; mail?: boolean }
function proposal(o: Prop) {
  const subject = o.subject;
  return {
    id: o.id, reason: "low_confidence", reasonLabel: o.reasonLabel ?? "Onzeker, graag controleren", confidence: 0.5, createdAt: "2026-11-24T10:00:00Z",
    targetType: "date", targetId: o.targetId ?? `t-${o.id}`, title: o.title, targetMissing: false, needs: o.needs ?? null,
    proposed: { start: o.start ?? "2026-12-03", end: null, allDay: true, kind: o.kind ?? "test", kidId: o.kidId === undefined ? "loui" : o.kidId, visibility: "family", due: null },
    // the subject under every plausible key (the PRD names none)
    subject, sourceSubject: subject, mailSubject: subject, summary: subject, sourceSummary: subject,
    source: subject ? { kind: "mail", label: subject, subject, summary: subject } : null,
    sources: subject ? [{ kind: "mail", ref: `m-${o.id}`, label: subject, subject, summary: subject }] : [],
    mail: o.mail === false ? null : { href: `https://mail.google.com/mail/u/0/#search/rfc822msgid%3A${o.id}`, label: "Open mail", rfcId: `${o.id}@school.test`, subject, summary: subject },
  };
}
async function toControleren(vp: VP, items: ReturnType<typeof proposal>[], via: "meer" | "banner" = "meer") {
  installEnv(vp); loadAll({ review: items.length });
  fixtures["/review"] = { items };
  const m = await mountApp(vp);
  if (via === "meer") await gotoMeer(m, /^Controleren/);
  return m;
}
const rowOf = (m: Mount, needle: string) => { const hits = m.all((n) => n.tag === "li" && textOf(n).includes(needle)); return hits[hits.length - 1]; };
/** Rows (innermost li) holding the needle, in document order. */
const rowsOf = (m: Mount, needle: string) => m.all((n) => n.tag === "li" && textOf(n).includes(needle) && !m.all((k) => k.tag === "li", n.kids).length);
const dialog = (m: Mount) => m.all((n) => n.props.role === "dialog")[0];
const btnIn = (m: Mount, root: N | undefined, name: RegExp) => (root ? m.buttons(root.kids).find((b) => name.test(visibleName(b))) : undefined);

const TWO = [
  proposal({ id: "r1", title: "Ouderavond", start: "2026-12-03", kind: "event", kidId: "loui", subject: "Uitnodiging ouderavond groep 6B" }),
  proposal({ id: "r2", title: "Ouderavond", start: "2026-12-10", kind: "test", kidId: "edial", subject: "Klassenbrief 5 december" }),
];
// distinct titles: the rows are found by title, so the tests below do not depend on the new context lines
const DIST = [
  proposal({ id: "r1", title: "Ouderavond groep 6B", start: "2026-12-03", kind: "event", kidId: "loui", subject: "Uitnodiging ouderavond groep 6B" }),
  proposal({ id: "r2", title: "Rapportgesprek Edial", start: "2026-12-10", kind: "test", kidId: "edial", subject: "Klassenbrief 5 december" }),
];

describe("HC-32 slice 4: a proposal shows its context", () => {
  for (const vp of [P1, P2]) {
    it(`c25: a proposal shows title, date as 'do 3 dec', kind in words, child, source mail subject, reason in Dutch and the Open mail link; two with the same title can be told apart (${vp.w}px)`, async () => {
      const m = await toControleren(vp, TWO);
      const [a, b] = rowsOf(m, "Ouderavond");
      expect(a && b, "two proposal rows").toBeTruthy();
      const ta = visibleName(a!), tb = visibleName(b!);
      expect(ta, "source mail subject (or summary line)").toContain("Uitnodiging ouderavond groep 6B");
      expect(tb).toContain("Klassenbrief 5 december");
      expect(ta, "date as weekday day month").toMatch(/\bdo 3 dec\b/i);
      expect(tb).toMatch(/\bdo 10 dec\b/i);
      expect(ta, "kind in words (afspraak)").toMatch(/afspraak|evenement|gebeurtenis/i);
      expect(tb, "kind in words (toets)").toMatch(/toets/i);
      expect(ta).toContain("Loui"); expect(tb).toContain("Edial");
      expect(ta, "reason in plain Dutch").toContain("Onzeker, graag controleren");
      expect(ta).not.toContain("low_confidence");
      const link = m.all((n) => n.tag === "a" && /Open mail/.test(visibleName(n)), a!.kids)[0];
      expect(link, "HC-28 Open mail link").toBeTruthy();
      expect(String(link!.props.href)).toContain("rfc822msgid");
      expect(ta, "the two same-titled proposals differ visibly").not.toBe(tb);
    });
  }

  it("c25: a proposal without a known child or source subject still shows title, date, kind and reason (falls back to what exists)", async () => {
    const m = await toControleren(P1, [proposal({ id: "r1", title: "Studiemiddag", start: "2026-12-03", kind: "study_day", kidId: null, mail: false })]);
    const t = visibleName(rowOf(m, "Studiemiddag")!);
    expect(t).toMatch(/\bdo 3 dec\b/i);
    expect(t).toMatch(/studiedag|studiemiddag/i);
    expect(t).toContain("Onzeker, graag controleren");
    expect(m.all((n) => n.tag === "a" && /Open mail/.test(visibleName(n)), rowOf(m, "Studiemiddag")!.kids), "no Open mail without a mail source").toHaveLength(0);
  });

  it("c26: Aanpassen chooses the date with a date picker; no typed format is asked for, and the picked date is saved", async () => {
    const m = await toControleren(P1, DIST);
    await m.click(btnIn(m, rowOf(m, "Ouderavond groep 6B"), /^Aanpassen/)!);
    const dlg = dialog(m);
    expect(dlg, "Aanpassen opens a dialog").toBeTruthy();
    const picker = m.all((n) => n.tag === "input" && n.props.type === "date", dlg!.kids)[0];
    expect(picker, "an <input type=date>").toBeTruthy();
    const typed = m.all((n) => n.tag === "input" && /JJJJ|YYYY|dd-mm/i.test(String(n.props.placeholder ?? "")), dlg!.kids);
    expect(typed, "no input that asks for a typed JJJJ-MM-DD format").toHaveLength(0);
    await typeInto(m, picker!, "2026-12-05");
    const form = m.all((n) => n.tag === "form", dlg!.kids)[0]!;
    await m.fire(form, "onSubmit");
    const post = writes().find((c) => /\/review\/r1\/accept/.test(c.url));
    expect(post, "accept request for r1").toBeTruthy();
    expect(JSON.stringify(post!.body)).toContain("2026-12-05");
  });

  it("c27: a save that fails validation names the field that is wrong (empty title, empty date)", async () => {
    for (const [field, re] of [["title", /titel/i], ["date", /datum/i]] as const) {
      const item = field === "title" ? DIST[0]! : proposal({ id: "r3", title: "Verplaatst afspraak", needs: "newStart", start: "", subject: "Wijziging" });
      const m = await toControleren(P1, [item]);
      await m.click(btnIn(m, rowOf(m, item.title), /^Aanpassen/)!);
      const dlg = dialog(m)!;
      const inputs = m.all((n) => n.tag === "input" && n.props.type !== "checkbox", dlg.kids);
      const target = field === "title" ? inputs.find((i) => i.props.type !== "date")! : inputs.find((i) => i.props.type === "date" || /datum/i.test(String(i.props["aria-label"] ?? "")))!;
      expect(target, `${field} input`).toBeTruthy();
      await typeInto(m, target, "");
      await m.fire(m.all((n) => n.tag === "form", dlg.kids)[0]!, "onSubmit");
      // the message is text that is not just the field label: it says something is wrong and names the field
      const msgs = m.all((n) => n.tag !== "label" && n.tag !== "option" && n.tag !== "h2" && n.kids.every((k) => typeof k === "string") && re.test(textOf(n)) && /(verplicht|ongeldig|invullen|mist|leeg|niet|fout|kies|vul)/i.test(textOf(n)));
      expect(msgs.length, `a message naming the ${field}`).toBeGreaterThan(0);
    }
  });

  it("c28: Accepteren is the primary style, Weggooien is secondary", async () => {
    const m = await toControleren(P1, DIST);
    const row = rowOf(m, "Ouderavond groep 6B")!;
    const acc = btnIn(m, row, /^Accepteren$/)!, weg = btnIn(m, row, /^Weggooien$/)!;
    expect(acc && weg, "both buttons exist").toBeTruthy();
    const fill = (n: N) => { const s = styleOf(m, n, P1.w); return s["background-color"] ?? s.background ?? ""; };
    expect(fill(acc), "Accepteren has its own fill").toBeTruthy();
    expect(fill(acc), "Weggooien does not share Accepteren's fill").not.toBe(fill(weg));
    expect(cls(weg)).not.toContain("primary");
  });
});

describe("HC-32 slice 4: Weggooien with undo", () => {
  it("c29: Weggooien removes the item at once and offers Ongedaan maken for at least 5 seconds; tapping it restores the item unchanged", async () => {
    const m = await toControleren(P1, DIST);
    const before = visibleName(rowOf(m, "Ouderavond groep 6B")!);
    await m.click(btnIn(m, rowOf(m, "Ouderavond groep 6B"), /^Weggooien$/)!);
    expect(m.text(), "gone from the list at once").not.toContain("Ouderavond groep 6B");
    expect(m.text(), "the other proposal stays").toContain("Rapportgesprek Edial");
    expect(m.button(/^Ongedaan maken$/), "undo offered").toBeTruthy();
    await wait(m, 4900);
    const undo = m.button(/^Ongedaan maken$/);
    expect(undo, "still offered after 4.9 s").toBeTruthy();
    await m.click(undo!);
    const back = rowOf(m, "Ouderavond groep 6B");
    expect(back, "restored").toBeTruthy();
    expect(visibleName(back!), "restored unchanged").toBe(before);
    await wait(m, 15000);
    // Either the discard was never sent (deferred) or something was sent after it to reopen the item.
    const w = writes();
    const i = w.findIndex((c) => /\/review\/r1\/discard/.test(c.url));
    expect(i === -1 || w.slice(i + 1).some((c) => c !== w[i]), "a sent discard is followed by a restoring write").toBe(true);
    expect(m.text()).toContain("Ouderavond groep 6B");
  });

  it("c29: without undo the discard goes through (after the undo window the item stays gone)", async () => {
    const m = await toControleren(P1, DIST);
    await m.click(btnIn(m, rowOf(m, "Rapportgesprek Edial"), /^Weggooien$/)!);
    await wait(m, 15000);
    expect(m.text()).not.toContain("Rapportgesprek Edial");
    expect(writes().some((c) => /\/review\/r2\/discard/.test(c.url)), "the discard reached the server").toBe(true);
  });
});

describe("HC-32 slice 4: a Voorstel in the agenda leads to its proposal", () => {
  for (const vp of [P1, P2, T]) {
    it(`c30: tapping a 'Voorstel' in the Overzicht agenda opens Controleren with that proposal visible and highlighted (${vp.w}px)`, async () => {
      const items = [
        proposal({ id: "r1", title: "Schoolfotograaf", start: "2026-12-02", kind: "event", subject: "Fotograaf komt", targetId: "dX" }),
        proposal({ id: "r2", title: "Ouderavond groep 6B", start: "2026-11-30", kind: "event", subject: "Uitnodiging ouderavond", targetId: "d2" }),
      ];
      const m = await toControleren(vp, items, "banner");
      const row = m.all((n) => n.tag === "li" && textOf(n).includes("Ouderavond groep 6B") && /Voorstel/.test(textOf(n)))[0];
      expect(row, "agenda row with a Voorstel pill").toBeTruthy();
      const tap = m.all((n) => typeof n.props.onClick === "function" || n.tag === "a", [row!]).concat(typeof row!.props.onClick === "function" ? [row!] : []);
      expect(tap.length, "the agenda row (or something in it) is tappable").toBeGreaterThan(0);
      // tapping the pill / row: try the Voorstel pill's own handler first, else the outermost handler
      const pill = m.all((n) => /^Voorstel$/.test(visibleName(n)), [row!])[0];
      const handler = [pill, ...tap].find((n) => n && typeof n.props.onClick === "function")!;
      await m.click(handler);
      // HC-35 c6/c7/c14: Schoolnieuws is a top tab now (visible on tablet); the Meer menu is recognised by "Wandscherm" instead (HC-48: Mijn week is a top tab)
      expect(m.button(/^Wandscherm/), "not the Meer menu").toBeUndefined();
      const target = rowOf(m, "Uitnodiging ouderavond");
      expect(target, "the proposal is visible in Controleren").toBeTruthy();
      const mark = (n: N) => /highlight|active|selected|focus|current|target/i.test(cls(n).join(" ")) || ["aria-current", "data-highlight", "data-highlighted", "data-selected", "data-active"].some((a) => n.props[a] !== undefined && n.props[a] !== false && n.props[a] !== "false");
      expect(mark(target!), "the proposal is highlighted").toBe(true);
      const other = rowOf(m, "Fotograaf komt");
      if (other) expect(mark(other), "other proposals are not highlighted").toBe(false);
      // the marker is only meaningful if the Meer menu itself carries it (HC-40: Meer lists "Mijn week")
      await gotoTab(m, "Meer");
      expect(m.button(/^Wandscherm/), "the Meer menu lists Wandscherm").toBeTruthy();
    });
  }
});
