// HC-31 criteria 1-5, 9, 10 (PRD uitjes-ideas): Meer -> Uitjes through the Shell with the real feature registry. The brief is stored
// through the real automation endpoint and the real GET JSON is fed back as the poll fixture for /uitjes (and the fetch stub).
// The test renderer has no DOM: the vnode tree is serialised to HTML (dangerouslySetInnerHTML included) and checked as markup.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures, stubFetch, type Mount, type N } from "../ipad-kanban-layout/harness";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { BRIEF, setup } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string) => esc(s).replace(/"/g, "&quot;");
const VOID = new Set(["br", "hr", "img", "input"]);
function html(x: N | string | (N | string)[]): string {
  if (Array.isArray(x)) return x.map(html).join("");
  if (typeof x === "string") return esc(x);
  const attrs = Object.entries(x.props)
    .filter(([k, v]) => !["children", "key", "ref", "style", "dangerouslySetInnerHTML"].includes(k) && typeof v !== "function" && v != null && v !== false && typeof v !== "object")
    .map(([k, v]) => ` ${k === "className" ? "class" : k}${v === true ? "" : `="${escAttr(String(v))}"`}`).join("");
  const inner = x.props.dangerouslySetInnerHTML?.__html ?? html(x.kids);
  return VOID.has(x.tag) ? `<${x.tag}${attrs}>` : `<${x.tag}${attrs}>${inner}</${x.tag}>`;
}
const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, "&");
const textOfHtml = (h: string) => decode(h.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const tags = (h: string, tag: string) => [...h.matchAll(new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => ({ attrs: m[1] ?? "", inner: m[2] }));
const attr = (attrs: string, name: string) => { const m = attrs.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? decode(m[1]) : undefined; };

/** Store `text` (or nothing), open the Things to do tab and return the section's markup. */
async function screen(text: string | null, now?: string) {
  const s = await setup(now);
  if (text !== null) expect((await s.post(text)).status).toBeLessThan(300);
  const g = await s.get();
  for (const k of Object.keys(fixtures)) delete fixtures[k];
  fixtures["/uitjes"] = g.json;
  const fetchStub = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: any) => String(url).includes("/uitjes") ? { ok: g.status < 400, status: g.status, json: async () => g.json, text: async () => g.raw } : fetchStub(url, init));
  const { featureUis } = await import("../../../src/generated/features.ui");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { h } = await import("preact");
  const { Shell } = await import("../../../src/ui/App");
  const { Mount } = await import("../ipad-kanban-layout/harness");
  const m: Mount = new Mount(h(Shell as any, { me: "Dan", registry: buildRegistry(featureUis), layout: "laptop", onUnauthorized: () => undefined, onLogout: () => undefined }));
  // HC-35 c14: Uitjes is the top tab "Things to do" now, no longer an entry under Meer
  await goto(m, "Things to do");
  await m.settle();
  return html(m.tree);
}

