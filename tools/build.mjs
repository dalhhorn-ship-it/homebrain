// Build: refresh the feature registry, then bundle UI entries into public/build/ (wrangler bundles the Worker).
// Entries: src/ui/main.tsx (HC-9) and every src/features/*/ui/page.tsx (e.g. wall). Missing entries are skipped.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { generate } from "./gen-features.mjs";

const root = process.cwd();
generate(root);

const entries = [];
if (existsSync(join(root, "src/ui/main.tsx"))) entries.push("src/ui/main.tsx");
const fdir = join(root, "src/features");
if (existsSync(fdir)) {
  for (const n of readdirSync(fdir).sort()) {
    const p = `src/features/${n}/ui/page.tsx`;
    if (existsSync(join(root, p))) entries.push(p);
  }
}

if (entries.length === 0) {
  console.log("build: no UI entries yet (src/ui/main.tsx arrives with HC-9); nothing to bundle");
} else {
  await build({
    entryPoints: entries,
    outdir: "public/build",
    outbase: "src",
    bundle: true,
    format: "esm",
    target: "es2022",
    minify: true,
    sourcemap: false,
    jsx: "automatic",
    jsxImportSource: "preact",
    logLevel: "info",
  });
  console.log(`build: bundled ${entries.length} UI entr${entries.length === 1 ? "y" : "ies"}`);
}
