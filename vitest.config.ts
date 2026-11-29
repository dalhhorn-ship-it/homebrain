import { defineConfig } from "vitest/config";
import { generate } from "./tools/gen-features.mjs";

// The feature registry is generated, gitignored code: refresh it before every run.
generate(process.cwd());

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["tests/acceptance/**", "node_modules/**"],
    coverage: {
      provider: "v8",
      reporter: ["json-summary", "text-summary"],
      reportsDirectory: "coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/generated/**", "src/dev/**"],
      // Domain code must stay >= 80 % (OPERATING-MODEL quality gate); globs match once HC-3+ add files.
      thresholds: {
        "src/core/**": { statements: 80, branches: 80, functions: 80, lines: 80 },
        "src/features/*/domain/**": { statements: 80, branches: 80, functions: 80, lines: 80 },
      },
    },
  },
});
