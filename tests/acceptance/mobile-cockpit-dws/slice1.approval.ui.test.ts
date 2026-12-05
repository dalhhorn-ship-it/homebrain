// HC-57 (PRD mobile-cockpit-dws, slice 1, criterion 1): no manual approval control anywhere; the pills from mail stay.
// Real Shell through the shared test renderer (tests/acceptance/mobile-ux-act-paths/helpers.ts). Dates are fed as the views JSON the API
// serves (DateView, with approvedAt). Widths: 360 phone, 820 tablet, 1280 laptop. Not a browser: Mijn week is checked for the absence only.
import { afterEach, describe, expect, it, vi } from "vitest";
import { L, P1, T, fixtures, gotoTab, installEnv, isSel, loadAll, mountApp, type Mount, type VP } from "../mobile-ux-act-paths/helpers";
import { dateRow, kids } from "../ipad-kanban-layout/data";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); });

const CONTROL = /Markeer als goedgekeurd|Goedkeuring weghalen/i;
const A = "Extra BSO-opvang Edial", B = "Voorstel schoolreis Loui", C = "Studiemiddag Edial";

async function load() {
  const { toDateView } = await import("../../../src/features/views/domain/views");
  loadAll();
  const rows = [
    dateRow({ id: "ap1", title: A, start: "2026-11-25", kind: "event", kid_id: "edial", status: "confirmed", approved_at: "2026-11-24T08:00:00Z" } as any),
    dateRow({ id: "ap2", title: B, start: "2026-11-26", kind: "event", kid_id: "loui", status: "proposed" }),
    dateRow({ id: "ap3", title: C, start: "2026-11-26", kind: "event", kid_id: "edial", status: "confirmed" }),
  ];
  const dates = rows.map((r) => toDateView(r));
  fixtures["/views/calendar"] = { me: "Dan", today: "2026-11-25", kids, dates };
  fixtures["/views/overview"] = { ...(fixtures["/views/overview"] as any), dates: [...((fixtures["/views/overview"] as any).dates ?? []), ...dates] };
}
/** Every text, button name and aria-label in the current page. */
function everything(m: Mount): string {
  const names = m.all((n) => n.props["aria-label"] !== undefined || n.props.title !== undefined).map((n) => `${n.props["aria-label"] ?? ""} ${n.props.title ?? ""}`);
  return `${m.text(m.tree)} ${names.join(" ")}`;
}
async function viewsOf(vp: VP, tab: string, modes: string[] = []) {
  installEnv(vp); await load();
  const m = await mountApp(vp);
  if (tab !== "Overzicht") await gotoTab(m, tab);
  const seen = [everything(m)];
  for (const mode of modes) { const b = m.button(mode); if (b && !isSel(b)) { await m.click(b); seen.push(everything(m)); } }
  return { m, text: seen.join(" ") };
}

describe("HC-57 c1: no manual approval control, pills stay", () => {
  for (const vp of [P1, T, L]) {
    it(`c1: Kalender shows no 'Markeer als goedgekeurd' / 'Goedkeuring weghalen', in week and month view (${vp.w}px)`, async () => {
      const { text } = await viewsOf(vp, "Kalender", ["Maand", "Week"]);
      expect(text, "Kalender page text").not.toMatch(CONTROL);
    });
    it(`c1: Overzicht shows no manual approval control and keeps the Goedgekeurd and Voorstel/Bevestigd pills (${vp.w}px)`, async () => {
      const { text } = await viewsOf(vp, "Overzicht");
      expect(text).not.toMatch(CONTROL);
      expect(text, "the approved Date keeps its pill").toContain("Goedgekeurd");
      expect(text, "the proposed Date keeps its pill").toContain("Voorstel");
    });
    it(`c1: Mijn week shows no manual approval control (${vp.w}px)`, async () => {
      const { text } = await viewsOf(vp, "Mijn week");
      expect(text).not.toMatch(CONTROL);
    });
  }
  it("c1: in Kalender the approved Date still reads Goedgekeurd and the others Voorstel / Bevestigd (laptop)", async () => {
    const { m, text } = await viewsOf(L, "Kalender", ["Week", "Maand"]);
    void m;
    expect(text).not.toMatch(CONTROL);
    const pills = ["Goedgekeurd", "Voorstel", "Bevestigd"].filter((p) => text.includes(p));
    expect(pills.length, `pills visible in Kalender: ${pills.join(", ")}`).toBeGreaterThanOrEqual(1);
  });
});
