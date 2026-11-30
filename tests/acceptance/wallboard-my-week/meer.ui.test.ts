// HC-37 c14: Meer > Wandscherm still creates and revokes the link, without the family/Loui choice. Same approach as
// mobile-ux-act-paths/kidweek.ui.test.ts (real Shell through the test renderer, section found by its visible name).
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, fixtures, gotoTab, installEnv, loadAll, route, visibleName, writes, Mount as MountCls, type Mount } from "../mobile-ux-act-paths/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

async function mountMeer(wall: { active: boolean } = { active: false }) {
  installEnv(P1); loadAll();
  const state = { ...wall };
  route(/\/wall\/link$/, (c) => {
    if (c.method === "POST") { state.active = true; return { id: "w1", token: "tok_fake_wall_link_0001", url: "/wall#t=tok_fake_wall_link_0001", mode: "loui" }; }
    if (c.method === "DELETE") { state.active = false; return { ok: true }; }
    return { active: state.active, mode: state.active ? "loui" : null, createdAt: state.active ? "2026-11-24T10:00:00Z" : null };
  });
  fixtures["/wall/link"] = { active: state.active, mode: state.active ? "loui" : null, createdAt: state.active ? "2026-11-24T10:00:00Z" : null };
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
  return { m, state };
}
const buttons = (m: Mount, re: RegExp) => m.all((n) => (n.tag === "button" || n.props.role === "button") && re.test(visibleName(n)));
const CHOICE = /Hele gezin|Alleen Loui/i;

describe("HC-37 c14: Meer > Wandscherm", () => {
  it("c14: with no link there is no 'Hele gezin' / 'Alleen Loui' choice, and one control creates the link (POST /wall/link)", async () => {
    const { m } = await mountMeer();
    expect(m.text()).not.toMatch(CHOICE);
    const go = buttons(m, /(maak|aanmaken|nieuwe link|genereer|toevoegen|link maken|wandscherm)/i)[0];
    expect(go, "a control to create the link").toBeTruthy();
    await m.click(go!);
    expect(writes().some((c) => c.method === "POST" && /\/wall\/link$/.test(c.url)), "POST /wall/link").toBe(true);
    expect(m.text() + " " + m.all((n) => n.tag === "input").map((n) => String(n.props.value ?? "")).join(" "), "the link is shown").toContain("/wall#t=tok_fake_wall_link_0001");
    expect(m.text()).not.toMatch(CHOICE);
  });

  it("c14: with an active link Meer offers to revoke it (DELETE /wall/link) and shows no family/Loui scope", async () => {
    const { m } = await mountMeer({ active: true });
    expect(m.text()).not.toMatch(CHOICE);
    const revoke = buttons(m, /(intrek|revoke|stop|verwijder|uitschakel|ongeldig)/i)[0];
    expect(revoke, "a control to revoke the link").toBeTruthy();
    await m.click(revoke!);
    const confirm = buttons(m, /^(ja|intrekken|verwijderen|bevestig)/i)[0];
    if (confirm && !writes().some((c) => c.method === "DELETE")) await m.click(confirm);
    expect(writes().some((c) => c.method === "DELETE" && /\/wall\/link$/.test(c.url)), "DELETE /wall/link").toBe(true);
  });
});
