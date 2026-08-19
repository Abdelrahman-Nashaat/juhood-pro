import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Golden / known-answer tests for the pure calc engines (Node, no DOM) + render tests for the
// printed documents.
export default defineConfig({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: {
      // `server-only` throws by design when a client bundle imports it — a Next bundler guard,
      // enforced at build time, NOT by vitest. Stubbing it here weakens nothing in production and
      // unlocks what it was blocking: rendering the real server documents (report / DOCX export)
      // in a test. Without this the report's stamp branch was covered only by a string probe,
      // which passes whether or not the wire is connected — the exact "silence isn't coverage"
      // failure the certificate render test exists to prevent.
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // pool "threads" (worker_threads), not the default "forks": on Windows the vite 8 + vitest 4
    // child-process pool fails to hand the runner config to workers ("Cannot read properties of
    // undefined (reading 'config')") so every file collects 0 tests. These are pure, stateless
    // calc goldens — threads are safe and ~2× faster. Do not switch back to forks.
    pool: "threads",
  },
});
