// HC-32 slice 5 (PRD mobile-ux-act-paths, criteria 31-38): the per-kid week page (Loui and Edial) and the wall setup.
// The week is read from its page through the public route of HC-28 (GET /api/app/loui-week/print?week=<day>&kid=<name>, the coordinator's
// choice for HC-28 c28) like tests/acceptance/calendar-recurring-maillinks does; the wall through POST/DELETE /api/app/wall/link and
// GET /api/wall/dates like hc-phase1b-loui. The Meer wall section (c35-c37) is driven through the generated feature registry
// (src/generated/features.ui), so wherever the implementation registers it, the test finds it by its visible name.
// Approximated: "styled to match the app" (c34) = the page links the app stylesheets or declares its own background and colour;
// "absent from the printed output" = an @media print rule hides the control (or an ancestor); the A4 fit is manual (HC-28 c16).
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { DAYS, daySlices, setup, strip, type S } from "../calendar-recurring-maillinks/helpers";
import { P1, fixtures, gotoTab, installEnv, loadAll, net, route, textOf, tapArea, visibleName, writes, type Mount, type N } from "./helpers";
import { Mount as MountCls } from "./helpers";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

// ---------------------------------------------------------------------------------------------------------------- the week page
const BOX = /<input[^>]*checkbox|☐|□|class="[^"]*\b(box|checkbox|tick)\b/i;
const date = (s: S, title: string, start: string, kind: any, extra: any = {}) =>
  s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...extra });
async function weekPage(s: S, day: string, kid: "Loui" | "Edial") {
  const res = await s.t.request(`/api/app/loui-week/print?week=${day}&kid=${kid}`, { headers: { cookie: s.cookie } });
  expect(res.status).toBe(200);
  const html = await res.text();
  return { html, text: strip(html), days: daySlices(strip(html)) };
}
/** The raw HTML around the first occurrence of `needle` (its own row, give or take a few tags). */
const around = (html: string, needle: string, n = 160) => { const i = html.indexOf(needle); return i < 0 ? "" : html.slice(Math.max(0, i - n), i + needle.length + n); };
const count = (text: string, needle: string) => text.split(needle).length - 1;
const KIDS = ["Loui", "Edial"] as const;
const kidId = (s: S, k: (typeof KIDS)[number]) => (k === "Loui" ? s.k.loui : s.k.edial);

describe("HC-32 slice 5: practise moments in the kid's week", () => {
  for (const kid of KIDS) {
    it(`c31: ${kid}: a practise moment due in the shown week appears under its day with a tick box even when its test is in a later week`, async () => {
      const s = await setup();
      const test = (await date(s, "Topografie Europa", "2026-12-07", "test", { kidId: kidId(s, kid) })).date;
      await s.store.createCard({ title: "Oefenen Europa zaterdag", type: "oefenen", testDateId: test.id, kidId: kidId(s, kid), due: "2026-12-05" });
      const w = await weekPage(s, "2026-11-30", kid);
      expect(w.days[5], "on Saturday").toContain("Oefenen Europa zaterdag");
      expect(BOX.test(around(w.html, "Oefenen Europa zaterdag")), "with a tick box").toBe(true);
      for (const i of [0, 1, 2, 3, 4, 6]) expect(w.days[i]).not.toContain("Oefenen Europa zaterdag");
    });

    it(`c31: ${kid}: a test in the shown week sits on its own day with its practise moments on their own days, not repeated under the test`, async () => {
      const s = await setup();
      const test = (await date(s, "Spelling hoofdstuk 3", "2026-12-03", "test", { kidId: kidId(s, kid) })).date;
      await s.store.createCard({ title: "Oefenen spelling dinsdag", type: "oefenen", testDateId: test.id, kidId: kidId(s, kid), due: "2026-12-01" });
      await s.store.createCard({ title: "Oefenen spelling woensdag", type: "oefenen", testDateId: test.id, kidId: kidId(s, kid), due: "2026-12-02" });
      const w = await weekPage(s, "2026-11-30", kid);
      expect(w.days[3], "the test on Thursday").toContain("Spelling hoofdstuk 3");
      expect(w.days[1]).toContain("Oefenen spelling dinsdag");
      expect(w.days[2]).toContain("Oefenen spelling woensdag");
      expect(BOX.test(around(w.html, "Oefenen spelling dinsdag")), "tick box on Tuesday's moment").toBe(true);
      expect(BOX.test(around(w.html, "Oefenen spelling woensdag")), "tick box on Wednesday's moment").toBe(true);
      expect(w.days[3], "not repeated under the test").not.toMatch(/Oefenen spelling (dinsdag|woensdag)/);
      expect(count(w.text, "Oefenen spelling dinsdag"), "each moment once on the page").toBe(1);
      expect(count(w.text, "Oefenen spelling woensdag")).toBe(1);
    });
  }

  it("c31: Loui's practise moments are not on Edial's page and the other way round", async () => {
    const s = await setup();
    const tl = (await date(s, "Toets Loui", "2026-12-07", "test", { kidId: s.k.loui })).date;
    const te = (await date(s, "Toets Edial", "2026-12-07", "test", { kidId: s.k.edial })).date;
    await s.store.createCard({ title: "Oefenen voor Loui", type: "oefenen", testDateId: tl.id, kidId: s.k.loui, due: "2026-12-02" });
    await s.store.createCard({ title: "Oefenen voor Edial", type: "oefenen", testDateId: te.id, kidId: s.k.edial, due: "2026-12-02" });
    const l = await weekPage(s, "2026-11-30", "Loui"), e = await weekPage(s, "2026-11-30", "Edial");
    expect(l.days[2]).toContain("Oefenen voor Loui"); expect(l.text).not.toContain("Oefenen voor Edial");
    expect(e.days[2]).toContain("Oefenen voor Edial"); expect(e.text).not.toContain("Oefenen voor Loui");
    expect(BOX.test(around(l.html, "Oefenen voor Loui")) && BOX.test(around(e.html, "Oefenen voor Edial"))).toBe(true);
  });
});

