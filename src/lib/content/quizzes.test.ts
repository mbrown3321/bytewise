import { describe, expect, it } from "vitest";
import { isCorrect } from "./quizzes";

describe("isCorrect", () => {
  const key = { options: 3, correct: [0, 2], hash: "" };

  it("needs exactly the correct options, in any order", () => {
    expect(isCorrect(key, [2, 0])).toBe(true);
    expect(isCorrect(key, [0])).toBe(false);
    expect(isCorrect(key, [0, 1, 2])).toBe(false);
  });
});
