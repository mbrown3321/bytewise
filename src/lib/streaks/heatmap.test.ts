import { describe, expect, it } from "vitest";
import { buildHeatmap, HEATMAP_WEEKS } from "./heatmap";

describe("buildHeatmap", () => {
  // 2026-12-07 is a Monday.
  const weeks = buildHeatmap("2026-12-07", {
    "2026-12-07": 70,
    "2026-12-01": 20,
    "2025-12-07": 200,
  });

  it("covers 53 weeks, Sunday first, ending today", () => {
    expect(weeks).toHaveLength(HEATMAP_WEEKS);
    expect(weeks[0].days).toHaveLength(7);
    expect(weeks[0].days[0].date).toBe("2025-12-07");
    expect(weeks.at(-1)?.days.map((day) => day.date)).toEqual([
      "2026-12-06",
      "2026-12-07",
    ]);
  });

  it("fills in each day's XP and level", () => {
    expect(weeks.at(-1)?.days).toEqual([
      { date: "2026-12-06", xp: 0, level: 0 },
      { date: "2026-12-07", xp: 70, level: 2 },
    ]);
    expect(weeks.at(-2)?.days[2]).toEqual({
      date: "2026-12-01",
      xp: 20,
      level: 1,
    });
    expect(weeks[0].days[0].level).toBe(4);
  });

  it("names the weeks where a month starts", () => {
    expect(weeks.at(-2)?.month).toBe("Dec");
    expect(weeks.at(-1)?.month).toBeUndefined();
    expect(weeks.filter((week) => week.month)).toHaveLength(12);
  });

  it("shows at most 371 days, when today is a Saturday", () => {
    const days = buildHeatmap("2026-12-12", {}).flatMap((week) => week.days);
    expect(days).toHaveLength(371);
    expect(days.at(-1)?.date).toBe("2026-12-12");
  });
});
