// HC-61 (PRD mobile-cockpit-dws, slice 5, criteria 20-25): swipe, soft delete, undo toast and the detail-sheet/keyboard fallback on a phone.
// Real Shell through the fake-browser renderer of tests/acceptance/mobile-ux-act-paths/helpers.ts. A gesture is a touchstart/move/end (or pointer) sequence
// fired on the nearest handler of the row; pixel thresholds, the 30 degree rule and animation are NOT observable here (manual, see manifest questions).
// Observed: the revealed action (a "Verwijderen"/"Klaar" button), that nothing is written before the tap, the write after it, the row leaving the list,
// the toast (role=status text, "Ongedaan maken" 44 px), undo, and the fallback paths. No server route name is assumed: a write counts when its URL or body names the row id.
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, fixtures, gotoTab, handlerOf, installEnv, loadAll, mountApp, pathTo, tapArea, visibleName, wait, writes, type Mount } from "../mobile-ux-act-paths/helpers";


vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const TODAY = "2026-11-25";
const KIDS = [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }];
const dv = (o: Record<string, unknown>) => ({
  id: "d", title: "x", day: "2026-11-27", endDay: null, time: "10:00", allDay: false, start: "2026-11-27T09:00:00Z", kind: "event", kidId: "loui", layer: "family",
  status: "confirmed", attend: false, approvedAt: null, mail: null, ...o,
});
const DATES = [
  dv({ id: "dA", title: "Ouderavond zwemles", day: "2026-11-26", start: "2026-11-26T18:00:00Z", time: "19:00" }),
  dv({ id: "dB", title: "Schoolfotograaf komt", day: "2026-11-27", start: "2026-11-27T08:00:00Z", time: "09:00" }),
  dv({ id: "dC", title: "Bakkerij excursie", day: "2026-11-28", start: "2026-11-28T08:00:00Z", time: "09:00" }),
  dv({ id: "dws1", title: "Day a Week School", day: "2026-11-26", start: "2026-11-26T07:45:00Z", time: "08:45", kind: "dws" }),
  dv({ id: "dMail", title: "Sinterklaasviering via mail", day: "2026-11-27", start: "2026-11-27T10:00:00Z", time: "09:00", approvedAt: "2026-11-24T10:00:00Z" }),
  dv({ id: "schedule:s1:2026-11-26", title: "Zwemmen Schemales", day: "2026-11-26", start: "2026-11-26T15:00:00Z", time: "16:00" }),
  dv({ id: "dHol", title: "Kerstvakantie Import", day: "2026-11-29", start: "2026-11-29", allDay: true, time: null, kind: "holiday", kidId: null }),
  dv({ id: "dStudy", title: "Studiedag Import", day: "2026-11-28", start: "2026-11-28", allDay: true, time: null, kind: "study_day", kidId: null }),
  dv({ id: "dMulti", title: "Schoolkamp Meerdaags", day: "2026-11-27", endDay: "2026-11-29", start: "2026-11-27", allDay: true, time: null }),
  dv({ id: "dProp", title: "Voorstel Ouderavond", day: "2026-11-28", start: "2026-11-28T13:30:00Z", time: "14:30", status: "proposed" }),
];
const card = (o: Record<string, unknown>) => ({
  id: "c", title: "t", notes: "", due: null, owner: "Dan", column: "todo", done: false, type: "taak", kidId: null, testDateId: null, testDay: null, position: 1, source: null, mail: null, ...o,
});
const CARDS = [card({ id: "k1", title: "Spelling oefenen thuis", position: 1 }), card({ id: "k2", title: "Boeken terugbrengen bieb", position: 2 }), card({ id: "k3", title: "Briefje tekenen nu", position: 3 }),
  card({ id: "k4", title: "Reeds gedane taak", column: "done", done: true, position: 4 })];

async function setup(tab: "Overzicht" | "Kalender" | "Taken", mutate?: () => void) {
  installEnv(P1); loadAll();
  const base = fixtures["/views/overview"] as any;
  fixtures["/views/calendar"] = { me: "Dan", today: TODAY, kids: KIDS, dates: DATES };
  fixtures["/views/tasks"] = { me: "Dan", kids: KIDS, cards: CARDS };
  fixtures["/views/overview"] = { ...base, kids: KIDS, dates: DATES, myCards: CARDS.filter((c) => !c.done), unassigned: [] };
  mutate?.();
  const m = await mountApp(P1);
  if (tab !== "Overzicht") await gotoTab(m, tab);
  await m.settle();
  return m;
}

