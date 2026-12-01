// HC-32 slice 7 (PRD mobile-ux-act-paths, criteria 47-52): poor connection and navigation. Through the real App with the real polling
// hook against a fake network (tests/acceptance/mobile-ux-act-paths/conn.ts): offline, 401, held answers, failing writes, a history
// stack that fires popstate. Approximated (no browser): "within 5 seconds" and "within 100 ms" run on fake timers; Back = history.back()
// on a stack model (popstate and hashchange); "no data persisted" = spies on localStorage, indexedDB and Cache Storage plus a static look
// at public/sw.js; the real service worker, the installed-app Back gesture and real throttling are manual.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, cls, fixtures, gotoMeer, gotoTab, handlerOf, holding, isSel, loadAll, pathTo, visibleName, wait, type Mount } from "./helpers";
import { bootApp, bootEnv, settleAll, spy, wire } from "./conn";
import { buildTests } from "../../../src/features/views/domain/views";
import { TODAY, cardRow, dateRow, kids } from "../ipad-kanban-layout/data";

vi.mock("preact/hooks", async () => (await import("./conn")).hooks);

afterEach(() => { vi.unstubAllGlobals(); });

const NOTSIGNED = /Inloggen|Log in om het weekoverzicht/;
const OFFLINE = /geen verbinding/i;
const retryBtn = (m: Mount) => m.button(/opnieuw proberen/i);

const TEST_DATE = dateRow({ id: "t1", title: "Topografie Groningen", start: "2026-12-02", kind: "test", kid_id: "loui" });
const MOMENTS = [
  cardRow({ id: "p1", title: "Provincies oefenen", owner: "Dan", type: "oefenen", test_date_id: "t1", kid_id: "loui", due: "2026-11-27" }),
  cardRow({ id: "p2", title: "Hoofdsteden oefenen", owner: "Dan", type: "oefenen", test_date_id: "t1", kid_id: "loui", due: "2026-11-30" }),
];
const MINE = [cardRow({ id: "m1", title: "Pasfoto's laten maken", owner: "Dan", due: "2026-11-27" }), cardRow({ id: "m2", title: "Lunchgeld overmaken", owner: "Dan" })];
function loadData() {
  loadAll({ cards: [...MINE, ...MOMENTS] });
  fixtures["/views/tests"] = { me: "Dan", kids, tests: buildTests([TEST_DATE], MOMENTS, TODAY) };
  fixtures["/me"] = { owner: "Dan" };
}
async function app(online = true) {
  bootEnv(P1); loadData(); wire.online = online;
  return bootApp(P1);
}

describe("HC-32 slice 7: no connection is not logged out", () => {
  it("c47: with a valid session but no connection, opening the app shows 'Geen verbinding' with 'Opnieuw proberen'; the login screen only follows a real 'not signed in' answer", async () => {
    const m = await app(false);
    expect(m.text(), "the no-connection state").toMatch(OFFLINE);
    expect(retryBtn(m), "Opnieuw proberen").toBeTruthy();
    expect(m.text(), "not the login screen").not.toMatch(NOTSIGNED);
    wire.online = true;
    await m.click(retryBtn(m)!); await settleAll(m);
    expect(m.text(), "the app opens after a retry").toContain("Agenda");
    expect(m.text()).not.toMatch(OFFLINE);
    // a real 401 does show the login screen
    bootEnv(P1); loadData(); wire.unauth = true;
    const m2 = await bootApp(P1);
    expect(m2.text(), "a 401 shows the login screen").toMatch(NOTSIGNED);
    expect(m2.text()).not.toMatch(OFFLINE);
  });

  it("c48: with the connection gone, switching tab replaces 'Laden...' with 'geen verbinding' and a retry within 5 seconds", async () => {
    const m = await app(true);
    expect(m.text()).toContain("Agenda");
    wire.online = false;
    await gotoTab(m, "Toetsen");
    await wait(m, 5000);
    await settleAll(m);
    expect(m.text(), "no endless spinner").not.toContain("Laden...");
    expect(m.text(), "the no-connection message").toMatch(OFFLINE);
    expect(retryBtn(m), "retry").toBeTruthy();
    wire.online = true;
    await m.click(retryBtn(m)!); await settleAll(m);
    expect(m.text(), "content after the retry").toContain("Topografie Groningen");
  });
});

