import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      // Next resolves "server-only" itself. Elsewhere it's an empty module,
      // so tests can import server modules such as src/lib/manifest.
      "server-only": "next/dist/compiled/server-only/empty.js",
    },
  },
  test: {
    // Component tests (.tsx) get jsdom; logic tests (.ts) run in plain Node.
    projects: [
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          setupFiles: ["./vitest.setup.ts"],
          include: ["src/**/*.test.tsx"],
        },
      },
      {
        extends: true,
        test: {
          name: "node",
          include: ["src/**/*.test.ts"],
        },
      },
    ],
  },
});
