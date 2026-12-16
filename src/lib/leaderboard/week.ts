import { count } from "@/lib/count";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * When the weekly leaderboard next resets: the coming Monday 00:00 UTC, the
 * same week boundary `get_weekly_leaderboard` uses. Exactly at the boundary,
 * that's a week later.
 */
export function nextWeekReset(now: Date): Date {
  const daysToMonday = (8 - now.getUTCDay()) % 7 || 7;
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysToMonday,
    ),
  );
}

/** "3 days", "5 hours", "12 minutes": the largest whole unit left, rounded down. */
export function timeUntil(from: Date, to: Date): string {
  const ms = to.getTime() - from.getTime();
  const days = Math.floor(ms / DAY_MS);
  if (days > 0) return count(days, "day");
  const hours = Math.floor(ms / HOUR_MS);
  if (hours > 0) return count(hours, "hour");
  return count(Math.max(Math.floor(ms / MINUTE_MS), 1), "minute");
}
