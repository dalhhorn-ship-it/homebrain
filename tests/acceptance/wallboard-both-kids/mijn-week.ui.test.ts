// HC-40 Part B (PRD wallboard-both-kids c12-c16, c17 button, c20): Meer > "Mijn week" through the real Shell in the test renderer (same approach
// as wallboard-my-week/meer.ui.test.ts and mobile-ux-act-paths). The data route of the app view is the architect's call (PRD risk 3), so the
// week model (ADR 0016 shape) is offered on every plausible path; tests below only rely on what the page SHOWS. DOM-only points (390px layout,
// "equals the wall's view", one-page print fit) are in questions.json and stay manual.
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, T, L, fixtures, gotoTab, installEnv, isSel, loadAll, net, route, visibleName, writes, Mount as MountCls, type Mount, type N } from "../mobile-ux-act-paths/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const KIDS = [{ id: "k-loui", name: "Loui" }, { id: "k-edial", name: "Edial" }];
const doneIds = new Set<string>();
const model = (kid: string) => ({
  kid: KIDS.find((k) => k.id === kid || k.name === kid) ?? KIDS[0], kids: KIDS, today: "2026-11-25",
  week: { monday: "2026-11-23", sunday: "2026-11-29", isoWeek: 48, label: "23 - 29 november" }, prev: "2026-11-16", next: "2026-12-02",
  days: Array.from({ length: 7 }, (_, i) => ({ date: `2026-11-${23 + i}`, note: null, blocks: i === 2 ? [{ start: "16:00", end: "17:15", title: `Voetbal ${kid}`, tag: "Sport" }] : [] })),
  tasks: [{ id: `t-${kid}`, title: `Spelling oefenen ${kid}`, due: "2026-11-26", done: doneIds.has(`t-${kid}`), late: false }], more: 0, progress: { done: 0, total: 1 },
});
const PATHS = ["/my-week", "/wall/week", "/loui-week", "/my-week/week"];
const TICKS = { ticks: [{ id: "w1", title: "Spelling oefenen", kid: "Loui", done: true, at: "2026-11-25T08:00:00Z" }] };

async function mountMeer(o: { link?: boolean; search?: string; saved?: string; section?: boolean; wall?: boolean; vp?: typeof P1 | typeof T | typeof L } = {}) {
  doneIds.clear();
  installEnv(o.vp ?? P1); loadAll();
  if (o.search) (globalThis as any).location.search = o.search;
  if (o.saved) for (const k of ["wall.kid", "mijnweek.kid", "my-week.kid"]) localStorage.setItem(k, o.saved);
  const state = { active: !!o.link };
  route(/\/wall\/link$/, (c) => {
    if (c.method === "POST") { state.active = true; return { id: "w1", token: "tok_fake_wall_link_0001", url: "/wall#t=tok_fake_wall_link_0001", mode: "family" }; }
    if (c.method === "DELETE") { state.active = false; return { ok: true }; }
    return { active: state.active, mode: state.active ? "family" : null, createdAt: state.active ? "2026-11-24T10:00:00Z" : null };
  });
  route(/\/wall\/ticks/, () => TICKS);
  route(/\/views\/cards\/[^/]+\/tick$/, (c) => { if (c.method === "POST") { doneIds.add(decodeURIComponent(c.url.split("/views/cards/")[1]!.split("/")[0]!)); for (const p of PATHS) fixtures[p] = model("Loui"); return { ok: true }; } return undefined; });
  route(/week/, (c) => (c.method === "GET" ? model(new URL(c.url, "http://x").searchParams.get("kid") ?? "Loui") : undefined));
  fixtures["/wall/link"] = { active: state.active, mode: state.active ? "family" : null, createdAt: state.active ? "2026-11-24T10:00:00Z" : null };
  fixtures["/wall/ticks"] = TICKS;
  for (const p of PATHS) fixtures[p] = model("Loui");
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { h } = await import("preact");
  const mk = () => new MountCls(h(Shell as any, { me: "Dan", registry: buildRegistry(featureUis as Record<string, any>), layout: (o.vp ?? P1).layout, onUnauthorized: () => undefined, onLogout: () => undefined }));
  const m = mk();
  await m.settle();
  // HC-48: the week view is the top tab "Mijn week"; the wall link and tick log live in Meer > Wandscherm.
  if (o.section !== false && !o.wall) { await gotoTab(m, "Mijn week"); await m.settle(); return { m, state, mk }; }
  await gotoTab(m, "Meer");
  if (o.section === false) return { m, state, mk };
  const entry = buttons(m, /^Wandscherm/)[0];
  if (!entry) throw new Error("Meer has no section 'Wandscherm'");
  await m.click(entry);
  return { m, state, mk };
}
const buttons = (m: Mount, re: RegExp) => m.all((n) => (n.tag === "button" || n.props.role === "button" || n.props.role === "radio" || n.props.role === "tab") && re.test(visibleName(n) || String(n.props["aria-label"] ?? "")));
const exact = (m: Mount, name: string) => buttons(m, new RegExp(`^${name.replace(/[()]/g, "\\$&")}$`))[0];
const text = (m: Mount) => m.text().replace(/\s+/g, " ");

