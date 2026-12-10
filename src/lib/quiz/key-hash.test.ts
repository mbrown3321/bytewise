import { describe, expect, it } from "vitest";
import { answerKeyHash } from "./key-hash";

describe("answerKeyHash", () => {
  it("changes when the options, their order, or the correct answers change", () => {
    const hash = answerKeyHash(["a", "b", "c"], [1]);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(answerKeyHash(["a", "b", "c"], [1])).toBe(hash);
    expect(answerKeyHash(["c", "b", "a"], [1])).not.toBe(hash);
    expect(answerKeyHash(["a", "b", "c", "d"], [1])).not.toBe(hash);
    expect(answerKeyHash(["a", "b", "c"], [2])).not.toBe(hash);
  });
});
