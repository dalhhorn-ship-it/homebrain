// HC-23 criterion 8 (PRD calendar-kind-settings): Meer -> Instellingen -> Agenda through the Shell (tiny vnode renderer, frozen Date).
// Data and saves go to a real test app (fetch is routed to it), so the response shape is the API's own and persistence is the real one.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures, stubFetch, textOf, type Mount, type N } from "../ipad-kanban-layout/harness";
import { load } from "../ipad-kanban-layout/data";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { ALL_KINDS, DEFAULT_ON, setup, type S } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

const LABELS = [/toets/i, /studiedag/i, /vakantie/i, /verjaardag/i, /afspraak|afspraken/i, /deadline/i, /overig/i];
let s: S;
beforeEach(async () => {
  stubFetch(); // freezes Date
  s = await setup("2026-11-25T09:00:00+01:00");
  // route the UI's fetch to the real app, as parent A
  vi.stubGlobal("fetch", async (url: string, init: any = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, "");
    const res = await s.t.request(path, { ...init, headers: { ...s.hdr(s.cookieA), ...(init.headers ?? {}) } });
    return { ok: res.ok, status: res.status, json: () => res.json() };
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

async function agenda(): Promise<Mount> {
  fixtures["/settings/calendars"] = await (await s.get(s.cookieA)).json();
  load();
  const m = await mountShell();
  await goto(m, "Meer");
  await m.click(m.button(/^Instellingen/)!);
  const a = m.button(/^Agenda/);
  if (a) await m.click(a);
  return m;
}
const boxes = (m: Mount) => m.all((n) => n.tag === "input" && n.props.type === "checkbox");
const labelOf = (m: Mount, cb: N) => {
  const l = m.all((n) => n.tag === "label" && m.flat(n.kids).includes(cb))[0];
  return (l ? textOf(l) : "") + " " + String(cb.props["aria-label"] ?? "");
};
const blockOf = (m: Mount, name: RegExp, cbs: N[]) => {
  const cands = m.all((n) => name.test(textOf(n)) && cbs.filter((c) => m.flat(n.kids).includes(c)).length === 7);
  return cands[cands.length - 1];
};
const toggle = async (m: Mount, cb: N, checked: boolean) => {
  const h = ["onChange", "onInput", "onClick"].find((p) => typeof cb.props[p] === "function")!;
  await m.fire(cb, h, { checked });
};

describe("HC-23 Instellingen -> Agenda", () => {
  it("c8: three calendar blocks with seven labelled checkboxes each, reflecting stored state; no task/practise box", async () => {
    await s.put(s.cookieA, "family", "test", true);
    await s.put(s.cookieA, "dan", "holiday", false);
    const m = await agenda();
    const cbs = boxes(m);
    expect(cbs).toHaveLength(21);
    const blocks = [/Gezin/, /Dan/, /Partner/].map((r) => blockOf(m, r, cbs));
    expect(blocks.every(Boolean)).toBe(true);
    const inBlock = (b: N | undefined) => cbs.filter((c) => m.flat(b!.kids).includes(c));
    for (const b of blocks) {
      const mine = inBlock(b);
      expect(mine).toHaveLength(7);
      for (const re of LABELS) expect(mine.filter((c) => re.test(labelOf(m, c))), String(re)).toHaveLength(1);
    }
    const state = (b: N | undefined, re: RegExp) => !!inBlock(b).find((c) => re.test(labelOf(m, c)))!.props.checked;
    expect(state(blocks[0], /toets/i)).toBe(true);
    expect(state(blocks[0], /studiedag/i)).toBe(true);
    expect(state(blocks[0], /deadline/i)).toBe(false);
    expect(state(blocks[1], /vakantie/i)).toBe(false);
    expect(state(blocks[2], /vakantie/i)).toBe(true);
    expect(state(blocks[2], /toets/i)).toBe(false);
    expect(m.text()).not.toMatch(/\btaken?\b.*\boefen|oefenkaart/i);
    void ALL_KINDS; void DEFAULT_ON;
  });

  it("c8: toggling a box saves it, shows a confirmation, and the choice is still there after a reload", async () => {
    let m = await agenda();
    let cbs = boxes(m);
    const gezin = blockOf(m, /Gezin/, cbs)!;
    const toets = cbs.find((c) => m.flat(gezin.kids).includes(c) && /toets/i.test(labelOf(m, c)))!;
    expect(!!toets.props.checked).toBe(false);
    await toggle(m, toets, true);
    expect(m.text()).toMatch(/opgeslagen|bewaard/i);
    expect(s.on(await s.settings(), "family", "test")).toBe(true);
    m = await agenda(); // reload: fresh mount, fresh fetch from the stored state
    cbs = boxes(m);
    const g2 = blockOf(m, /Gezin/, cbs)!;
    const t2 = cbs.find((c) => m.flat(g2.kids).includes(c) && /toets/i.test(labelOf(m, c)))!;
    expect(!!t2.props.checked).toBe(true);
  });
});
