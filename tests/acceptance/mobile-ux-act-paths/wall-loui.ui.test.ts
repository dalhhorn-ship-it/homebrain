// HC-33 Amendment A1 (PRD mobile-ux-act-paths): the "Alleen Loui" wall shows all his confirmed tests, whatever their visibility, and this
// week's open practise moments linked to such a test. Revised criterion 38 and A1.1-A1.8. Same approach as c35-c38 in kidweek.ui.test.ts:
// the wall API (POST /api/app/wall/link, GET /api/wall/dates) for the data, the Meer -> Wandscherm section for the hint (A1.8).
// "Must not appear" checks (A1.2-A1.5, A1.7) share one response with a "must appear" check for the same link, so they only pass with the change.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { P1, Mount as MountCls, fixtures, gotoTab, installEnv, loadAll, route, visibleName, type Mount } from "./helpers";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

async function wallSetup() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" }); // Wednesday; week 30 Nov - 6 Dec
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const kids = await store.kids();
  const k = { loui: kids.find((x: any) => x.name === "Loui")!.id as string, edial: kids.find((x: any) => x.name === "Edial")!.id as string };
  const link = async (mode: "family" | "loui") => { const r = await t.request("/api/app/wall/link", { method: "POST", headers: hdr, body: JSON.stringify({ mode }) }); return (await r.json()) as any; };
  const get = async (token: string) => { const r = await t.request("/api/wall/dates", { headers: { authorization: `Bearer ${token}` } }); expect(r.status).toBe(200); const text = await r.text(); return { text, json: JSON.parse(text) as any }; };
  return { store, k, link, get };
}
const mk = (w: Awaited<ReturnType<typeof wallSetup>>, title: string, start: string, extra: any = {}) =>
  w.store.createDate({ title, start, allDay: true, kind: "test", visibility: "cockpit", status: "confirmed", kidId: w.k.loui, ...extra });

