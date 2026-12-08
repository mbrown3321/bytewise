"use client";

import { useEffect } from "react";
import { saveDetectedTimezone } from "@/lib/profile/actions";

/**
 * Saves the browser's timezone, so streak days match the reader's. Rendered
 * only while the profile has none; /settings can change it later.
 */
export function TimezoneSync() {
  useEffect(() => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    // Streaks use UTC until a later visit manages to save it.
    saveDetectedTimezone(timeZone).catch(() => {});
  }, []);
  return null;
}
