import { describe, expect, it } from "vitest";
import { formatArgs, formatValue } from "./format";

describe("formatArgs", () => {
  it("prints top-level strings raw and joins with spaces", () => {
    expect(formatArgs(["a", 1, "b"])).toBe("a 1 b");
  });
});

describe("formatValue", () => {
  it.each([
    [undefined, "undefined"],
    [null, "null"],
    [-0, "-0"],
    [BigInt(10), "10n"],
    [Symbol("s"), "Symbol(s)"],
    ["q", '"q"'],
    [[1, "a", [null]], '[1, "a", [null]]'],
    [{ a: 1, "b-c": [] }, '{ a: 1, "b-c": [] }'],
    [{}, "{}"],
    [new Map([["k", 1]]), 'Map(1) { "k" => 1 }'],
    [new Set([1, 2]), "Set(2) { 1, 2 }"],
    [function named() {}, "[Function: named]"],
    [new TypeError("x"), "TypeError: x"],
    [
      new (class Point {
        x = 1;
      })(),
      "Point { x: 1 }",
    ],
    [Object.create(null), "{}"],
  ])("formats %o", (value, expected) => {
    expect(formatValue(value)).toBe(expected);
  });

  it("marks circular references and limits depth", () => {
    const a: Record<string, unknown> = {};
    a.self = a;
    expect(formatValue(a)).toBe("{ self: [Circular] }");
    expect(formatValue([[[[[1]]]]])).toBe("[[[[[Array]]]]]");
  });

  it("repeats shared (non-circular) references", () => {
    const shared = { x: 1 };
    expect(formatValue([shared, shared])).toBe("[{ x: 1 }, { x: 1 }]");
  });
});
