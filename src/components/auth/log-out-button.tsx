"use client";

import { clearDrafts } from "@/lib/exercise/drafts";
import { navLinkClass } from "@/lib/site";

/**
 * Logs out with a full page load; see app/auth/logout/route.ts. If the
 * browser brings the old page back on Back, ReaderGuard reloads it.
 */
export function LogOutButton() {
  return (
    <form action="/auth/logout" method="post" onSubmit={clearDrafts}>
      <button type="submit" className={navLinkClass}>
        Log out
      </button>
    </form>
  );
}
