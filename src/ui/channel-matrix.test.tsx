// HC-38: the matrix through the tiny vnode renderer (hooks stubbed by the shared harness); fetch is stubbed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Mount, type N } from "../../tests/acceptance/ipad-kanban-layout/harness";

vi.mock("preact/hooks", async () => (await import("../../tests/acceptance/ipad-kanban-layout/harness")).hooksMock);

// usePoll is replaced by a fixture (the harness hooks have no effects): the screen reads GET /settings/channels through it.
let served: unknown = null;
let reloads = 0;
vi.mock("./api", async (orig) => ({ ...(await orig<any>()), usePoll: () => ({ data: served, error: null, reload: async () => { reloads++; } }) }));

import { ChannelMatrix, auditLine, type Matrix } from "./channel-matrix";
import { forgetSession } from "./api";

const CH = [{ id: "agenda", label: "Agenda + uitnodiging" }, { id: "wandscherm", label: "Wandscherm" }, { id: "weekmail", label: "Weekmail" }];
const mk = (id: string, label: string, group: string, agenda: boolean): Matrix["rows"][number] => ({
  id, label, group,
  cells: { agenda: { applicable: agenda, value: agenda, default: agenda }, wandscherm: { applicable: true, value: true, default: true }, weekmail: { applicable: true, value: false, default: true } },
});
const matrix = (): Matrix => ({ channels: CH, rows: [mk("test", "Toetsen", "date", true), mk("taak", "Taken", "card", false)], audit: [{ at: "2026-11-30T10:00:00.000Z", by: "Dan", action: "set", row: "test", channel: "weekmail", old: true, new: false }] });

let calls: { method: string; url: string; body: any }[] = [];
let failPut = false;
beforeEach(() => {
  calls = []; failPut = false; forgetSession(); served = matrix(); reloads = 0;
  vi.stubGlobal("fetch", async (url: string, init: any = {}) => {
    calls.push({ method: init.method ?? "GET", url: String(url), body: init.body ? JSON.parse(init.body) : undefined });
    if (failPut && init.method) return { ok: false, status: 500, type: "basic", headers: { get: () => null }, json: async () => ({ message: "x" }) };
    return { ok: true, status: 200, type: "basic", headers: { get: () => null }, json: async () => matrix() };
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

let notes: string[] = [];
async function mount(): Promise<Mount> { notes = []; const m = new Mount(<ChannelMatrix onNotice={(t) => { notes.push(t); return () => undefined; }} />); await m.settle(); return m; }
const switches = (m: Mount) => m.all((n) => n.props.role === "switch" && n.props.disabled !== true);

describe("ChannelMatrix", () => {
  it("tolerates a response without audit and shows the empty log note", async () => {
    const { audit: _a, ...noAudit } = matrix();
    served = noAudit;
    const m = await mount();
    expect(m.text()).toContain("Nog geen wijzigingen.");
  });

  it("a write answered with something that is not a matrix keeps the switch where the user put it and the screen alive", async () => {
    const m = await mount();
    vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, type: "basic", headers: { get: () => null }, json: async () => ({ ok: true }) }));
    const sw = switches(m).find((n) => n.props["aria-label"] === "Toetsen in Wandscherm")!;
    await m.fire(sw, "onClick", {});
    expect(switches(m).find((n) => n.props["aria-label"] === "Toetsen in Wandscherm")!.props["aria-checked"]).toBe(false);
  });

  it("one switch per applicable cell, named '<rij> in <kanaal>', aria-checked, dash for not-applicable cells", async () => {
    const m = await mount();
    const names = switches(m).map((n) => n.props["aria-label"]);
    expect(names).toEqual(["Toetsen in Agenda + uitnodiging", "Toetsen in Wandscherm", "Toetsen in Weekmail", "Taken in Wandscherm", "Taken in Weekmail"]);
    expect(switches(m).map((n) => n.props["aria-checked"])).toEqual([true, true, false, true, false]);
    const na = m.all((n) => n.tag === "button" && n.props.disabled === true);
    expect(na).toHaveLength(1);
    expect(m.text(na)).toBe("–");
    expect(na[0]!.props.role).toBe("switch");
    expect(String(na[0]!.props["aria-checked"])).toBe("false");
    expect(String(na[0]!.props["aria-disabled"])).toBe("true");
    expect(na[0]!.props["aria-label"]).toBe("niet van toepassing");
    expect(m.text()).toContain("Kies welke gegevens van de kinderen de app verlaten.");
    expect(m.text()).toContain("Bestaande uitnodigingen blijven staan");
  });
  it("a toggle saves at once; the log is shown under the matrix", async () => {
    const m = await mount();
    await m.click(switches(m)[2] as N);
    expect(calls.at(-1)).toMatchObject({ method: "PUT", url: "/api/app/settings/channels", body: { row: "test", channel: "weekmail", enabled: true } });
    expect(notes).toEqual(["Opgeslagen."]); // HC-62: the one confirmation is the shell toast, no inline line
    expect(m.text()).not.toContain("Opgeslagen.");
    expect(m.text()).toContain("Dan: Toetsen in Weekmail: aan \u2192 uit");
  });
  it("a failed save reverts the switch and says so", async () => {
    const m = await mount();
    failPut = true;
    await m.click(switches(m)[2] as N);
    expect(switches(m)[2]!.props["aria-checked"]).toBe(false);
    expect(notes).toEqual(["Opslaan lukte niet. Probeer het opnieuw."]);
  });
  it("a failed first toggle rolls back only its own cell, not a second one that overlapped", async () => {
    const m = await mount();
    vi.stubGlobal("fetch", async (_u: string, init: any = {}) => {
      const first = JSON.parse(init.body).channel === "wandscherm";
      await new Promise((r) => setTimeout(r, first ? 5 : 0));
      return first ? { ok: false, status: 500, type: "basic", headers: { get: () => null }, json: async () => ({}) } : { ok: true, status: 200, type: "basic", headers: { get: () => null }, json: async () => { const x = matrix(); x.rows[1]!.cells.weekmail!.value = true; return x; } };
    });
    const by = (label: string) => switches(m).find((x) => x.props["aria-label"] === label)!;
    const first = m.click(by("Toetsen in Wandscherm"));
    const second = m.click(by("Taken in Weekmail"));
    await Promise.all([first, second]); await new Promise((r) => setTimeout(r, 20)); await m.settle();
    expect(by("Toetsen in Wandscherm").props["aria-checked"]).toBe(true); // rolled back
    expect(by("Taken in Weekmail").props["aria-checked"]).toBe(true); // second toggle kept
  });
  it("Standaard herstellen asks first, then posts once", async () => {
    const m = await mount();
    await m.click(m.button("Standaard herstellen")!);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
    await m.click(m.button("Annuleren")!);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
    await m.click(m.button("Standaard herstellen")!);
    await m.click(m.button("Ja, herstel")!);
    expect(calls.filter((c) => c.method === "POST").map((c) => c.url)).toEqual(["/api/app/settings/channels/restore"]);
  });
  it("formats a restore entry", () => {
    expect(auditLine({ at: "2026-11-30T10:00:00.000Z", by: "Partner", action: "restore", row: null, channel: null, old: null, new: null }, matrix())).toContain("Partner: alles op standaard gezet");
  });
});
