import { afterEach, describe, expect, it, vi } from "vitest";
import { executeUserCode } from "@/lib/runner/execute";
import {
  buildTestProgram,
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
  const resultLine = lines.find((line) => line.includes(RESULT_MARKER));
  return {
    error,
    printed: lines.filter((line) => !line.includes(RESULT_MARKER)),
    results: resultLine ? parseResultLine(resultLine).results : undefined,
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
        message: 'Expected [2,{"a":1}], got [0,{"a":1}]',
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
    expect(results?.[0].message).toBe("Expected Set([2]), got Set([1])");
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
    expect(program).toContain("except BaseException");
  });

  it("prints the marker with the results", () => {
    expect(program).toContain(
      `print(${JSON.stringify(RESULT_MARKER)} + json.dumps(results)`,
    );
  });
});

describe("parseResultLine", () => {
  const line = (results: unknown) => RESULT_MARKER + JSON.stringify(results);

  it("passes ordinary output through", () => {
    expect(parseResultLine("hello")).toEqual({ output: "hello" });
  });

  it("reads results", () => {
    expect(
      parseResultLine(line([{ name: "a", passed: false, message: "no" }])),
    ).toEqual({
      output: undefined,
      results: [{ name: "a", passed: false, message: "no" }],
    });
  });

  it("keeps unfinished output printed before the results", () => {
    expect(parseResultLine("partial" + line([]))).toEqual({
      output: "partial",
      results: [],
    });
  });

  it("treats malformed results as output", () => {
    for (const text of [
      RESULT_MARKER + "{",
      line({}),
      line([{ name: 1, passed: true }]),
    ]) {
      expect(parseResultLine(text)).toEqual({ output: text });
    }
  });

  it("truncates long messages", () => {
    const { results } = parseResultLine(
      line([{ name: "a", passed: false, message: "x".repeat(1000) }]),
    );
    expect(results?.[0].message).toHaveLength(500);
  });
});
