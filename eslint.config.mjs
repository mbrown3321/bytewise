import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Pyodide's runtime, copied from node_modules by scripts/copy-pyodide.mjs.
    "public/pyodide/**",
    // Playwright's test output and HTML report.
    "test-results/**",
    "playwright-report/**",
    // Exercise solutions: lesson code, often a fragment that follows the
    // starter (npm run check:content).
    "solutions/**",
    // Agent worktrees, which lint themselves from their own checkout.
    ".claude/worktrees/**",
  ]),
]);

export default eslintConfig;
