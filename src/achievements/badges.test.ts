import { describe, expect, it } from "vitest";
import { BADGES, type Stats } from "./badges";

const NONE: Stats = {
  lessonsCompleted: 0,
  exercisesPassed: 0,
  modulesCompleted: 0,
  longestStreak: 0,
};

const earned = (stats: Partial<Stats>) =>
  BADGES.filter((badge) => badge.check({ ...NONE, ...stats })).map(
    (badge) => badge.id,
  );

describe("BADGES", () => {
  it("has unique ids that fit the database column", () => {
    const ids = BADGES.map((badge) => badge.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(id.length).toBeLessThanOrEqual(50);
    }
  });

  it.each<[Partial<Stats>, string[]]>([
    [{}, []],
    [{ lessonsCompleted: 1 }, ["first-steps"]],
    [{ exercisesPassed: 1 }, ["hello-world"]],
    [{ longestStreak: 2 }, []],
    [{ longestStreak: 3 }, ["on-a-roll"]],
    [{ longestStreak: 6 }, ["on-a-roll"]],
    [{ longestStreak: 7 }, ["on-a-roll", "week-warrior"]],
    [{ modulesCompleted: 1 }, ["module-master"]],
  ])("%o earns %o", (stats, ids) => {
    expect(earned(stats)).toEqual(ids);
  });
});
