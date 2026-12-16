import { expect, it } from "vitest";
import { nextWeekReset, timeUntil } from "./week";

// 2026-12-14 is a Monday.
it.each([
  ["2026-12-14T00:00:00Z", "2026-12-21T00:00:00.000Z"],
  ["2026-12-14T12:30:00Z", "2026-12-21T00:00:00.000Z"],
  ["2026-12-16T23:15:00Z", "2026-12-21T00:00:00.000Z"],
  ["2026-12-20T23:59:59Z", "2026-12-21T00:00:00.000Z"],
  // Across a month and a year.
  ["2026-12-29T08:00:00Z", "2027-01-04T00:00:00.000Z"],
])("resets on the Monday after %s", (now, reset) => {
  expect(nextWeekReset(new Date(now)).toISOString()).toBe(reset);
});

it("works in UTC whatever the time zone offset says", () => {
  // Sunday evening in New York is already Monday in UTC.
  const now = new Date("2026-12-20T20:00:00-05:00");
  expect(nextWeekReset(now).toISOString()).toBe("2026-12-28T00:00:00.000Z");
});

it.each([
  ["2026-12-16T23:15:00Z", "4 days"],
  ["2026-12-20T00:00:00Z", "1 day"],
  ["2026-12-20T00:00:01Z", "23 hours"],
  ["2026-12-20T23:00:00Z", "1 hour"],
  ["2026-12-20T23:15:00Z", "45 minutes"],
  ["2026-12-20T23:59:59Z", "1 minute"],
  ["2026-12-21T00:00:00Z", "1 minute"],
])("from %s, the reset is %s away", (from, left) => {
  expect(timeUntil(new Date(from), new Date("2026-12-21T00:00:00Z"))).toBe(
    left,
  );
});
