"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { syncDrafts } from "@/lib/exercise/drafts";
import { checkReader } from "@/lib/profile/reader";

function check() {
  void checkReader();
  void syncDrafts();
}

/**
 * Reloads the page when the reader comes back to it and someone else is
 * signed in, for example after logging in from another tab or window, or
 * after logging in from this tab and going Back to a page Next or the browser
 * kept, form values and code included. See lib/profile/reader.ts. Also gives
 * drafts written signed out to whoever logs in; see lib/exercise/drafts.ts.
 */
export function ReaderGuard() {
  // Next keeps recent pages in memory with their state, and shows them again
  // on Back without reloading, so check on every navigation too.
  const pathname = usePathname();
  useEffect(check, [pathname]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    // Back after Log out restores the last reader's page from the browser's
    // cache, so here being signed out reloads too.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void checkReader(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    // A window next to the one where someone logged in never becomes hidden.
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
  return null;
}
