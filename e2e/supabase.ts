import { execFileSync } from "node:child_process";

export type LocalSupabase = {
  url: string;
  publishableKey: string;
  /** Skips row level security. For the app's server, and creating test users. */
  secretKey: string;
};

// Playwright loads its config again in every worker process, which inherit
// this, so the CLI only runs once.
const CACHE = "E2E_LOCAL_SUPABASE";

/**
 * This checkout's local Supabase stack, or undefined if it isn't running.
 * The tests never read .env.local, which may point at the real project.
 */
export function localSupabase(): LocalSupabase | undefined {
  process.env[CACHE] ??= JSON.stringify(readStatus() ?? null);
  return JSON.parse(process.env[CACHE]) ?? undefined;
}

function readStatus(): LocalSupabase | undefined {
  let status: Record<string, string>;
  try {
    status = JSON.parse(
      execFileSync(
        "scripts/supabase.sh",
        ["status", "--env", "--output-format", "json"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
      ),
    );
  } catch {
    // Not running, or the CLI or Docker isn't installed.
    return undefined;
  }
  const url = status.API_URL;
  if (new URL(url).hostname !== "127.0.0.1")
    throw new Error(`Expected a local Supabase stack, but it's at ${url}.`);
  return {
    url,
    publishableKey: status.PUBLISHABLE_KEY,
    secretKey: status.SECRET_KEY,
  };
}
