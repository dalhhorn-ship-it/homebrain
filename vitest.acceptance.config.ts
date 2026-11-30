import { defineConfig } from "vitest/config";
import { generate } from "./tools/gen-features.mjs";

generate(process.cwd());

// Locked acceptance tests (tests/acceptance, written by test-writer). Never part of commands.test.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/acceptance/**/*.test.{ts,tsx}"],
    passWithNoTests: true,
    setupFiles: ["tests/acceptance/setup-clock.ts"],
  },
});
