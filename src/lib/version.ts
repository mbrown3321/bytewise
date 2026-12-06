/**
 * The commit this build was deployed from, inlined by `env` in next.config.ts,
 * so an open tab keeps the version it loaded with. Empty outside Vercel, which
 * turns the new-version check off.
 */
export const APP_VERSION = process.env.APP_VERSION ?? "";

/** The version that's live now, or undefined if the check is off or fails. */
export async function fetchLiveVersion(): Promise<string | undefined> {
  if (!APP_VERSION) return undefined;
  try {
    const response = await fetch("/api/version", { cache: "no-store" });
    if (!response.ok) return undefined;
    const { version } = (await response.json()) as { version?: unknown };
    return typeof version === "string" ? version : undefined;
  } catch {
    // Offline or mid-deploy: the next check will tell.
    return undefined;
  }
}

/** Dispatched on `window` to ask for a version check right away. */
export const CHECK_VERSION_EVENT = "bytewise:check-version";
