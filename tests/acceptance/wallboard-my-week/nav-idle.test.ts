// HC-37 slice 4 (PRD wallboard-my-week c11, c12): week navigation, idle return, touch size. The page is checked in its shipped source and
// stylesheet (no browser here: idle timer and 44px are approximated, a real iPad check stays manual); week data through the wall adapter.
import { describe, expect, it } from "vitest";
import { date, flat, setup, task, wallSource, wallTick, wallWeek } from "./helpers";

describe("HC-37 slice 4: navigation", () => {
  it("c12: '<', ' Vandaag' and '>' move the shown week: another day gives another week number and other blocks", async () => {
    const s = await setup();
    await date(s, "Toets deze week", "2026-12-03", "test", { kidId: s.k.loui });
    await date(s, "Toets volgende week", "2026-12-09", "test", { kidId: s.k.loui });
    const t = (await s.link()).token;
    const cur = await wallWeek(s, t, { kid: "Loui" });
    const next = await wallWeek(s, t, { kid: "Loui", week: "2026-12-09" });
    expect(flat(cur.all)).toMatch(/\b49\b/);
    expect(flat(next.all)).toMatch(/\b50\b/);
    expect(flat(cur.all)).toContain("Toets deze week");
    expect(flat(cur.all)).not.toContain("Toets volgende week");
    expect(flat(next.all)).toContain("Toets volgende week");
    expect(flat(next.all)).not.toContain("Toets deze week");
  });

  it("c12: the page has the controls '<', 'Vandaag' and '>' as buttons", () => {
    const src = flat(wallSource());
    expect(src).toMatch(/<button[^>]*>\s*(<|&lt;|‹|‹)\s*<\/button>|textContent\s*=\s*["'](<|‹)["']|["'](&lt;|<|‹)["']/);
    expect(src).toMatch(/<button[^>]*>\s*Vandaag\s*<\/button>|["']Vandaag["']/);
    expect(src).toMatch(/<button[^>]*>\s*(>|&gt;|›)\s*<\/button>|textContent\s*=\s*["'](>|›)["']|["'](&gt;|>|›)["']/);
  });

  it("c12: every control is at least 44px: the stylesheet sets min-height/min-width (or height/width) of 44px or more on buttons", () => {
    const src = wallSource();
    const css = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n") + "\n" + src;
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /button|\.btn|\.tile|input|\[role/.test(m[1]!));
    const sizes = rules.flatMap((m) => [...m[2]!.matchAll(/(?:min-)?(?:height|width)\s*:\s*(\d+(?:\.\d+)?)px/g)].map((x) => Number(x[1])));
    expect(sizes.length, "buttons carry a pixel size").toBeGreaterThan(0);
    expect(Math.min(...sizes), "smallest pixel size on a control").toBeGreaterThanOrEqual(44);
  });

  it("c12: the page does not scroll as a whole at 1024x768; columns scroll instead (stylesheet)", () => {
    const css = wallSource();
    expect(css).toMatch(/overflow(-y)?\s*:\s*(auto|scroll)/);
    expect(css).toMatch(/(html|body)[^{]*\{[^}]*overflow\s*:\s*hidden|height\s*:\s*100(d?vh|%)/);
  });
});

describe("HC-37 slice 4: idle return and refresh", () => {
  it("c11: the page returns to the current week and the saved kid after 5 minutes without touch", () => {
    const src = wallSource();
    expect(src, "a 5 minute idle timeout").toMatch(/300000|5\s*\*\s*60\s*\*\s*1000|5\s*\*\s*60000|300\s*\*\s*1000/);
    expect(src, "touch or pointer activity resets it").toMatch(/touchstart|pointerdown|click/);
    expect(src, "the saved kid is read from the device").toMatch(/localStorage/);
    expect(src).toMatch(/setTimeout|setInterval/);
  });

  it("c11: the data refresh keeps the existing 'refresh' query override and a 5 minute default", () => {
    const src = wallSource();
    expect(src).toContain("Mijn week");
    expect(src).toMatch(/get\(["']refresh["']\)/);
    expect(src).toMatch(/5\s*\*\s*60\s*\*\s*1000|300000/);
  });

  it("c11: a tick is followed by a refresh: the next week read shows the new state, and the page refreshes after a tick (source)", async () => {
    const s = await setup();
    const id = await task(s, "Na tick verversen", "loui", "2026-12-03");
    const t = (await s.link()).token;
    expect((await wallTick(s, t, id, true)).status).toBeLessThan(300);
    expect(flat((await wallWeek(s, t, { kid: "Loui" })).all)).toMatch(/1\s*\/\s*1\s*klaar/);
    expect(wallSource()).toMatch(/fetch/);
  });
});
