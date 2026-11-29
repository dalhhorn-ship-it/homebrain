// HC-9 acceptance (PRD hc-phase1-app). Only c15 is locked: c2 already holds (HC-4 zone guard, removed per the mission rule on tests that pass
// without new behaviour), and the views API shape is unspecified, so c1, c3-c14 are manifest questions rather than guesses.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

describe("HC-9 app shell (PWA files)", () => {
  function publicFiles(): string[] {
    const out: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (f === "build") continue;
        statSync(p).isDirectory() ? walk(p) : out.push(p);
      }
    };
    if (existsSync("public")) walk("public");
    return out;
  }

  it("c15: the web manifest names the app, has icons and standalone display, and the app has a service worker; strings are Dutch", () => {
    const files = publicFiles();
    const manifestFile = files.find((f) => /manifest(\.webmanifest|\.json)$/.test(f));
    expect(manifestFile, "a web manifest under public/").toBeTruthy();
    const m = JSON.parse(readFileSync(manifestFile!, "utf8"));
    expect(typeof m.name).toBe("string");
    expect(m.name.length).toBeGreaterThan(0);
    expect(m.display).toBe("standalone");
    expect(Array.isArray(m.icons) && m.icons.length > 0).toBe(true);
    expect(m.lang ?? "nl").toMatch(/^nl/);
    for (const ic of m.icons) {
      const rel = String(ic.src).replace(/^\//, "");
      expect(files.some((f) => f === join("public", rel) || f.endsWith(rel)), `icon file ${ic.src}`).toBe(true);
    }
    expect(files.some((f) => /(^|\/)(sw|service-worker)\.js$/.test(f)), "a service worker under public/").toBe(true);
    const html = files.filter((f) => f.endsWith(".html")).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(html).toMatch(/<html[^>]*lang="nl"/i);
    expect(html).not.toMatch(/\b(Send|Sign in|Settings|Calendar|Tasks|Overview)\b/);
  });
});