/** Elements outside any role=status node whose own text holds the title. */
const rowsOf = (m: Mount, title: string) => m.all((n) => n.kids.some((k) => typeof k === "string" && k.includes(title))).filter((n) => !pathTo(m, n).some((p) => p.props.role === "status"));
const present = (m: Mount, title: string) => rowsOf(m, title).length > 0;
const rowPath = (m: Mount, title: string) => {
  const hit = rowsOf(m, title)[0];
  if (!hit) throw new Error(`row '${title}' is not on screen`);
  return pathTo(m, hit);
};
const touch = (x: number, y = 100) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }], clientX: x, clientY: y, pointerType: "touch", pointerId: 1, isPrimary: true, button: 0, timeStamp: Date.now() });
/** Finger drag of dx px (negative = left) on the row; fails loudly when the row has no gesture handlers at all. */
async function swipe(m: Mount, title: string, dx: number) {
  const path = rowPath(m, title);
  const sets = [["onTouchStart", "onTouchMove", "onTouchEnd"], ["onPointerDown", "onPointerMove", "onPointerUp"]];
  const set = sets.find(([s]) => handlerOf(path, s!));
  if (!set) throw new Error(`row '${title}' has no touch/pointer handler`);
  const at = (i: number) => handlerOf(path, set[i]!) ?? handlerOf(path, set[0]!)!;
  const x0 = 300;
  await m.fire(at(0), set[0]!, touch(x0));
  for (const f of [0.25, 0.5, 0.75, 1]) await m.fire(at(1), set[1]!, touch(x0 + dx * f));
  await m.fire(at(2), set[2]!, touch(x0 + dx));
}
const btn = (m: Mount, re: RegExp) => m.buttons().filter((b) => re.test(visibleName(b)) || re.test(String(b.props["aria-label"] ?? "")));
const idMentioned = (id: string) => writes().filter((c) => c.url.includes(id) || JSON.stringify(c.body ?? "").includes(id));
const toast = (m: Mount) => m.all((n) => n.props.role === "status").map((n) => visibleName(n)).join(" | ");
const undoBtn = (m: Mount) => btn(m, /^Ongedaan maken$/)[0];
const order = (m: Mount, titles: string[]) => titles.map((t) => ({ t, i: m.all(() => true).findIndex((n) => rowsOf(m, t).includes(n)) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i).map((x) => x.t);

describe("HC-61 c20: swipe left reveals Verwijderen, deletes only on tap", () => {
  it("c20: swiping a Date row left far (past 96 px) reveals a 'Verwijderen' button and writes nothing yet", async () => {
    const m = await setup("Kalender");
    expect(btn(m, /^Verwijderen$/).length, "nothing revealed before any swipe").toBe(0);
    await swipe(m, "Ouderavond zwemles", -150);
    expect(btn(m, /^Verwijderen$/).length).toBeGreaterThan(0);
    expect(idMentioned("dA"), "the swipe alone must not delete").toEqual([]);
    expect(present(m, "Ouderavond zwemles")).toBe(true);
  });
  it("c20: tapping the revealed Verwijderen deletes: a write names the row and the row leaves the list", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Ouderavond zwemles", -150);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    expect(idMentioned("dA").length).toBeGreaterThan(0);
    expect(present(m, "Ouderavond zwemles")).toBe(false);
    expect(present(m, "Schoolfotograaf komt"), "other rows stay").toBe(true);
  });
  it("c20: opening a second row closes the first (one revealed Verwijderen at a time)", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Ouderavond zwemles", -150);
    await swipe(m, "Schoolfotograaf komt", -150);
    expect(btn(m, /^Verwijderen$/).length).toBe(1);
  });
  it("c20: the revealed action is 96 px wide and at least 44 px high", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Ouderavond zwemles", -150);
    const a = tapArea(m, btn(m, /^Verwijderen$/)[0]!, P1.w);
    expect(a.width).toBeGreaterThanOrEqual(96);
    expect(a.height).toBeGreaterThanOrEqual(44);
  });
  it("c20: a task row swiped left also reveals Verwijderen and deletes only on tap", async () => {
    const m = await setup("Overzicht");
    await swipe(m, "Spelling oefenen thuis", -150);
    expect(btn(m, /^Verwijderen$/).length).toBeGreaterThan(0);
    expect(idMentioned("k1")).toEqual([]);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    expect(idMentioned("k1").length).toBeGreaterThan(0);
    expect(present(m, "Spelling oefenen thuis")).toBe(false);
  });
});

