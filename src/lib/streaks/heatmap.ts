/** Total XP per active day, keyed by ISO date ("2026-12-07"). */
export type XpByDay = Record<string, number>;

export type HeatmapDay = { date: string; xp: number; level: number };

/** Sunday to Saturday. The last week stops at today. */
export type HeatmapWeek = { month?: string; days: HeatmapDay[] };

export const HEATMAP_WEEKS = 53;

// The least XP for each color level above 0. A lesson is 50 XP.
const LEVELS = [1, 50, 100, 200];

const DAY_MS = 24 * 60 * 60 * 1000;

const monthFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  timeZone: "UTC",
});

/**
 * The calendar weeks up to and including `today` (an ISO date), oldest first.
 * Dates are already in the user's timezone, so this does plain date arithmetic
 * in UTC. A week that contains the 1st carries that month's name.
 */
export function buildHeatmap(today: string, xpByDay: XpByDay): HeatmapWeek[] {
  const end = new Date(today).getTime();
  const lastSunday = end - new Date(end).getUTCDay() * DAY_MS;
  return Array.from({ length: HEATMAP_WEEKS }, (_, index) => {
    const sunday = lastSunday - (HEATMAP_WEEKS - 1 - index) * 7 * DAY_MS;
    const week: HeatmapWeek = { days: [] };
    for (
      let time = sunday;
      time < sunday + 7 * DAY_MS && time <= end;
      time += DAY_MS
    ) {
      const day = new Date(time);
      if (day.getUTCDate() === 1) week.month = monthFormat.format(day);
      const date = day.toISOString().slice(0, 10);
      const xp = xpByDay[date] ?? 0;
      const level = LEVELS.filter((min) => xp >= min).length;
      week.days.push({ date, xp, level });
    }
    return week;
  });
}
