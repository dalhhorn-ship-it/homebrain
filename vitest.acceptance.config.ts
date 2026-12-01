import path from "node:path";
import fs from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";
import { generate } from "./tools/gen-features.mjs";

generate(process.cwd());

// Second reading (acceptance.py admit --reference-dir): when ACCEPTANCE_REFERENCE is set, any
// import that resolves into this tree's src/ is redirected to the same path under the reference dir.
function referenceSrc(): Plugin | null {
  const ref = process.env.ACCEPTANCE_REFERENCE;
  if (!ref) return null;
  const srcDir = path.resolve(process.cwd(), "src") + path.sep;
  const refSrc = path.resolve(ref, "src") + path.sep;
  const exts = ["", ".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx", "/index.js"];
  return {
    name: "acceptance-reference-src",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer || !source.startsWith(".")) return null;
      const abs = path.resolve(path.dirname(importer.split("?")[0]), source);
      if (!(abs + path.sep).startsWith(srcDir)) return null;
      const target = path.join(refSrc, abs.slice(srcDir.length));
      for (const e of exts) {
        const f = target + e;
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
      }
      return null;
    },
  };
}

// Locked acceptance tests (tests/acceptance, written by test-writer). Never part of commands.test.
export default defineConfig({
  plugins: [referenceSrc()].filter((p): p is Plugin => p !== null),
  test: {
    environment: "node",
    include: ["tests/acceptance/**/*.test.{ts,tsx}"],
    passWithNoTests: true,
    setupFiles: ["tests/acceptance/setup-clock.ts"],
  },
});
