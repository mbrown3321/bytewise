"use client";

import { useEffect, useState } from "react";
import {
  APP_VERSION,
  CHECK_VERSION_EVENT,
  fetchLiveVersion,
} from "@/lib/version";

export const VERSION_CHECK_MS = 5 * 60 * 1000;

/**
 * Tells the reader when a newer version of the site is live. It never
 * refreshes on its own: that could lose code they're writing.
 */
export function NewVersionToast() {
  const [liveVersion, setLiveVersion] = useState<string>();
  const [dismissed, setDismissed] = useState<string>();

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      const version = await fetchLiveVersion();
      // Keep the toast if a later check fails.
      if (mounted && version) setLiveVersion(version);
    };
    const checkIfVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const timer = setInterval(checkIfVisible, VERSION_CHECK_MS);
    document.addEventListener("visibilitychange", checkIfVisible);
    window.addEventListener(CHECK_VERSION_EVENT, check);
    return () => {
      mounted = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkIfVisible);
      window.removeEventListener(CHECK_VERSION_EVENT, check);
    };
  }, []);

  // A rollback to this tab's version hides the toast again.
  const show =
    liveVersion && liveVersion !== APP_VERSION && liveVersion !== dismissed;

  return (
    // Always rendered, so screen readers announce the message.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center sm:justify-end"
    >
      {show && (
        <div className="pointer-events-auto max-w-sm rounded-lg border border-border bg-surface p-4 text-sm shadow-lg">
          <p className="font-medium">A new version of Bytewise is available.</p>
          <p className="mt-1 text-muted">
            Refresh the page to get it. Copy any code you want to keep first.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md bg-accent px-3 py-1 font-medium text-accent-foreground"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setDismissed(liveVersion)}
              className="rounded-md px-3 py-1 font-medium text-muted hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
