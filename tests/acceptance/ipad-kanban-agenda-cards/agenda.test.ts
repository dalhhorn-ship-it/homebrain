// HC-26 acceptance (PRD ipad-kanban-agenda-cards). Rendered through the Shell (Overzicht and Kalender) with fixtures; today = 2026-11-25.
// Not tested (manual / Playwright): c12 pixel heights, 2-line clamp rendering, colour tokens. Left to questions: c2 distinctness of
// icon+colour pairs (no markup hook named), c9 avatars (which agenda lists cards is not stated).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Mount, nameOf, stubFetch, textOf, type N } from "../ipad-kanban-layout/harness";
import { cardRow, dateRow, load } from "../ipad-kanban-layout/data";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { DATE_KINDS } from "../../../src/core/model";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

const NL: Record<string, string> = { study_day: "Studiedag", holiday: "Vakantie", birthday: "Verjaardag", event: "Activiteit", deadline: "Deadline", test: "Toets", other: "Overig" };
const cards = (m: Mount) => m.byAttr("data-kind");
const cardOf = (m: Mount, title: string): N => {
  const c = cards(m).find((n) => textOf(n).includes(title));
  if (!c) throw new Error(`no element with data-kind holding "${title}"`);
  return c;
};
const isIcon = (n: N) => n.tag === "svg" || n.tag === "img" || n.props["data-icon"] !== undefined || /icon/i.test(String(n.props.class ?? n.props.className ?? ""));
const day = (d: string, o: Parameters<typeof dateRow>[0] = {}) => dateRow({ start: d, ...o });

