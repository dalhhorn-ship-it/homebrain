// Shared by the HC-35 slice 3 tests: store a brief through the real automation endpoint (uitjes-ideas helpers), feed the real GET JSON back
// as the /uitjes poll fixture, mount the Shell (laptop) and open the "Things to do" top tab. Callers must vi.mock preact/hooks and usePoll
// exactly like the other ipad-kanban based suites.
import { expect, vi } from "vitest";
import { calls, fixtures, stubFetch, type Mount, type N } from "../ipad-kanban-layout/harness";
import { load } from "../ipad-kanban-layout/data";
import { setup } from "../uitjes-ideas/helpers";
import { gotoTop, html, mountShell, outsideTabBar } from "./helpers";

export const OPTIONS = {
  me: "Dan", today: "2026-11-25",
  kids: [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }],
  projects: [{ id: "p1", name: "Kamp" }],
  types: [
    { id: "toets", label: "Toets", level: "cockpit" }, { id: "verjaardag", label: "Verjaardag", level: "family" },
    { id: "uitje", label: "Uitje", level: "family" }, { id: "anders", label: "Anders", level: "cockpit" },
  ],
};

export async function things(text: string | null, opts: { layout?: "laptop" | "tablet" } = {}) {
  const s = await setup("2026-11-25T10:00:00+01:00");
  if (text !== null) expect((await s.post(text)).status).toBeLessThan(300);
  const g = await s.get();
  stubFetch();
  load();
  fixtures["/uitjes"] = g.json;
  fixtures["/plan/options"] = OPTIONS;
  fixtures["/plan/drafts"] = { drafts: [] };
  vi.stubGlobal("fetch", async (url: string, init?: any) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url: String(url), body: init?.body ? JSON.parse(init.body) : undefined });
    if (method === "GET" && String(url).includes("/uitjes")) return { ok: g.status < 400, status: g.status, json: async () => g.json, text: async () => g.raw };
    if (method !== "GET" && String(url).includes("/plan")) return { ok: true, status: 201, json: async () => ({ dateId: "d1", cardIds: [] }) };
    if (String(url).includes("/plan/template")) return { ok: true, status: 200, json: async () => ({ cards: [] }) };
    return { ok: true, status: 200, json: async () => ({}) };
  });
  const m = await mountShell(opts.layout ?? "laptop");
  await gotoTop(m, "Things to do");
  return { m, s, html: () => html(m.tree) };
}

/** Smallest list item / article of the markup that holds `needle` (a card). */
export function cardHtml(h: string, needle: string): string | undefined {
  const blocks = [...h.matchAll(/<(li|article)(\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map((x) => x[3]).filter((x) => x.includes(needle));
  return blocks.sort((a, b) => a.length - b.length)[0];
}

/** The "+ Agenda" button that belongs to the card of `needle`: the one whose nearest ancestor holding any title holds only this one. */
export function agendaButton(m: Mount, needle: string, titles: string[]): N | undefined {
  const text = (n: N | string): string => (typeof n === "string" ? n : n.kids.map(text).join(" "));
  const btns = outsideTabBar(m).filter((b) => /^\+ Agenda$/.test(m.text([b])));
  const chainTo = (target: N): N[] | null => {
    const walk = (xs: (N | string)[], acc: N[]): N[] | null => {
      for (const x of xs) { if (typeof x === "string") continue; if (x === target) return [...acc, x]; const r = walk(x.kids, [...acc, x]); if (r) return r; }
      return null;
    };
    return walk(m.tree, []);
  };
  return btns.find((b) => {
    const chain = chainTo(b) ?? [];
    for (const anc of [...chain].reverse()) {
      const t = text(anc);
      const hit = titles.filter((x) => t.includes(x));
      if (hit.length) return hit.length === 1 && hit[0] === needle;
    }
    return false;
  });
}