describe("HC-32 slice 7: tabs remembered in the session, instant ticks", () => {
  it("c49: switching back to a tab loaded earlier shows its previous content at once and refreshes in the background", async () => {
    const m = await app(true);
    await gotoTab(m, "Toetsen"); await settleAll(m);
    expect(m.text()).toContain("Topografie Groningen");
    await gotoTab(m, "Taken"); await settleAll(m);
    wire.hold = [/^\/views\/tests/];
    const before = wire.calls.filter((c) => /\/views\/tests/.test(c.path)).length;
    await gotoTab(m, "Toetsen");
    expect(m.text(), "previous content at once").toContain("Topografie Groningen");
    expect(m.text(), "no spinner in front of it").not.toContain("Laden...");
    expect(wire.calls.filter((c) => /\/views\/tests/.test(c.path)).length, "a refresh was started").toBeGreaterThan(before);
    fixtures["/views/tests"] = { me: "Dan", kids, tests: buildTests([{ ...TEST_DATE, title: "Topografie Europa" }], MOMENTS, TODAY) };
    await wire.release(); await settleAll(m);
    expect(m.text(), "the refreshed content replaces it").toContain("Topografie Europa");
  });

  it("c50: ticking a task shows the new state within 100 ms; when saving fails it reverts and a message says so", async () => {
    const m = await app(true);
    wire.holdWrites = [/tick/]; wire.failWrites = [/tick/];
    const tick = () => m.all((n) => n.props.role === "checkbox" && /Pasfoto/.test(String(n.props["aria-label"] ?? "")))[0];
    expect(tick(), "the tick of the open task").toBeTruthy();
    expect(tick()!.props["aria-checked"]).not.toBe(true);
    await m.click(tick()!);
    await wait(m, 100);
    const t = tick();
    expect(!t || t.props["aria-checked"] === true || t.props["aria-checked"] === "true", "done (or gone from the open list) within 100 ms, before the server answered").toBe(true);
    await wire.release(); await wait(m, 100); await settleAll(m);
    const back = tick();
    expect(back, "reverted: the task is open again").toBeTruthy();
    expect(back!.props["aria-checked"] === true || back!.props["aria-checked"] === "true", "reverted: not ticked").toBe(false);
    expect(m.text(), "a message says it failed").toMatch(/niet gelukt|mislukt|lukte niet|kon niet|niet opgeslagen/i);
  });

  it("c50: ticking a practise moment on Toetsen shows the new state within 100 ms; a failed save reverts with a message", async () => {
    const m = await app(true);
    await gotoTab(m, "Toetsen"); await settleAll(m);
    wire.holdWrites = [/tick/]; wire.failWrites = [/tick/];
    const tick = () => m.all((n) => n.props.role === "checkbox" && /Provincies oefenen/.test(String(n.props["aria-label"] ?? "")))[0]!;
    void m.click(tick()); // the handler waits for the held answer: do not wait for it
    await wait(m, 100);
    expect(tick().props["aria-checked"] === true || tick().props["aria-checked"] === "true", "ticked within 100 ms").toBe(true);
    await wire.release(); await wait(m, 100); await settleAll(m);
    expect(tick().props["aria-checked"] === true || tick().props["aria-checked"] === "true", "reverted").toBe(false);
    expect(m.text()).toMatch(/niet gelukt|mislukt|lukte niet|kon niet|niet opgeslagen/i);
  });
});