describe("HC-61 c21: swipe right = Klaar, tasks only", () => {
  it("c21: swiping a task row right shows a 'Klaar' action; tapping it ticks the task off (write) and the row leaves the open list", async () => {
    const m = await setup("Overzicht");
    await swipe(m, "Boeken terugbrengen bieb", 150);
    const klaar = btn(m, /^Klaar$/);
    expect(klaar.length).toBeGreaterThan(0);
    expect(idMentioned("k2"), "reveal alone writes nothing").toEqual([]);
    await m.click(klaar[0]!);
    expect(idMentioned("k2").length).toBeGreaterThan(0);
    expect(present(m, "Boeken terugbrengen bieb")).toBe(false);
  });
  it("c21: swiping right past 55% of the width commits Klaar at once", async () => {
    const m = await setup("Overzicht");
    await swipe(m, "Briefje tekenen nu", 330);
    expect(idMentioned("k3").length).toBeGreaterThan(0);
    expect(present(m, "Briefje tekenen nu")).toBe(false);
    expect(toast(m)).toContain("'Briefje tekenen nu' afgevinkt");
  });
  it("c21: a Date row has no right swipe (no Klaar, no write), while the same row does swipe left", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Ouderavond zwemles", -150);
    expect(btn(m, /^Verwijderen$/).length, "control: left swipe works").toBeGreaterThan(0);
    const m2 = await setup("Kalender");
    await swipe(m2, "Schoolfotograaf komt", 400);
    expect(btn(m2, /^Klaar$/)).toEqual([]);
    expect(writes()).toEqual([]);
    expect(present(m2, "Schoolfotograaf komt")).toBe(true);
  });
  it("c21: a done task offers 'Terug naar open' on a right swipe", async () => {
    const m = await setup("Taken");
    await swipe(m, "Reeds gedane taak", 150);
    expect(btn(m, /Terug naar open/).length).toBeGreaterThan(0);
  });
});

describe("HC-61 c22: toast with undo", () => {
  it("c22: deleting a Date shows a role=status toast \"'title' verwijderd\" with a 44 px 'Ongedaan maken'", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Ouderavond zwemles", -150);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    expect(toast(m)).toContain("'Ouderavond zwemles' verwijderd");
    expect(tapArea(m, undoBtn(m)!, P1.w).height).toBeGreaterThanOrEqual(44);
  });
  it("c22: Ongedaan maken restores the Date in the same place and writes the restore", async () => {
    const m = await setup("Kalender");
    const titles = DATES.map((d) => d.title);
    const before = order(m, titles);
    await swipe(m, "Schoolfotograaf komt", -150);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    const n = writes().length;
    await m.click(undoBtn(m)!);
    expect(writes().length).toBeGreaterThan(n);
    expect(present(m, "Schoolfotograaf komt")).toBe(true);
    expect(order(m, titles)).toEqual(before);
  });
  it("c22: Klaar shows \"'title' afgevinkt\" and Ongedaan maken puts the task back as open", async () => {
    const m = await setup("Overzicht");
    await swipe(m, "Boeken terugbrengen bieb", 150);
    await m.click(btn(m, /^Klaar$/)[0]!);
    expect(toast(m)).toContain("'Boeken terugbrengen bieb' afgevinkt");
    const n = writes().length;
    await m.click(undoBtn(m)!);
    expect(writes().length).toBeGreaterThan(n);
    expect(present(m, "Boeken terugbrengen bieb")).toBe(true);
  });
  it("c22: the toast lasts 8 seconds: still there at 7 s, gone after 9 s", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Ouderavond zwemles", -150);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    await wait(m, 7000);
    expect(toast(m)).toContain("verwijderd");
    await wait(m, 2000);
    expect(toast(m)).not.toContain("verwijderd");
  });
});

describe("HC-61 c23: a deleted Date stays gone", () => {
  it("c23: after the delete the write is sent once for the Date and the row stays hidden on re-render", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Bakkerij excursie", -150);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    expect(idMentioned("dC").length).toBeGreaterThan(0);
    await wait(m, 9000); await m.settle();
    expect(present(m, "Bakkerij excursie")).toBe(false);
  });
});

