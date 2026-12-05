import { describe, expect, it } from "vitest";
import { completedLessons, isCompleted, progressOf, percent } from "./progress";

const ref = (moduleSlug: string, slug: string) => ({
  trackSlug: "foundations",
  moduleSlug,
  slug,
});

const basics = { lessons: [ref("basics", "a"), ref("basics", "b")] };
const loops = {
  lessons: [ref("loops", "a"), ref("loops", "b"), ref("loops", "c")],
};
const allLessons = [...basics.lessons, ...loops.lessons];

const row = (
  module_slug: string,
  lesson_slug: string,
  track_slug = "foundations",
) => ({ track_slug, module_slug, lesson_slug });

describe("completedLessons", () => {
  it("keys rows by their full slug path", () => {
    const done = completedLessons([row("basics", "a")]);
    expect(isCompleted(ref("basics", "a"), done)).toBe(true);
    // The same lesson slug in another module is a different lesson.
    expect(isCompleted(ref("loops", "a"), done)).toBe(false);
  });
});

describe("progressOf", () => {
  const done = completedLessons([
    row("basics", "a"),
    row("basics", "b"),
    row("loops", "c"),
    // Orphans: a renamed lesson, a removed module, and another track.
    row("basics", "old-slug"),
    row("gone", "a"),
    row("basics", "a", "other-track"),
  ]);

  it("counts only lessons in the curriculum", () => {
    expect(progressOf(basics.lessons, done)).toEqual({ done: 2, total: 2 });
    expect(progressOf(loops.lessons, done)).toEqual({ done: 1, total: 3 });
    expect(progressOf(allLessons, done)).toEqual({ done: 3, total: 5 });
  });

  it("handles no progress and empty units", () => {
    expect(progressOf(allLessons, new Set())).toEqual({ done: 0, total: 5 });
    expect(progressOf([], done)).toEqual({
      done: 0,
      total: 0,
    });
  });
});

describe("percent", () => {
  it("rounds to a whole number and is 0 for empty units", () => {
    expect(percent({ done: 1, total: 3 })).toBe(33);
    expect(percent({ done: 2, total: 3 })).toBe(67);
    expect(percent({ done: 5, total: 5 })).toBe(100);
    expect(percent({ done: 0, total: 0 })).toBe(0);
  });
});