describe("HC-26 agenda cards", () => {
  it("c1: the date block of 2026-12-03 reads do, 3 and dec", async () => {
    load({ dates: [day("2026-12-03", { id: "a", title: "Rapportgesprek" })] });
    const m = await mountShell();
    const t = m.text([cardOf(m, "Rapportgesprek")]);
    for (const re of [/\bdo\b/, /\b3\b/, /\bdec\b/]) expect(t).toMatch(re);
  });

  it("c2: each of the seven kinds has data-kind, an icon element and its Dutch accessible label", async () => {
    const dates = DATE_KINDS.map((k, i) => day(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"][i], { id: `k${i}`, title: `Item ${k}`, kind: k }));
    load({ dates });
    const m = await mountShell();
    for (const k of DATE_KINDS) {
      const c = cardOf(m, `Item ${k}`);
      expect(c.props["data-kind"]).toBe(k);
      expect(m.all(isIcon, c.kids).length, `${k} icon`).toBeGreaterThan(0);
      const label = [nameOf(c), m.text([c]), ...m.flat(c.kids).map((n) => String(n.props["aria-label"] ?? n.props.title ?? ""))].join(" ");
      expect(label, k).toContain(NL[k]!);
    }
  });

  it("c3: the kid name shows for a kid item and not for a family item", async () => {
    load({ dates: [day("2026-12-03", { id: "a", title: "Met kind", kid_id: "loui" }), day("2026-12-04", { id: "b", title: "Zonder kind" })] });
    const m = await mountShell();
    expect(m.text([cardOf(m, "Met kind")])).toContain("Loui");
    expect(m.text([cardOf(m, "Zonder kind")])).not.toMatch(/Loui|Edial/);
  });

  it("c4: a timed date shows 14:30 (Amsterdam), an all-day date shows no time", async () => {
    load({ dates: [day("2026-12-03T13:30:00Z", { id: "a", title: "Met tijd", all_day: false, kind: "event" }), day("2026-12-04", { id: "b", title: "Hele dag" })] });
    const m = await mountShell();
    expect(m.text([cardOf(m, "Met tijd")])).toContain("14:30");
    expect(m.text([cardOf(m, "Hele dag")])).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it("c5: status chip Voorstel for proposed, Bevestigd for confirmed; rejected is not rendered", async () => {
    load({ dates: [day("2026-12-03", { id: "a", title: "Voorgesteld", status: "proposed" }), day("2026-12-04", { id: "b", title: "Vastgelegd", status: "confirmed" }), day("2026-12-05", { id: "c", title: "Afgewezen", status: "rejected" })] });
    const m = await mountShell();
    expect(m.text([cardOf(m, "Voorgesteld")])).toContain("Voorstel");
    expect(m.text([cardOf(m, "Vastgelegd")])).toContain("Bevestigd");
    expect(m.text([cardOf(m, "Vastgelegd")])).not.toContain("Voorstel");
    expect(m.text()).not.toContain("Afgewezen");
  });

  it("c6: the title element carries the full text in its title attribute and a 2-line clamp", async () => {
    const long = "Ouderavond over de overgang naar groep 7 met uitleg over het schooladvies en de eindtoets in april";
    load({ dates: [day("2026-12-03", { id: "a", title: long })] });
    const m = await mountShell();
    const c = cardOf(m, long.slice(0, 20));
    const t = m.all((n) => n.props.title === long, c.kids)[0];
    expect(t, "title element with title attribute").toBeTruthy();
    const style = JSON.stringify(t!.props.style ?? {}) + String(t!.props.class ?? "");
    const css = readFileSync("public/app.css", "utf8");
    expect(/line-?clamp/i.test(style) || /line-clamp:\s*2/.test(css)).toBe(true);
  });

  it("c7: Vandaag with data-today for today, Morgen for tomorrow, neither for other days", async () => {
    load({ dates: [day("2026-11-25", { id: "a", title: "Vandaag item" }), day("2026-11-26", { id: "b", title: "Morgen item" }), day("2026-12-02", { id: "c", title: "Later item" })] });
    const m = await mountShell();
    const t = cardOf(m, "Vandaag item"); const g = cardOf(m, "Morgen item"); const l = cardOf(m, "Later item");
    expect(m.text([t])).toContain("Vandaag");
    expect(String(t.props["data-today"])).toBe("true");
    expect(m.text([g])).toContain("Morgen");
    expect(String(g.props["data-today"])).not.toBe("true");
    expect(m.text([l])).not.toMatch(/Vandaag|Morgen/);
    expect(String(l.props["data-today"])).not.toBe("true");
  });

  it("c8: a multi-day date shows t/m with the end day and month", async () => {
    load({ dates: [day("2026-12-03", { id: "a", title: "Projectweek", end: "2026-12-05" })] });
    const m = await mountShell();
    expect(m.text([cardOf(m, "Projectweek")])).toMatch(/t\/m\s+(\S+\s+)?5\s+dec/);
  });

  it("c10: attend shows the Ga ik chip, and only then", async () => {
    load({ dates: [day("2026-12-03", { id: "a", title: "Ik ga", attend: true }), day("2026-12-04", { id: "b", title: "Ik niet" })] });
    const m = await mountShell();
    expect(m.text([cardOf(m, "Ik ga")])).toContain("Ga ik");
    expect(m.text([cardOf(m, "Ik niet")])).not.toContain("Ga ik");
  });

  it("c11: the Kalender day list renders the same card (data-kind, status chip, date block) as Overzicht", async () => {
    load({ dates: [day("2026-11-26", { id: "a", title: "Gedeeld item", kind: "test", kid_id: "loui" })] });
    const m = await mountShell();
    const over = cardOf(m, "Gedeeld item");
    await goto(m, "Kalender");
    await m.click(m.button("Week")!);
    const cal = cardOf(m, "Gedeeld item");
    expect(cal.props["data-kind"]).toBe(over.props["data-kind"]);
    for (const needle of ["Bevestigd", "Loui", "Toets"]) { expect(m.text([over])).toContain(needle); expect(m.text([cal])).toContain(needle); }
    expect(m.text([cal])).toMatch(/\bdo\b/);
    expect(m.all(isIcon, cal.kids).length).toBeGreaterThan(0);
  });
});
void cardRow;