describe("HC-40 B: Meer menu", () => {
  it("c12: Meer lists 'Mijn week' and no longer 'Week van Loui', 'Week van Edial' or 'Wandscherm'", async () => {
    const { m } = await mountMeer({ section: false });
    expect(buttons(m, /^Wandscherm/).length, "Wandscherm").toBeGreaterThan(0);
    for (const gone of [/Week van Loui/i, /Week van Edial/i, /^Mijn week/i].map((r) => r)) expect(buttons(m, gone), String(gone)).toHaveLength(0);
  });
});

describe("HC-40 B: kid filter and week navigation", () => {
  it("c13: with no saved filter 'Allebei' is selected; 'Loui', 'Edial' and 'Allebei' are offered", async () => {
    const { m } = await mountMeer();
    for (const k of ["Loui", "Edial", "Allebei"]) expect(exact(m, k), k).toBeTruthy();
    expect(isSel(exact(m, "Allebei")!), "Allebei selected").toBe(true);
    expect(isSel(exact(m, "Loui")!)).toBe(false);
    expect(isSel(exact(m, "Edial")!)).toBe(false);
  });

  it("c13: ?kid=Edial preselects Edial", async () => {
    const { m } = await mountMeer({ search: "?kid=Edial" });
    expect(isSel(exact(m, "Edial")!), "Edial selected").toBe(true);
    expect(isSel(exact(m, "Allebei")!)).toBe(false);
  });

  it("c13: a chosen filter is saved on this device and restored after a reload (new mount)", async () => {
    const { m, mk } = await mountMeer();
    await m.click(exact(m, "Loui")!);
    expect(isSel(exact(m, "Loui")!), "Loui selected after the tap").toBe(true);
    const m2 = mk();
    await m2.settle();
    await gotoTab(m2, "Mijn week");
    await m2.settle();
    expect(isSel(exact(m2, "Loui")!), "Loui restored after reload").toBe(true);
  });

  it("c14: '<', 'Vandaag' and '>' are there and there is no date picker", async () => {
    const { m } = await mountMeer();
    expect(buttons(m, /^(<|‹|←|&lt;)$|Vorige week/i).length, "<").toBeGreaterThan(0);
    expect(buttons(m, /^Vandaag$/).length, "Vandaag").toBeGreaterThan(0);
    expect(buttons(m, /^(>|›|→|&gt;)$|Volgende week/i).length, ">").toBeGreaterThan(0);
    const pickers = m.all((n) => n.tag === "input" && /^(date|week)$/.test(String(n.props.type ?? "")));
    expect(pickers, "no date picker").toHaveLength(0);
  });
});

describe("HC-40 B / HC-63: tasks in the parent app (phone ticks, tablet and laptop read-only)", () => {
  const boxes = (m: Mount) => m.all((n) => (n.tag === "input" && n.props.type === "checkbox") || n.props.role === "checkbox" || n.props.role === "switch");
  it("c15 (amended HC-63, phone): ticking a task sends exactly one POST /views/cards/<id>/tick with done:true and the row shows checked", async () => {
    const { m } = await mountMeer();
    expect(text(m)).toMatch(/Mijn week/);
    const cbs = boxes(m).filter((n) => n.props.role === "checkbox");
    expect(cbs.length, "tick controls on the phone").toBeGreaterThan(0);
    const target = cbs[0]!;
    expect(String(target.props["aria-checked"]), "open before").toBe("false");
    await m.click(target);
    await m.settle();
    const ticks = net.calls.filter((c) => c.method === "POST" && /\/views\/cards\/[^/]+\/tick$/.test(c.url));
    expect(ticks, "exactly one tick call").toHaveLength(1);
    expect(ticks[0]!.url).toMatch(/\/views\/cards\/(t-Loui|t-Edial)\/tick$/);
    expect(ticks[0]!.body?.done, "done:true").toBe(true);
    expect(writes().length, "no other write").toBe(1);
    expect(boxes(m).some((n) => String(n.props["aria-checked"]) === "true"), "row shows checked").toBe(true);
  });

  for (const [label, vp] of [["tablet", T], ["laptop", L]] as const) {
    it(`c15 (${label}): tasks show done or open and nothing in the view ticks: no checkbox controls and no write call when everything is tapped`, async () => {
      const { m } = await mountMeer({ vp });
      expect(text(m)).toMatch(/Mijn week/);
      expect(boxes(m), "no tick controls").toHaveLength(0);
      const before = writes().length;
      for (const b of buttons(m, /spelling|oefenen|opdracht|klaar|tik/i)) await m.click(b);
      expect(writes().length, "no write").toBe(before);
      expect(net.calls.some((c) => c.method !== "GET" && /\/(wall\/cards|cards|views\/cards)\/[^/]+\/(done|tick)/.test(c.url))).toBe(false);
    });
  }
});