describe("HC-33 A1: Loui's wall shows all his confirmed tests", () => {
  it("c38: revised + A1.1 + A1.2: a confirmed Loui test with visibility cockpit is on 'Alleen Loui' with his family next dates, not on 'Hele gezin'", async () => {
    const w = await wallSetup();
    await w.store.createDate({ title: "Schoolfeest", start: "2026-12-03", allDay: true, kind: "event", visibility: "family", status: "confirmed" });
    await mk(w, "Toets aardrijkskunde cockpit", "2026-12-09");
    const loui = await w.get((await w.link("loui")).token);
    expect(loui.text, "his next dates stay").toContain("Schoolfeest");
    expect(loui.text, "his cockpit test").toContain("Toets aardrijkskunde cockpit");
    const fam = await w.get((await w.link("family")).token);
    expect(fam.text, "family link shows next dates as before").toContain("Schoolfeest");
    expect(fam.text, "A1.2").not.toContain("Toets aardrijkskunde cockpit");
  });

  it("c38: A1.3 + A1.4 + A1.5: no Edial test (any visibility), no proposed Loui test, no work or non-test non-family Loui date on Loui's link", async () => {
    const w = await wallSetup();
    await mk(w, "Loui toets zichtbaar", "2026-12-09");
    for (const v of ["family", "cockpit", "work"]) await mk(w, `Edial toets ${v}`, "2026-12-10", { kidId: w.k.edial, visibility: v });
    await mk(w, "Loui toets voorstel", "2026-12-11", { status: "proposed" });
    await mk(w, "Loui toets werkzichtbaar", "2026-12-12", { visibility: "work" });
    await mk(w, "Loui afspraak cockpit", "2026-12-13", { kind: "event" });
    const loui = await w.get((await w.link("loui")).token);
    expect(loui.text).toContain("Loui toets zichtbaar");
    expect(loui.text, "A1.3").not.toMatch(/Edial/);
    expect(loui.text, "A1.4").not.toContain("Loui toets voorstel");
    expect(loui.text, "A1.5 work").not.toContain("Loui toets werkzichtbaar");
    expect(loui.text, "A1.5 not a test and not family").not.toContain("Loui afspraak cockpit");
  });

  it("c38: A1.6: a practise card due this week and not done, linked to a confirmed Loui test of any visibility, shows; unlinked, proposed-test, other-kid, done and next-week cards do not", async () => {
    const w = await wallSetup();
    const t = (await mk(w, "Toets cockpit oefen", "2026-12-09")).date;
    const tp = (await mk(w, "Toets voorstel oefen", "2026-12-09", { status: "proposed" })).date;
    const te = (await mk(w, "Toets Edial oefen", "2026-12-09", { kidId: w.k.edial, visibility: "family" })).date;
    const card = (title: string, extra: any) => w.store.createCard({ title, type: "oefenen", kidId: w.k.loui, due: "2026-12-03", ...extra });
    await card("Oefenen cockpit gekoppeld", { testDateId: t.id });
    await card("Oefenen zonder toets", {});
    await card("Oefenen voorstel", { testDateId: tp.id });
    await card("Oefenen andere toets", { testDateId: te.id });
    await card("Oefenen volgende week", { testDateId: t.id, due: "2026-12-08" });
    await card("Oefenen al klaar", { testDateId: t.id, status: "done" });
    const loui = await w.get((await w.link("loui")).token);
    expect(loui.text, "linked to a confirmed cockpit test").toContain("Oefenen cockpit gekoppeld");
    for (const n of ["Oefenen zonder toets", "Oefenen voorstel", "Oefenen andere toets", "Oefenen volgende week", "Oefenen al klaar"]) expect(loui.text, n).not.toContain(n);
    const fam = await w.get((await w.link("family")).token);
    expect(fam.text).not.toContain("Oefenen cockpit gekoppeld");
  });

  it("c38: A1.7: the Loui wall response items carry only title, day/time and (practise) due day: no notes, ids, owners or mail text", async () => {
    const w = await wallSetup();
    const t = (await mk(w, "Toets cockpit zonder notities", "2026-12-09")).date;
    await w.store.createCard({ title: "Oefenen zonder notities", type: "oefenen", testDateId: t.id, kidId: w.k.loui, due: "2026-12-03" });
    const loui = await w.get((await w.link("loui")).token);
    expect(loui.text).toContain("Toets cockpit zonder notities");
    expect(loui.text).toContain("Oefenen zonder notities");
    const tests = loui.json.tests as any[], practise = loui.json.practise as any[];
    const mine = tests.find((x) => x.title === "Toets cockpit zonder notities"), card = practise.find((x) => x.title === "Oefenen zonder notities");
    expect(mine && card).toBeTruthy();
    expect(Object.keys(mine).filter((x) => !["title", "start", "end", "allDay", "kid"].includes(x)), "extra keys on a test").toEqual([]);
    expect(Object.keys(card).filter((x) => !["title", "due"].includes(x)), "extra keys on a practise moment").toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------- A1.8: Meer hint
async function mountMeer() {
  installEnv(P1); loadAll();
  route(/\/wall\/link$/, () => ({ active: false, mode: null, createdAt: null }));
  fixtures["/wall/link"] = { active: false, mode: null, createdAt: null };
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { h } = await import("preact");
  const m = new MountCls(h(Shell as any, { me: "Dan", registry: buildRegistry(featureUis as Record<string, any>), layout: "phone", onUnauthorized: () => undefined, onLogout: () => undefined }));
  await m.settle();
  await gotoTab(m, "Meer");
  const entry = m.button(/(wand|muur)\s*scherm|wall/i);
  if (!entry) throw new Error("Meer has no wall screen section (Wandscherm / Muurscherm)");
  await m.click(entry);
  return m;
}
const pick = async (m: Mount, label: RegExp) => {
  const n = m.all((x) => (x.tag === "button" || x.props.role === "button" || x.props.role === "radio" || x.tag === "label") && label.test(visibleName(x)))[0];
  if (!n) throw new Error(`no ${label}`);
  await m.click(n);
};
const HINT = /Loui.s toetsen en oefenmomenten, ook die op\s*\W?Alleen in de app\W?\s*staan/i;

describe("HC-33 A1.8: hint in Meer -> Wandscherm", () => {
  it("c38: A1.8: picking 'Alleen Loui' shows the hint; picking 'Hele gezin' does not", async () => {
    const a = await mountMeer();
    await pick(a, /Alleen Loui/i);
    expect(a.text(), "hint for Alleen Loui").toMatch(HINT);
    const b = await mountMeer();
    await pick(b, /Hele gezin/i);
    expect(b.text(), "no hint for Hele gezin").not.toMatch(HINT);
  });
});
