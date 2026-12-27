import { describe, expect, it } from "vitest";
import { completedLessons, isCompleted, progressOf, percent } from "./progress";

const basics = [{ id: "a" }, { id: "b" }];
const loops = [{ id: "c" }, { id: "d" }, { id: "e" }];
const allLessons = [...basics, ...loops];

const row = (lesson_id: string) => ({ lesson_id });

describe("completedLessons", () => {
  it("finds lessons by id", () => {
    const done = completedLessons([row("a")]);
    expect(isCompleted({ id: "a" }, done)).toBe(true);
    expect(isCompleted({ id: "b" }, done)).toBe(false);
  });
});

describe("progressOf", () => {
  // "gone" is no longer in the curriculum.
  const done = completedLessons(["a", "b", "e", "gone"].map(row));

  it("counts only lessons in the curriculum", () => {
    expect(progressOf(basics, done)).toEqual({ done: 2, total: 2 });
    expect(progressOf(loops, done)).toEqual({ done: 1, total: 3 });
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
