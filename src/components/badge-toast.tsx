"use client";

import { useState } from "react";
import { BADGES } from "@/achievements/badges";
import { BadgeIcon } from "./badge-icon";

/**
 * Announces badges earned since the page loaded, until dismissed. Like
 * XpCounter, it gets new ids when a server action calls refresh(). Ids are
 * null when they couldn't be loaded; it then keeps the last known ones, so the
 * next refresh still announces what was missed. Key it by user, so switching
 * accounts doesn't look like an unlock.
 */
export function BadgeToast({ earnedIds }: { earnedIds: string[] | null }) {
  const [known, setKnown] = useState(earnedIds);
  // The ids at page load or the last dismiss.
  const [seen, setSeen] = useState(earnedIds);
  if (earnedIds && earnedIds !== known) {
    setKnown(earnedIds);
    if (!seen) setSeen(earnedIds);
  }

  const badges = BADGES.filter(
    (badge) => known?.includes(badge.id) && !seen?.includes(badge.id),
  );

  return (
    // Below the "+XP" bubble, which shows at the same time. Always rendered,
    // so screen readers announce the badges.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 top-20 z-50 flex justify-center"
    >
      {badges.length > 0 && (
        <div className="pointer-events-auto w-full max-w-sm rounded-lg border border-border bg-surface p-4 text-sm shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold text-accent">
              {badges.length === 1 ? "Badge unlocked" : "Badges unlocked"}
            </p>
            <button
              type="button"
              onClick={() => setSeen(known)}
              className="rounded-md px-2 py-1 font-medium text-muted hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
          <ul className="mt-2 space-y-2">
            {badges.map((badge) => (
              <li key={badge.id} className="flex items-center gap-3">
                <BadgeIcon icon={badge.icon} />
                <div>
                  <p className="font-medium">{badge.title}</p>
                  <p className="text-muted">{badge.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
