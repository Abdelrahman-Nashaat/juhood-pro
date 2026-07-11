import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Golden / known-answer tests for the pure calc engines (Node, no DOM).
export default defineConfig({
  plugins: [tsconfigPaths()],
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