// c32 (date order on a day and in Binnenkort) and c33 (Saturday and Sunday items on the page) are already delivered by HC-28 (a
// throwaway check of both for Loui and Edial was green before this slice was built): see the manifest note, no test here.

// ---------------------------------------------------------------------------------------------------------------- on-screen page
/** Tiny HTML walker: every element with its tag, class tokens and ancestors' class tokens. */
function elements(html: string) {
  const body = html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<script[\s\S]*?<\/script>/gi, "");
  const out: { tag: string; attrs: string; classes: string[]; ids: string[]; chain: { tag: string; classes: string[]; ids: string[] }[]; text: string }[] = [];
  const stack: { tag: string; classes: string[]; ids: string[]; at: number; idx: number }[] = [];
  const VOID = new Set(["meta", "link", "br", "img", "input", "hr"]);
  const re = /<(\/)?([a-zA-Z][\w-]*)([^>]*)>/g; let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const [, close, tag, attrs] = m; const t = tag!.toLowerCase();
    if (close) {
      const i = stack.map((x) => x.tag).lastIndexOf(t);
      if (i >= 0) { const top = stack[i]!; out[top.idx]!.text = body.slice(top.at, m.index).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); stack.length = i; }
      continue;
    }
    const classes = (/class\s*=\s*"([^"]*)"/.exec(attrs!)?.[1] ?? "").split(/\s+/).filter(Boolean);
    const ids = [/id\s*=\s*"([^"]*)"/.exec(attrs!)?.[1]].filter(Boolean) as string[];
    const el = { tag: t, attrs: attrs!, classes, ids, chain: stack.map((x) => ({ tag: x.tag, classes: x.classes, ids: x.ids })), text: "" };
    out.push(el);
    if (!VOID.has(t) && !/\/\s*$/.test(attrs!)) stack.push({ tag: t, classes, ids, at: re.lastIndex, idx: out.length - 1 });
  }
  return out;
}
const printCss = (html: string) => [...html.matchAll(/@media\s+print\s*\{((?:[^{}]|\{[^{}]*\})*)\}/gi)].map((m) => m[1]).join("\n");
function hiddenInPrint(html: string, el: { tag: string; classes: string[]; ids: string[]; chain: { tag: string; classes: string[]; ids: string[] }[]; attrs: string }) {
  const keys = [el, ...el.chain].flatMap((x) => [x.tag, ...x.classes.map((c) => `.${c}`), ...x.ids.map((i) => `#${i}`)]);
  for (const rule of printCss(html).matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (!/display\s*:\s*none|visibility\s*:\s*hidden/i.test(rule[2]!)) continue;
    const sels = rule[1]!.split(",").map((x) => x.trim().split(/\s+/).pop()!.replace(/^[a-z]*(?=[.#])/i, ""));
    if (sels.some((x) => keys.includes(x) && x !== "body" && x !== "html")) return true;
  }
  return false;
}

describe("HC-32 slice 5: the kid's week on screen", () => {
  for (const kid of KIDS) {
    it(`c34: ${kid}: the week page has a visible 'Afdrukken' action and a way back to Meer, is styled like the app, and both controls are hidden in print`, async () => {
      const s = await setup();
      const { html } = await weekPage(s, "2026-11-30", kid);
      const els = elements(html);
      const print = els.find((e) => ["button", "a"].includes(e.tag) && /^Afdrukken$/i.test(e.text));
      expect(print, "an 'Afdrukken' button or link").toBeTruthy();
      expect(print!.attrs + html, "it prints the page").toMatch(/window\.print\s*\(|print\s*\(\s*\)/);
      const back = els.find((e) => ["button", "a"].includes(e.tag) && /Meer/.test(e.text));
      expect(back, "a way back to Meer").toBeTruthy();
      expect(/href\s*=\s*"[^"]+"/.test(back!.attrs) || back!.tag === "button", "the back control navigates").toBe(true);
      expect(hiddenInPrint(html, print!), "Afdrukken is hidden in print").toBe(true);
      expect(hiddenInPrint(html, back!), "the back control is hidden in print").toBe(true);
      const screenCss = html.replace(/@media\s+print\s*\{((?:[^{}]|\{[^{}]*\})*)\}/gi, "");
      const linked = /<link[^>]+href="[^"]*(app|tokens)\.css"/i.test(html);
      const own = /(background(-color)?|color)\s*:/i.test([...screenCss.matchAll(/<style[\s\S]*?<\/style>/gi)].map((m) => m[0]).join("\n")) && /font-family/i.test(screenCss);
      expect(linked || own, "styled like the app (app stylesheets linked, or own fill, colour and font)").toBe(true);
      expect(/@page[^}]*A4/i.test(html), "still an A4 page (HC-28 c16)").toBe(true);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------- wall: Meer UI
type Feat = Record<string, any>;
// HC-37 ADR 0016: a link has no mode; link state is just { active, createdAt }.
async function mountMeer(wall: { active: boolean } = { active: false }) {
  installEnv(P1); loadAll();
  const state = { ...wall };
  route(/\/wall\/link$/, (c) => {
    if (c.method === "POST") { state.active = true; return { id: "w1", token: "tok_fake_wall_link_0001", url: "/wall#t=tok_fake_wall_link_0001" }; }
    if (c.method === "DELETE") { state.active = false; return { ok: true }; }
    return { active: state.active, createdAt: state.active ? "2026-11-24T10:00:00Z" : null };
  });
  fixtures["/wall/link"] = { active: state.active, createdAt: state.active ? "2026-11-24T10:00:00Z" : null };
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { h } = await import("preact");
  const m = new MountCls(h(Shell as any, { me: "Dan", registry: buildRegistry(featureUis as Feat), layout: "phone", onUnauthorized: () => undefined, onLogout: () => undefined }));
  await m.settle();
  await gotoTab(m, "Meer");
  const entry = m.button(/(wand|muur)\s*scherm|wall/i);
  if (!entry) throw new Error("Meer has no wall screen section (Wandscherm / Muurscherm)");
  await m.click(entry);
  return { m, state };
}
const named = (m: Mount, re: RegExp) => m.all((n) => (n.tag === "button" || n.props.role === "button" || n.props.role === "radio" || n.tag === "label") && re.test(visibleName(n)))[0];
async function create(m: Mount, choice: RegExp) {
  const pick = named(m, choice);
  if (!pick) throw new Error(`no ${choice}`);
  await m.click(pick);
  const go = m.all((n) => n.tag === "button" && /(maak|aanmaken|nieuwe link|genereer|toevoegen|link maken)/i.test(visibleName(n)))[0];
  if (go && go !== pick) await m.click(go);
}

describe("HC-32 slice 5: wall link setup in Meer", () => {
  // HC-37 c14 / ADR 0016 (supersedes 'Hele gezin' / 'Alleen Loui'): no mode choice; one control creates the link and sends no mode.
  it("c35: creating a wall link (POST /wall/link) offers no 'Hele gezin' / 'Alleen Loui' choice and sends no mode", async () => {
    const { m } = await mountMeer();
    expect(m.text()).not.toMatch(/Hele gezin|Alleen Loui/i);
    const go = m.all((n) => n.tag === "button" && /(maak|aanmaken|nieuwe link|genereer|toevoegen|link maken)/i.test(visibleName(n)))[0];
    expect(go, "a control to create the link").toBeTruthy();
    await m.click(go!);
    const post = writes().find((c) => c.method === "POST" && /\/wall\/link$/.test(c.url));
    expect(post, "a link was created").toBeTruthy();
    expect(post!.body?.mode, "no mode is sent").toBeUndefined();
  });

  // HC-37 ADR 0016: no scope any more; Meer shows the link and copy control, later visits show that a link is active.
  it("c36: after creating, Meer shows the link and lets me copy it; later visits show that a link is active", async () => {
    const copied: string[] = [];
    const { m } = await mountMeer();
    vi.stubGlobal("navigator", { clipboard: { writeText: async (t: string) => { copied.push(t); } } });
    await create(m, /(link maken|maak|aanmaken)/i);
    const text = m.text();
    expect(text, "no scope").not.toMatch(/Hele gezin|Alleen Loui/i);
    const inputs = m.all((n) => n.tag === "input" || n.tag === "textarea").map((n) => String(n.props.value ?? ""));
    expect(text + " " + inputs.join(" "), "the link can be seen").toContain("/wall#t=tok_fake_wall_link_0001");
    const copy = m.button(/kopi/i);
    expect(copy, "a copy control").toBeTruthy();
    await m.click(copy!);
    expect(copied.join(" "), "the link went to the clipboard").toContain("/wall#t=tok_fake_wall_link_0001");
    // a later visit (the token is stored hashed, only 'active' is known)
    const later = await mountMeer({ active: true });
    expect(later.m.text(), "Meer shows that a link is active").toMatch(/actief/i);
    expect(later.m.text()).not.toMatch(/Hele gezin|Alleen Loui/i);
  });

  it("c37: revoking from Meer sends DELETE and offers a new link again", async () => {
    const { m } = await mountMeer({ active: true });
    expect(m.text()).toMatch(/actief/i); // HC-37: no 'Hele gezin' scope to show any more
    const revoke = m.all((n) => n.tag === "button" && /(intrek|revoke|stop|verwijder|uitschakel|ongeldig)/i.test(visibleName(n)))[0];
    expect(revoke, "a control to revoke the link").toBeTruthy();
    await m.click(revoke!);
    const confirm = m.all((n) => n.tag === "button" && /^(ja|intrekken|verwijderen|bevestig)/i.test(visibleName(n)))[0];
    if (confirm && !writes().some((c) => c.method === "DELETE")) await m.click(confirm);
    expect(writes().some((c) => c.method === "DELETE" && /\/wall\/link$/.test(c.url)), "DELETE /wall/link").toBe(true);
    expect(named(m, /(link maken|maak|aanmaken)/i), "a new link can be created").toBeTruthy();
  });
});

// ---------------------------------------------------------------------------------------------------------------- wall: the public page
async function wallSetup() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const kids = await store.kids();
  const k = { loui: kids.find((x: any) => x.name === "Loui")!.id as string, edial: kids.find((x: any) => x.name === "Edial")!.id as string };
  // HC-37: a mode sent on creating is ignored; /api/wall/dates is replaced by /api/wall/week?kid=&week= (ADR 0016).
  const link = async (mode?: "family" | "loui") => { const r = await t.request("/api/app/wall/link", { method: "POST", headers: hdr, body: JSON.stringify(mode ? { mode } : {}) }); return (await r.json()) as any; };
  const revoke = () => t.request("/api/app/wall/link", { method: "DELETE", headers: hdr });
  const dates = (token: string, kid: "loui" | "edial" = "loui") => t.request(`/api/wall/week?kid=${k[kid]}&week=2026-12-02`, { headers: { authorization: `Bearer ${token}` } });
  return { t, store, k, link, revoke, dates };
}
/** Runs public/wall.js against a fake page; `answer` plays the server. Returns the page texts once the first load settled. */
async function runWallPage(token: string, answer: () => Promise<{ status: number; body: string }>) {
  const { readFileSync } = await import("node:fs");
  const mk = (id = ""): any => ({ id, children: [] as any[], _t: "", hidden: false, set textContent(v: string) { this._t = String(v); this.children = []; }, get textContent(): string { return this._t + this.children.map((c: any) => c.textContent).join(" "); }, appendChild(c: any) { this.children.push(c); return c; }, addEventListener() {}, setAttribute() {} });
  const els: Record<string, any> = { mode: mk("mode"), dates: mk("days"), days: mk("days"), tiles: mk("tiles"), kids: mk("kids"), progress: mk("progress"), hint: mk("hint") };
  const sandbox: any = {
    document: { getElementById: (i: string) => els[i] ?? mk(i), createElement: () => mk(), addEventListener() {}, visibilityState: "visible" },
    location: { hash: `#t=${token}`, search: "" }, navigator: {}, URLSearchParams, Date, Math, Number, setInterval: () => 0, setTimeout: () => 0,
    fetch: async () => { const r = await answer(); return { ok: r.status < 300, status: r.status, json: async () => JSON.parse(r.body) }; },
  };
  runInNewContext(readFileSync("public/wall.js", "utf8"), sandbox);
  for (let i = 0; i < 30; i++) await Promise.resolve();
  return { mode: els.mode.textContent as string, dates: (els.days.textContent + " " + els.tiles.textContent) as string, hint: els.hint.textContent as string };
}

describe("HC-32 slice 5: wall page", () => {
  // HC-37: the revoke flow now goes through /api/wall/week; the page still says 'link werkt niet meer' and shows no data.
  it("c37: after revoking, the link answers 401 without data and the wall page says 'link werkt niet meer'; a new link can be created", async () => {
    const w = await wallSetup();
    await w.store.createDate({ title: "Kerstvakantie", start: "2026-12-19", allDay: true, kind: "holiday", visibility: "family", status: "confirmed" });
    const l = await w.link();
    expect((await w.dates(l.token)).status).toBe(200);
    expect((await w.revoke()).status).toBeLessThan(300);
    const res = await w.dates(l.token);
    expect(res.status).toBe(401);
    const body = await res.text();
    expect(body).not.toContain("Kerstvakantie");
    const page = await runWallPage(l.token, async () => ({ status: res.status, body }));
    expect(page.hint, "the page tells the link no longer works").toMatch(/link werkt niet meer/i);
    expect(page.dates + page.mode, "no data on the page").not.toContain("Kerstvakantie");
    const fresh = await w.link();
    expect((await w.dates(fresh.token)).status).toBe(200);
  });

  // HC-37 (supersedes 'Alleen Loui' / 'Hele gezin' and the next-dates list): one link, the wall week of a kid shows his tests and this
  // week's practise moments (not next week's), nothing of the other kid; the same link answers for either kid.
  it("c38: the wall week of a kid shows his tests and this week's practise moments; the same link serves either kid", async () => {
    const w = await wallSetup(); // today = Wednesday 2026-12-02, week 30 Nov - 6 Dec
    const test = (await w.store.createDate({ title: "Topografie Groningen", start: "2026-12-04", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: w.k.loui })).date;
    const nextTest = (await w.store.createDate({ title: "Spelling volgende week", start: "2026-12-09", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: w.k.loui })).date;
    const eTest = (await w.store.createDate({ title: "Breuken Edialtoets", start: "2026-12-04", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: w.k.edial })).date;
    await w.store.createCard({ title: "Oefenen Groningen deze week", type: "oefenen", testDateId: test.id, kidId: w.k.loui, due: "2026-12-03" });
    await w.store.createCard({ title: "Oefenen Spelling volgende week", type: "oefenen", testDateId: nextTest.id, kidId: w.k.loui, due: "2026-12-08" });
    await w.store.createCard({ title: "Oefenen breuken deze week", type: "oefenen", testDateId: eTest.id, kidId: w.k.edial, due: "2026-12-03" });
    const l = await w.link("loui"); // a mode is ignored
    const lt = await (await w.dates(l.token, "loui")).text();
    expect(lt, "his test").toContain("Topografie Groningen");
    expect(lt, "this week's practise moment").toContain("Oefenen Groningen deze week");
    expect(lt, "not next week's").not.toContain("volgende week");
    expect(lt, "nothing of Edial's items (the kid switch lists both names)").not.toMatch(/breuken/i);
    const page = await runWallPage(l.token, async () => ({ status: 200, body: lt }));
    expect(page.dates, "the wall page shows his test in the week").toContain("Topografie Groningen"); // task tiles need a fuller DOM than this fake: covered by the data check above
    const et = await (await w.dates(l.token, "edial")).text();
    expect(et, "the same link serves Edial").toContain("Breuken Edialtoets");
    expect(et).toContain("Oefenen breuken deze week");
    expect(et, "nothing of Loui").not.toContain("Groningen");
  });
});

void [DAYS, net, textOf, tapArea];
