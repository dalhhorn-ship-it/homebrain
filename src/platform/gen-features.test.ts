import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discover, generate, render } from "../../tools/gen-features.mjs";

function repo(files: string[]) {
  const root = mkdtempSync(join(tmpdir(), "gen-"));
  for (const f of files) {
    mkdirSync(join(root, f, ".."), { recursive: true });
    writeFileSync(join(root, f), "");
  }
  return root;
}

describe("gen-features", () => {
  it("handles a repo without features", () => {
    const root = repo([]);
    expect(generate(root)).toEqual({ server: [], ui: [] });
    expect(readFileSync(join(root, "src/generated/features.server.ts"), "utf8")).toContain("features: Record<string, Feature> = {  }");
  });
  it("discovers server.ts and ui/index.tsx, sorted, ignoring others", () => {
    const root = repo(["src/features/b/server.ts", "src/features/a/server.ts", "src/features/a/ui/index.tsx", "src/features/c/readme.md"]);
    expect(discover(root)).toEqual({ server: ["a", "b"], ui: ["a"] });
  });
  it("renders imports and registry entries", () => {
    const out = render({ server: ["loui-week"], ui: ["wall"] });
    expect(out.server).toContain('import { feature as f_loui_week } from "../features/loui-week/server";');
    expect(out.server).toContain('"loui-week": f_loui_week');
    expect(out.ui).toContain('import { ui as f_wall } from "../features/wall/ui/index";');
  });
});
