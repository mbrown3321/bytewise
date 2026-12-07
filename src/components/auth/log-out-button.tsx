"use client";

import { useEffect } from "react";
import { getSessionUserId } from "@/lib/profile/client";
import { navLinkClass } from "@/lib/site";

/** Logs out with a full page load; see app/auth/logout/route.ts. */
export function LogOutButton({ userId }: { userId: string }) {
  // The browser's Back button can bring back a whole page from before the log
  // out, code included. Reload it unless the same user is still signed in.
  useEffect(() => {
    const onPageShow = async (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      // Offline with an expired session: keep the page, and any draft on it.
      const current = await getSessionUserId().catch(() => userId);
      if (current !== userId) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [userId]);

  return (
    <form action="/auth/logout" method="post">
      <button type="submit" className={navLinkClass}>
        Log out
      </button>
    </form>
  );
}
