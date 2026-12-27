import { afterEach, describe, expect, it, vi } from "vitest";
import { executeUserCode } from "@/lib/runner/execute";
import { createOutput, MAX_PARTIAL_CHARS } from "@/lib/runner/py-output";
import type { OutputLine } from "@/lib/runner/types";
import {
  buildTestProgram,
  isCompleteReport,
  MAX_MESSAGE_CHARS,
  MAX_TEST_NAME_CHARS,
  parseResultLine,
  RESULT_MARKER,
  type TestCase,
} from "./harness";

const TESTS: TestCase[] = [
  { name: "adds", code: "assertEqual(add(1, 2), 3);" },
  {
    name: "deep equal",
    code: "assertEqual([add(1, 1), { a: 1 }], [2, { a: 1 }]);",
  },
  { name: "plain assert", code: 'assert(add(0, 0) === 0, "zero");' },
];

/** Runs the JavaScript test program the way the worker does and returns the logged lines. */
async function runJs(code: string, tests = TESTS) {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const error = await executeUserCode(
    buildTestProgram("javascript", code, tests),
  );
  const lines = log.mock.calls.map((args) => args.join(" "));
  const resultLines = lines.filter((line) => line.includes(RESULT_MARKER));
  return {
    error,
    printed: lines.filter((line) => !line.includes(RESULT_MARKER)),
    results: resultLines.length
      ? resultLines.map((line) => parseResultLine(line).result!)
      : undefined,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("JavaScript test program", () => {
  it("passes every test for a correct solution", async () => {
    const { error, results } = await runJs(
      "function add(a, b) { return a + b; }",
    );
    expect(error).toBeUndefined();
    expect(results).toEqual([
      { name: "adds", passed: true },
      { name: "deep equal", passed: true },
      { name: "plain assert", passed: true },
    ]);
  });

  it("reports each failure with a message, without the test source", async () => {
    const { results } = await runJs("function add(a, b) { return a - b; }");
    expect(results).toEqual([
      { name: "adds", passed: false, message: "Expected 3, got -1" },
      {
        name: "deep equal",
        passed: false,
        message: "Expected [2, {a: 1}], got [0, {a: 1}]",
      },
      { name: "plain assert", passed: true },
    ]);
  });

  it("reports errors the reader's code throws during a test", async () => {
    const { results } = await runJs("function add() { return missing; }");
    expect(results?.[0]).toEqual({
      name: "adds",
      passed: false,
      message: "ReferenceError: missing is not defined",
    });
  });

  it("keeps the reader's output separate", async () => {
    const { printed, results } = await runJs(
      'console.log("hi"); function add(a, b) { console.log("adding"); return a + b; }',
    );
    expect(printed).toEqual(["hi", "adding", "adding", "adding"]);
    expect(results).toHaveLength(3);
  });

  it("lets tests call reader functions named like loop variables", async () => {
    const { results } = await runJs(
      "function run(x) { return x; } const name = 1;",
      [{ name: "run", code: "assertEqual(run(name), 1);" }],
    );
    expect(results).toEqual([{ name: "run", passed: true }]);
  });

  it("compares Sets, Maps, and Dates by content", async () => {
    const { results } = await runJs("const add = () => 0;", [
      { name: "set", code: "assertEqual(new Set([1]), new Set([2]));" },
      {
        name: "map",
        code: "assertEqual(new Map([[1, 2]]), new Map([[1, 2]]));",
      },
      { name: "date", code: "assertEqual(new Date(1), new Date(2));" },
    ]);
    expect(results?.map((r) => r.passed)).toEqual([false, true, false]);
    expect(results?.[0].message).toBe("Expected Set(1) {2}, got Set(1) {1}");
  });

  it("compares Sets and Maps regardless of order, Map values deeply", async () => {
    const { results } = await runJs("const add = () => 0;", [
      { name: "set", code: "assertEqual(new Set([1, 2]), new Set([2, 1]));" },
      {
        name: "map",
        code: "assertEqual(new Map([[1, [1]], [2, [2]]]), new Map([[2, [2]], [1, [1]]]));",
      },
      {
        name: "map values",
        code: "assertEqual(new Map([[1, [1]]]), new Map([[1, [2]]]));",
      },
      { name: "sizes", code: "assertEqual(new Set([1]), new Set([1, 2]));" },
    ]);
    expect(results?.map((r) => r.passed)).toEqual([true, true, false, false]);
  });

  it("shows values the way the console does", async () => {
    const { results } = await runJs("const add = () => 0;", [
      { name: "nan", code: "assertEqual(NaN, Infinity);" },
      { name: "undefined", code: "assertEqual({ a: undefined }, { a: 1 });" },
    ]);
    expect(results?.[0].message).toBe("Expected Infinity, got NaN");
    expect(results?.[1].message).toBe("Expected {a: 1}, got {a: undefined}");
  });

  it("awaits async tests and doesn't clash with the reader's names", async () => {
    const { results } = await runJs(
      "const assert = 1; let __results = 2; async function add(a, b) { return a + b; }",
      [{ name: "async", code: "assertEqual(await add(1, 2), 3);" }],
    );
    expect(results).toEqual([{ name: "async", passed: true }]);
  });

  it("runs no tests when the reader's code throws", async () => {
    const { error, results } = await runJs('throw new Error("boom");');
    expect(error).toBe("Error: boom (line 1)");
    expect(results).toBeUndefined();
  });
});

describe("Python test program", () => {
  const program = buildTestProgram(
    "python",
    "def add(a, b):\n    return a + b",
    [
      { name: "adds", code: "assert_equal(add(1, 2), 3)" },
      { name: 'multi"line', code: "x = add(1, 1)\nassert x == 2" },
    ],
  );

  it("keeps the reader's code first, so its line numbers hold", () => {
    expect(program.startsWith("def add(a, b):\n    return a + b\n")).toBe(true);
  });

  it("passes each test's source as a string, unindented", () => {
    expect(program).toContain(
      '("multi\\"line", "x = add(1, 1)\\nassert x == 2")',
    );
    expect(program).toContain("except b.BaseException");
  });

  it("reaches built-ins through the builtins module", () => {
    expect(program).toContain("b.exec(b.compile(");
    expect(program).toContain("b.str(error)");
    expect(program).toContain("_bytewise_builtins.globals()");
    expect(program).not.toMatch(/[^.\w]exec\(/);
  });

  it("prints one marker line per test", () => {
    expect(program).toContain(
      `b.print(${JSON.stringify(RESULT_MARKER)} + json.dumps(result, ensure_ascii=False), flush=True)`,
    );
    expect(program).toContain(`[:${MAX_MESSAGE_CHARS}]`);
  });

  it("keeps the longest result line whole through the Python output splitter", () => {
    // What the harness prints for a failing test with the longest name and
    // a message of only characters JSON escapes, as Python's json.dumps would.
    const result = {
      name: "n".repeat(MAX_TEST_NAME_CHARS),
      passed: false,
      message: '"'.repeat(MAX_MESSAGE_CHARS),
    };
    const printed = (RESULT_MARKER + JSON.stringify(result) + "\n").repeat(3);
    const lines: OutputLine[] = [];
    const output = createOutput((line) => lines.push(line));
    // Python writes in chunks; feed it a few characters at a time.
    for (let i = 0; i < printed.length; i += 7) {
      output.write("stdout", printed.slice(i, i + 7));
    }
    output.flush();
    expect(RESULT_MARKER.length + JSON.stringify(result).length).toBeLessThan(
      MAX_PARTIAL_CHARS,
    );
    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(parseResultLine(line.text).result).toEqual(result);
    }
  });
});

describe("parseResultLine", () => {
  const line = (result: unknown) => RESULT_MARKER + JSON.stringify(result);

  it("passes ordinary output through", () => {
    expect(parseResultLine("hello")).toEqual({ output: "hello" });
  });

  it("reads a result", () => {
    expect(
      parseResultLine(line({ name: "a", passed: false, message: "no" })),
    ).toEqual({
      output: undefined,
      result: { name: "a", passed: false, message: "no" },
    });
  });

  it("keeps unfinished output printed before the result", () => {
    expect(
      parseResultLine("partial" + line({ name: "a", passed: true })),
    ).toEqual({
      output: "partial",
      result: { name: "a", passed: true },
    });
  });

  it("treats malformed results as output", () => {
    for (const text of [
      RESULT_MARKER + "{",
      line([]),
      line({ name: 1, passed: true }),
    ]) {
      expect(parseResultLine(text)).toEqual({ output: text });
    }
  });

  it("truncates long messages", () => {
    const { result } = parseResultLine(
      line({ name: "a", passed: false, message: "x".repeat(1000) }),
    );
    expect(result?.message).toHaveLength(MAX_MESSAGE_CHARS);
  });
});

describe("isCompleteReport", () => {
  const tests = [
    { name: "first", code: "" },
    { name: "second", code: "" },
  ];

  it("accepts one result per test, in order", () => {
    expect(
      isCompleteReport(tests, [
        { name: "first", passed: true },
        { name: "second", passed: false, message: "no" },
      ]),
    ).toBe(true);
  });

  it("rejects missing, extra, or reordered results", () => {
    const first = { name: "first", passed: true };
    const second = { name: "second", passed: true };
    expect(isCompleteReport(tests, [first])).toBe(false);
    expect(isCompleteReport(tests, [first, second, second])).toBe(false);
    expect(isCompleteReport(tests, [second, first])).toBe(false);
  });
});