describe("HC-40 B: wall link and tick log on the same page", () => {
  it("c16: with no link 'Link maken' creates it (POST /wall/link), it is shown once with 'Link kopiëren', and the tick log heading is on this page", async () => {
    const { m } = await mountMeer({ wall: true });
    expect(text(m), "tick log on the same page").toContain("Laatste vinkjes op het wandscherm");
    const go = exact(m, "Link maken");
    expect(go, "Link maken").toBeTruthy();
    await m.click(go!);
    expect(writes().some((c) => c.method === "POST" && /\/wall\/link$/.test(c.url))).toBe(true);
    expect(text(m) + " " + m.all((n) => n.tag === "input").map((n) => String(n.props.value ?? "")).join(" ")).toContain("/wall#t=tok_fake_wall_link_0001");
    expect(exact(m, "Link kopiëren"), "Link kopiëren").toBeTruthy();
  });

  it("c16: with an active link 'Link intrekken' asks for confirmation and then revokes (DELETE /wall/link); 'Nieuwe link maken' is offered", async () => {
    const { m } = await mountMeer({ link: true, wall: true });
    expect(exact(m, "Nieuwe link maken"), "Nieuwe link maken").toBeTruthy();
    const revoke = exact(m, "Link intrekken");
    expect(revoke, "Link intrekken").toBeTruthy();
    await m.click(revoke!);
    expect(writes().some((c) => c.method === "DELETE"), "not before the confirmation").toBe(false);
    const confirm = buttons(m, /^(ja|intrekken|verwijderen|bevestig|link intrekken)/i).find((b) => b !== revoke) ?? buttons(m, /^(ja|intrekken|bevestig)/i)[0];
    expect(confirm, "a confirmation control").toBeTruthy();
    await m.click(confirm!);
    expect(writes().some((c) => c.method === "DELETE" && /\/wall\/link$/.test(c.url)), "DELETE /wall/link").toBe(true);
  });

  it("c16: the wall page tells a revoked link 'Deze link werkt niet meer' and the tick log shows the last 20 ticks (API)", async () => {
    const { m } = await mountMeer({ link: true, wall: true });
    expect(text(m), "the tick log lives on the Mijn week page").toContain("Laatste vinkjes op het wandscherm");
    const { wallSource, setup, task, wallTick, flat } = await import("./helpers");
    expect(flat(wallSource())).toContain("Deze link werkt niet meer");
    const s = await setup();
    const l = await s.link();
    await s.revoke();
    const r = await s.t.request(`/api/wall/week?kid=${s.k.loui}`, { headers: { authorization: `Bearer ${l.token}` } });
    expect([401, 403]).toContain(r.status);
    const id = await task(s, "Gelogd", "loui", "2026-12-03");
    const l2 = await s.link();
    expect((await wallTick(s, l2.token, id, true)).status).toBe(200);
    expect(JSON.stringify(await (await s.get("/api/app/wall/ticks")).json())).toContain("Gelogd");
  });
});

describe("HC-40 B: print button and removed pieces", () => {
  it("c17: 'Afdrukken (A4)' is one button/link to the print page for the chosen filter; 'Print beide' and 'Week afdrukken' are gone", async () => {
    const { m } = await mountMeer();
    const opened: string[] = [];
    vi.stubGlobal("open", (u: string) => { opened.push(String(u)); return null; });
    expect(buttons(m, /^Print beide|^Week afdrukken/i), "old print buttons").toHaveLength(0);
    const els = m.all((n) => (n.tag === "button" || n.tag === "a") && /^Afdrukken \(A4\)$/.test(visibleName(n)));
    expect(els, "exactly one Afdrukken (A4)").toHaveLength(1);
    const href = String(els[0]!.props.href ?? "");
    if (!href) await m.click(els[0]!);
    const url = href || opened[0] || "";
    expect(url, "points to the print route").toMatch(/\/api\/app\/my-week\/print\?/);
    expect(url).toMatch(/kid=both/);
    expect(url).toMatch(/week=\d{4}-\d{2}-\d{2}/);
  });

  it("c20: no 'Binnenkort' block, no 'Schema' button and no week date picker in the view; the Schema section of Meer (top tab) still opens", async () => {
    const { m } = await mountMeer();
    expect(text(m)).not.toContain("Binnenkort");
    expect(buttons(m, /^Schema/), "Schema shortcut").toHaveLength(0);
    expect(m.all((n) => n.tag === "input" && /^(date|week)$/.test(String(n.props.type ?? ""))), "date picker").toHaveLength(0);
    expect(text(m)).toContain("Mijn week");
    await gotoTab(m, "Schema");
    expect(text(m)).toMatch(/Schema/);
  });
});