describe("HC-32 slice 7: Back closes what is open, nothing is stored", () => {
  it("c51: browser Back closes the + Plan sheet before the app is left", async () => {
    const m = await app(true);
    await m.click(m.button("+ Plan")!);
    expect(m.all((n) => n.props.role === "dialog"), "sheet open").toHaveLength(1);
    expect(spy.pushes.length, "opening the sheet adds a history entry").toBeGreaterThan(0);
    (globalThis as any).history.back(); await settleAll(m);
    expect(m.all((n) => n.props.role === "dialog"), "closed by Back").toHaveLength(0);
    expect(spy.left, "the app was not left").toBe(false);
  });

  it("c51: browser Back closes an opened Meer section and shows the Meer menu", async () => {
    const m = await app(true);
    await gotoMeer(m, "Automatisering"); await settleAll(m);
    // HC-35 c6/c7/c14: Schoolnieuws is a top tab now; the Meer menu is recognised by "Wandscherm" instead (HC-48: Mijn week is a top tab)
    expect(m.button(/^Wandscherm/), "inside a section: no menu").toBeUndefined();
    (globalThis as any).history.back(); await settleAll(m);
    expect(m.button(/^Wandscherm/), "the Meer menu is back").toBeTruthy();
    expect(spy.left).toBe(false);
  });

  it("c51: browser Back closes the task drawer (inspector) of a card before the app is left", async () => {
    const m = await app(true);
    await gotoTab(m, "Taken"); await settleAll(m);
    if (m.button("Bord") && !isSel(m.button("Bord")!)) await m.click(m.button("Bord")!); // the drawer belongs to the board cards
    const title = holding(m, ["Pasfoto"]);
    expect(title, "the task in the list").toBeTruthy();
    const open = handlerOf(pathTo(m, title!), "onClick");
    expect(open, "a tappable task row").toBeTruthy();
    await m.click(open!);
    const drawers = () => m.all((n) => n.props.role === "dialog" || cls(n).some((c) => /drawer|inspector/i.test(c)) || /taak|inspector|detail/i.test(String(n.props["aria-label"] ?? "")) && n.tag === "aside");
    expect(drawers().length, "a drawer opened").toBeGreaterThan(0);
    (globalThis as any).history.back(); await settleAll(m);
    expect(drawers().length, "closed by Back").toBe(0);
    expect(spy.left).toBe(false);
  });

  it("c52: after a session through the tabs, no family data sits in localStorage, IndexedDB or Cache Storage; tabs are remembered in memory only; a reload offline shows none of it", async () => {
    const m = await app(true);
    await gotoTab(m, "Toetsen"); await settleAll(m);
    await gotoTab(m, "Kalender"); await settleAll(m);
    await gotoTab(m, "Taken"); await settleAll(m);
    await gotoTab(m, "Schoolnieuws"); await settleAll(m); // HC-35 c7: a top tab now, no longer in Meer
    // in-session memory: coming back shows the content before the server answers
    wire.hold = [/^\/views\/tests/];
    await gotoTab(m, "Toetsen");
    expect(m.text(), "in-session memory shows the earlier content at once").toContain("Topografie Groningen");
    await wire.release(); await settleAll(m);
    const keys = new Set(spy.storage.map((s) => s.key));
    for (const k of keys) expect(k, `localStorage key ${k}`).toBe("hb.tasksView");
    expect(spy.storage.map((s) => s.value).join(" "), "no family content in storage").not.toMatch(/Topografie|Pasfoto|Lunchgeld|Ouderavond|Studiedag/);
    expect(spy.idb, "no IndexedDB").toHaveLength(0);
    expect(spy.caches.filter((c) => c.startsWith("put:") && /\/api\//.test(c)), "no API response in Cache Storage").toHaveLength(0);
    const sw = readFileSync("public/sw.js", "utf8");
    expect(sw, "the service worker leaves /api alone").toMatch(/startsWith\(["']\/api\/["']\)/);
    // a new session without a connection: nothing of the earlier one is there
    wire.online = false;
    const again = await bootApp(P1);
    for (const x of ["Topografie Groningen", "Pasfoto", "Lunchgeld", "Ouderavond", "Studiedag"]) expect(again.text(), `${x} must not survive a reload`).not.toContain(x);
    expect(again.text()).toMatch(OFFLINE);
  });
});

void [isSel, visibleName];
