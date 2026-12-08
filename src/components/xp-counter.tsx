"use client";

import { useState } from "react";

const numberFormat = new Intl.NumberFormat("en");

/**
 * The reader's total XP, with a "+50 XP" bubble when it goes up. Server
 * actions that earn XP call refresh(), which rerenders the header with the new
 * total. Key it by user, so switching accounts doesn't look like a gain.
 */
export function XpCounter({ total }: { total: number }) {
  const [shown, setShown] = useState(total);
  const [gain, setGain] = useState<number>();

  if (total !== shown) {
    setShown(total);
    setGain(total > shown ? total - shown : undefined);
  }

  return (
    <>
      {/* The smallest phones have no room for it; the profile shows it too. */}
      <span className="font-medium whitespace-nowrap text-accent tabular-nums max-[23.4rem]:hidden">
        {numberFormat.format(total)} XP
      </span>
      {/* Fixed, because the header is usually scrolled out of view when XP is
          earned. Always rendered, so screen readers announce the gain. */}
      <span
        role="status"
        className="pointer-events-none fixed inset-x-0 top-6 z-50 flex justify-center"
      >
        {gain !== undefined && (
          <span
            // Restarts the animation when XP is earned again mid-way.
            key={total}
            onAnimationEnd={() => setGain(undefined)}
            className="xp-gain rounded-full bg-accent px-4 py-1.5 text-base font-semibold text-accent-foreground shadow-lg"
          >
            +{numberFormat.format(gain)} XP
          </span>
        )}
      </span>
    </>
  );
}
