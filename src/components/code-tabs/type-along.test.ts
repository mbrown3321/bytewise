import { describe, expect, it } from "vitest";
import { ghostText, matchesTarget } from "./type-along";

const target = 'if x:\n    print("hi")\n';

describe("matchesTarget", () => {
  it("accepts the exact code", () => {
    expect(matchesTarget(target, target)).toBe(true);
  });

  it("forgives trailing spaces, trailing blank lines, and CRLF", () => {
    expect(matchesTarget('if x:  \n    print("hi")\n\n\n', target)).toBe(true);
    expect(matchesTarget('if x:\r\n    print("hi")', target)).toBe(true);
  });

  it("rejects different indentation, case, or content", () => {
    expect(matchesTarget('if x:\n  print("hi")', target)).toBe(false);
    expect(matchesTarget('if x:\n    Print("hi")', target)).toBe(false);
    expect(matchesTarget("if x:", target)).toBe(false);
    expect(matchesTarget("", target)).toBe(false);
    expect(matchesTarget('\nif x:\n    print("hi")', target)).toBe(false);
  });
});

describe("ghostText", () => {
  it("shows the whole target when nothing is typed", () => {
    expect(ghostText("", target)).toEqual({
      suffixes: ["if x:"],
      rest: ['    print("hi")'],
    });
  });

  it("shows what's left of each matching line", () => {
    expect(ghostText("if x:\n    pr", target)).toEqual({
      suffixes: ["", 'int("hi")'],
      rest: [],
    });
  });

  it("marks lines that went wrong with null", () => {
    expect(ghostText("iff", target).suffixes).toEqual([null]);
    expect(ghostText('if x:\n    print("hi")\nextra', target).suffixes).toEqual(
      ["", "", null],
    );
  });

  it("allows trailing spaces and empty lines past the end", () => {
    expect(ghostText('if x:  \n    print("hi")\n', target)).toEqual({
      suffixes: ["", "", ""],
      rest: [],
    });
  });
});