describe("HC-61 c24: what cannot be swiped or deleted", () => {
  const ROWS = ["Zwemmen Schemales", "Kerstvakantie Import", "Studiedag Import", "Schoolkamp Meerdaags", "Voorstel Ouderavond"];
  for (const t of ROWS) {
    it(`c24: '${t}' is not swipeable (no Verwijderen, no write), while an ordinary row in the same list is`, async () => {
      const m = await setup("Kalender");
      await swipe(m, "Ouderavond zwemles", -150);
      expect(btn(m, /^Verwijderen$/).length, "control: ordinary row swipes").toBeGreaterThan(0);
      const m2 = await setup("Kalender");
      expect(present(m2, t), `${t} is shown`).toBe(true);
      await swipe(m2, "Schoolfotograaf komt", -150).catch(() => { throw new Error("control row must swipe"); });
      expect(btn(m2, /^Verwijderen$/).length).toBe(1);
      const m3 = await setup("Kalender");
      try { await swipe(m3, t, -150); } catch { /* no gesture handlers at all is fine */ }
      expect(btn(m3, /^Verwijderen$/)).toEqual([]);
      expect(writes()).toEqual([]);
    });
  }
  it("c24: a DWS Date is deletable by swipe", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Day a Week School", -150);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    expect(idMentioned("dws1").length).toBeGreaterThan(0);
    expect(present(m, "Day a Week School")).toBe(false);
  });
  it("c24: a mail-approved Date (Dan: mail-sourced Dates may be swiped away) is deletable", async () => {
    const m = await setup("Kalender");
    await swipe(m, "Sinterklaasviering via mail", -150);
    await m.click(btn(m, /^Verwijderen$/)[0]!);
    expect(idMentioned("dMail").length).toBeGreaterThan(0);
    expect(present(m, "Sinterklaasviering via mail")).toBe(false);
  });
});

describe("HC-61 c25: detail sheet, long-press and keyboard fallback", () => {
  it("c25: tapping a Date row opens a detail sheet with a 44 px 'Verwijderen' (and no 'Klaar'); using it shows the same toast", async () => {
    const m = await setup("Kalender");
    await m.click(handlerOf(rowPath(m, "Ouderavond zwemles"), "onClick")!);
    const v = btn(m, /^Verwijderen$/);
    expect(v.length).toBeGreaterThan(0);
    expect(btn(m, /^Klaar$/)).toEqual([]);
    expect(tapArea(m, v[0]!, P1.w).height).toBeGreaterThanOrEqual(44);
    await m.click(v[0]!);
    expect(toast(m)).toContain("'Ouderavond zwemles' verwijderd");
    expect(idMentioned("dA").length).toBeGreaterThan(0);
  });
  it("c25: tapping a task row opens a sheet with both 'Verwijderen' and 'Klaar'; Klaar gives the afgevinkt toast", async () => {
    const m = await setup("Overzicht");
    await m.click(handlerOf(rowPath(m, "Spelling oefenen thuis"), "onClick")!);
    expect(btn(m, /^Verwijderen$/).length).toBeGreaterThan(0);
    const k = btn(m, /^Klaar$/);
    expect(k.length).toBeGreaterThan(0);
    expect(tapArea(m, k[0]!, P1.w).height).toBeGreaterThanOrEqual(44);
    await m.click(k[0]!);
    expect(toast(m)).toContain("'Spelling oefenen thuis' afgevinkt");
  });
  it("c25: a long-press of 500 ms opens the same sheet", async () => {
    const m = await setup("Kalender");
    const path = rowPath(m, "Schoolfotograaf komt");
    const set = ["onTouchStart", "onPointerDown"].find((h) => handlerOf(path, h));
    if (!set) throw new Error("row has no touch/pointer start handler");
    await m.fire(handlerOf(path, set)!, set, touch(200));
    await wait(m, 600);
    expect(btn(m, /^Verwijderen$/).length).toBeGreaterThan(0);
  });
  it("c25: Enter on a focused row opens the sheet", async () => {
    const m = await setup("Kalender");
    await (await import("../mobile-ux-act-paths/helpers")).pressKey(m, "Enter", rowPath(m, "Schoolfotograaf komt"));
    expect(btn(m, /^Verwijderen$/).length).toBeGreaterThan(0);
  });
  it("c25: the Delete key on a focused row removes it with the toast", async () => {
    const m = await setup("Kalender");
    await (await import("../mobile-ux-act-paths/helpers")).pressKey(m, "Delete", rowPath(m, "Schoolfotograaf komt"));
    expect(present(m, "Schoolfotograaf komt")).toBe(false);
    expect(toast(m)).toContain("'Schoolfotograaf komt' verwijderd");
    expect(idMentioned("dB").length).toBeGreaterThan(0);
  });
  it("c25: the Delete key on a Schema row does nothing", async () => {
    const m = await setup("Kalender");
    await (await import("../mobile-ux-act-paths/helpers")).pressKey(m, "Delete", rowPath(m, "Schoolfotograaf komt"));
    expect(present(m, "Schoolfotograaf komt"), "control: ordinary row is removed").toBe(false);
    const m2 = await setup("Kalender");
    await (await import("../mobile-ux-act-paths/helpers")).pressKey(m2, "Delete", rowPath(m2, "Zwemmen Schemales"));
    expect(present(m2, "Zwemmen Schemales")).toBe(true);
    expect(writes()).toEqual([]);
  });
});
