import { defineConfig, devices } from "@playwright/test";
import { localSupabase } from "./e2e/supabase";

// Signed-in tests save to this checkout's local Supabase stack. Signed-out
// pages never call Supabase, but the proxy reads its settings on every
// request, so without a stack they get placeholders that point nowhere. Set
// here either way, so the app never uses .env.local's.
const supabase = localSupabase();
if (process.env.CI && !supabase)
  throw new Error("The local Supabase stack isn't running.");
const env = {
  NEXT_PUBLIC_SUPABASE_URL: supabase?.url ?? "http://127.0.0.1:9",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    supabase?.publishableKey ?? "sb_publishable_e2e",
  SUPABASE_SECRET_KEY: supabase?.secretKey ?? "sb_secret_e2e",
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
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", testIgnore: "signed-in/**" },
    { name: "stack", testMatch: "signed-in/stack.setup.ts" },
    {
      name: "signed-in",
      testMatch: "signed-in/**/*.spec.ts",
      dependencies: ["stack"],
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    // A server that's already running may be another checkout's, or built with
    // .env.local's settings, so a busy port is an error.
    reuseExistingServer: false,
    timeout: 300_000,
    env,
  },
});
