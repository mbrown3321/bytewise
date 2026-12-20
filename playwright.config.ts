import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

// Read .env.local as Next.js does. Without it (a fresh checkout, CI), the
// app still needs Supabase settings, since the proxy reads them on every
// request. Signed-out pages never call Supabase, so placeholders that point
// nowhere are enough for the tests so far.
loadEnvConfig(process.cwd());
const env = {
  NEXT_PUBLIC_SUPABASE_URL:
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_e2e",
};

// End-to-end tests run against a production build, so they see what readers
// get: prerendered lessons, the real headers (cross-origin isolation), and
// the self-hosted Pyodide copied by `prebuild`.
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env,
  },
});
