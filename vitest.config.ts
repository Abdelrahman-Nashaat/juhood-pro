import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Golden / known-answer tests for the pure calc engines (Node, no DOM).
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
