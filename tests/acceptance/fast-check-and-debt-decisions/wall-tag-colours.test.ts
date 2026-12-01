// HC-43 (PRD fast-check-and-debt-decisions c11): Verjaardag, Deadline and Overig wall tags each have their own colour rule in public/wall.css,
// distinct from the default border, with text contrast >= 4.5:1. Existing tags are styled as `.block.t-<Tag>` (wall.js emits class "block t-<tag>").
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const css = (f: string) => fs.readFileSync(path.join(root, "public", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = (src: string) => [...src.matchAll(/([^{}@][^{}]*)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), decl: Object.fromEntries(m[2]!.split(";").map((d) => d.split(/:(.*)/s).map((x) => x?.trim())).filter((p) => p[0] && p[1]).map((p) => [p[0]!, p[1]!])) as Record<string, string> }));

/** Wall theme is night (public/wall.html data-theme="night"): tokens come from the :root / night block. */
function tokens(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rules(css("tokens.css"))) if (/^:root(\s*,|$)/.test(r.sel) || /data-theme="night"/.test(r.sel)) for (const [k, v] of Object.entries(r.decl)) if (k.startsWith("--")) out[k] = v;
  return out;
}
function resolve(v: string, t: Record<string, string>): string {
  const m = /^var\((--[\w-]+)(?:\s*,\s*(.+))?\)$/.exec(v.trim());
  if (!m) return v.trim();
  const r = t[m[1]!] ?? m[2];
  if (!r) throw new Error(`unresolved token ${m[1]}`);
  return resolve(r, t);
}
function rgb(c: string): [number, number, number] {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
  if (!m) throw new Error(`colour ${c} is not a hex colour or token`);
  const h = m[1]!.length === 3 ? m[1]!.split("").map((x) => x + x).join("") : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
const lum = (c: string) => { const [r, g, b] = rgb(c).map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

const TAGS = ["Verjaardag", "Deadline", "Overig"];
const wall = () => rules(css("wall.css"));
const forTag = (tag: string) => wall().filter((r) => new RegExp(`(^|[^\\w-])t-${tag}\\b|\\b${tag}\\b`, "i").test(r.sel));
const borderOf = (tag: string, t: Record<string, string>) => {
  const vals = forTag(tag).flatMap((r) => ["border-left-color", "border-color"].filter((k) => r.decl[k]).map((k) => resolve(r.decl[k]!, t).toLowerCase()));
  return vals[vals.length - 1];
};

describe("HC-42 wall tag colours", () => {
  it("c11: each of Verjaardag, Deadline and Overig has its own rule in wall.css with a border colour distinct from the default and from each other", () => {
    const t = tokens();
    const def = resolve("var(--line-strong)", t).toLowerCase();
    const seen = new Set<string>();
    for (const tag of TAGS) {
      expect(forTag(tag).length, `a wall.css rule for ${tag}`).toBeGreaterThan(0);
      const b = borderOf(tag, t);
      expect(b, `${tag}: a border colour in its rule`).toBeTruthy();
      expect(b, `${tag}: distinct from the default border`).not.toBe(def);
      expect(seen.has(b!), `${tag}: own colour`).toBe(false);
      seen.add(b!);
    }
  });

  it("c11: the text of each tag has contrast >= 4.5:1 against its background", () => {
    const t = tokens();
    // base block/tag rules live in board.css (`.board .block`), the wall page loads wall.css + board.css
    const all = [...rules(css("board.css")), ...rules(css("wall.css"))];
    const base = all.find((r) => /^(\.board )?\.block \.tag$/.test(r.sel))!;
    const blockBg = resolve(all.find((r) => /^(\.board )?\.block$/.test(r.sel))!.decl.background ?? "var(--surface-raised)", t);
    for (const tag of TAGS) {
      const rs = forTag(tag);
      expect(rs.length, `a wall.css rule for ${tag}`).toBeGreaterThan(0);
      const pick = (k: string) => [...rs.map((r) => r.decl[k]).filter(Boolean)].pop() ?? (k === "color" ? base.decl.color : undefined);
      const fg = resolve(pick("color")!, t);
      const bg = resolve(pick("background") ?? pick("background-color") ?? blockBg, t);
      expect(contrast(fg, bg), `${tag}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
