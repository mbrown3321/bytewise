const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

/**
 * "Dec 7, 2026" for the ISO date "2026-12-07". The date is already in the
 * user's timezone, so it's formatted in UTC to keep the day.
 */
export function formatDay(isoDate: string): string {
  return dateFormat.format(new Date(isoDate));
}