describe("HC-31 Meer -> Uitjes rendering" /* now the Things to do tab, HC-35 c14 */, () => {
  it("c1: ## Weather, a numbered list and a bullet list render as h2, ol/li and ul/li with the text in order", async () => {
    const h = await screen(BRIEF);
    expect(textOfHtml(tags(h, "h2").map((x) => x.inner).join(" "))).toContain("Weather");
    // (test id kept; the title says ol/li, the rule is now cards.) Revised by HC-35 c9/c10 (docs/specs/top-tabs-schema-nieuws-things.md): list items (bullet or numbered) now render as idea cards,
    // not as ol/ul/li. Each item shows as its own card holding its text, with a "Bron" link when it has an http/https link, else "geen link".
    const card = (needle: string) => [...h.matchAll(/<(li|article)(\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map((x) => x[3]).filter((x) => x.includes(needle)).sort((a, b) => a.length - b.length)[0];
    const titles = ["Zoo Example", "Museum Sample", "Pancake Boat", "Indoor pool", "Library story hour", "Movie"];
    const cards = titles.map((x) => card(x));
    titles.forEach((x, i) => expect(cards[i], `a card for "${x}"`).toBeTruthy());
    expect(new Set(cards).size, "one card per item").toBe(titles.length);
    const plain = textOfHtml(h);
    const at = titles.map((x) => plain.indexOf(x));
    expect(at, "items in brief order").toEqual([...at].sort((a, b) => a - b));
    for (const i of [0, 1, 2, 3]) expect(textOfHtml(tags(cards[i]!, "a").map((x) => x.inner).join(" ")), `"${titles[i]}" shows a Bron link`).toContain("Bron");
    expect(textOfHtml(cards[4]!), "an item without a link shows geen link").toMatch(/geen link/i);
    const t = textOfHtml(h);
    expect(t.indexOf("Weather")).toBeLessThan(t.indexOf("Top 3 picks"));
    expect(t.indexOf("Top 3 picks")).toBeLessThan(t.indexOf("Rain backup"));
    expect(tags(h, "h2").length).toBeGreaterThanOrEqual(3);
  });

  it("c2: **bold** is a strong; every [label](https://..) is an anchor with that href, target _blank, rel noopener noreferrer", async () => {
    const h = await screen(BRIEF);
    expect(tags(h, "strong").map((x) => textOfHtml(x.inner))).toContain("Zoo Example");
    const a = tags(h, "a").filter((x) => attr(x.attrs, "href")?.startsWith("http"));
    const byLabel = (l: string) => a.find((x) => textOfHtml(x.inner) === l)!;
    const expected: Record<string, string> = { Tickets: "https://example.com/x", Info: "https://museum.example.org/visit?a=1&b=2", Pool: "https://pool.example.com/", Cinema: "https://cinema.example.com/film" };
    for (const [label, href] of Object.entries(expected)) {
      const x = byLabel(label);
      expect(x, `anchor ${label}`).toBeTruthy();
      expect(attr(x.attrs, "href")).toBe(href);
      expect(attr(x.attrs, "target")).toBe("_blank");
      expect((attr(x.attrs, "rel") ?? "").split(/\s+/).sort()).toEqual(["noopener", "noreferrer"]);
    }
  });

  it("c2: a link to a non-https http URL still becomes a safe anchor (http is allowed)", async () => {
    const h = await screen(BRIEF);
    const x = tags(h, "a").find((a) => textOfHtml(a.inner) === "Menu")!;
    expect(attr(x.attrs, "href")).toBe("http://pancakes.example.net/menu");
    expect(attr(x.attrs, "target")).toBe("_blank");
    expect(attr(x.attrs, "rel")).toMatch(/noopener/); expect(attr(x.attrs, "rel")).toMatch(/noreferrer/);
  });

  it("c3: Drive-style escapes show as plain characters, no stray backslashes, no bold or italic", async () => {
    const h = await screen("## Escapes\n\n\\# 1 first\n\nsnake\\_case name\n\n\\*not bold\\* here\n");
    const t = textOfHtml(h);
    expect(t).toContain("# 1 first"); expect(t).toContain("snake_case name"); expect(t).toContain("*not bold* here");
    expect(t).not.toContain("\\");
    expect(tags(h, "strong")).toHaveLength(0); expect(tags(h, "em")).toHaveLength(0); expect(tags(h, "i")).toHaveLength(0); expect(tags(h, "b")).toHaveLength(0);
    expect(tags(h, "h1")).toHaveLength(0);
  });

  it("c4: javascript:, data:, ftp: and scheme-less links create no anchor and the text is shown", async () => {
    const h = await screen("## Links\n\nBad [x](javascript:alert(1)) and [y](data:text/html,hello) and [z](example.com/page) and [w](ftp://files.example.com/a) end.\n");
    for (const l of ["z", "w"]) expect(textOfHtml(h)).toMatch(new RegExp(`\\b${l}\\b`));
    expect(tags(h, "a").filter((x) => /javascript:|data:/i.test(attr(x.attrs, "href") ?? ""))).toHaveLength(0);
    expect(tags(h, "a")).toHaveLength(0);
    expect(textOfHtml(h)).toMatch(/\bx\b/); expect(textOfHtml(h)).toMatch(/\by\b/);
    expect(h).not.toMatch(/href="\s*javascript/i);
  });

  it("c5: raw HTML, img and image syntax are escaped text; no script or img elements", async () => {
    const h = await screen("## Raw\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(2)>\n\n![i](https://a.example/b.png)\n");
    expect(h).not.toMatch(/<script/i); expect(h).not.toMatch(/<img/i); expect(h).not.toMatch(/<[^>]*onerror=/i);
    const t = textOfHtml(h);
    expect(t).toContain("<script>alert(1)</script>");
    expect(t).toContain("<img src=x onerror=alert(2)>");
    expect(t).toContain("b.png");
  });

  it("c9: with an 'Updated 28 Nov 2026' line the header reads 'Bijgewerkt: Updated 28 Nov 2026'", async () => {
    const t = textOfHtml(await screen(BRIEF));
    expect(t).toContain("Bijgewerkt: Updated 28 Nov 2026");
  });

  it("c9: without an Updated line the header shows 'Bijgewerkt:' with the fetch time (a date or time, not an Updated line)", async () => {
    const t = textOfHtml(await screen("## Weather\n\nSunny.\n", "2026-12-02T10:00:00+01:00"));
    expect(t).toMatch(/Bijgewerkt:\s*\S/);
    const after = t.slice(t.indexOf("Bijgewerkt:") + 11, t.indexOf("Bijgewerkt:") + 60);
    expect(after).toMatch(/2026|dec|10[:.]00|\b0?2\b/i);
    expect(after).not.toMatch(/undefined|null|Invalid/i);
  });

  it("c10: with no brief stored a friendly Dutch empty state shows, no Bijgewerkt and no broken values", async () => {
    const t = textOfHtml(await screen(null));
    expect(t).toMatch(/\b(nog|geen)\b/i);
    expect(t).not.toMatch(/undefined|null|NaN|Invalid/i);
    expect(t).not.toContain("Bijgewerkt:");
  });
});
