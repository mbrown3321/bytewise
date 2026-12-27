import type { CodeLanguage } from "@/lib/content/code-languages";

/*
 * Exercise tests run in the ordinary code runners: the test harness is
 * appended to the reader's code, so the tests see the reader's functions and
 * variables. Each test runs separately and its failure is caught, then the
 * harness prints one line per test, RESULT_MARKER followed by the result as
 * JSON. The exercise reads those lines out of the output instead of showing
 * them, so the reader sees their own print output and per-test results,
 * never the test source or a traceback into it.
 *
 * Result lines stay short (MAX_MESSAGE_CHARS, and test names are limited at
 * build time) because the Python runner splits lines over MAX_PARTIAL_CHARS.
 *
 * Test bodies can use plain assertions (`assert` in Python, `assert(cond,
 * message)` in JavaScript) and `assert_equal(actual, expected)` /
 * `assertEqual(actual, expected)`, which explain the mismatch.
 */

/** Starts each of the harness's result lines. Unlikely in program output. */
export const RESULT_MARKER = "\u001ebytewise-test-result:";

export type TestCase = { name: string; code: string };

export type TestResult = { name: string; passed: boolean; message?: string };

/**
 * Longest failure message kept. With JSON escaping (at most doubling it) and
 * a test name of at most MAX_TEST_NAME_CHARS, a result line stays well under
 * the Python runner's MAX_PARTIAL_CHARS.
 */
export const MAX_MESSAGE_CHARS = 200;

/** Longest test name; checked when lessons compile. */
export const MAX_TEST_NAME_CHARS = 100;

function pythonProgram(code: string, tests: TestCase[]): string {
  // Each test body runs with exec in the program's globals, so it needs no
  // re-indenting (which would change multi-line strings). Built-ins are
  // reached through the builtins module, so the reader's names can't
  // replace them.
  const list = tests
    .map(
      (test) => `(${JSON.stringify(test.name)}, ${JSON.stringify(test.code)})`,
    )
    .join(", ");
  return `${code}

import builtins as _bytewise_builtins

def assert_equal(actual, expected):
    if actual != expected:
        raise _bytewise_builtins.AssertionError(f"Expected {expected!r}, got {actual!r}")

def _bytewise_run_tests(tests, scope):
    import builtins as b, json
    for name, source in tests:
        result = {"name": name, "passed": True}
        try:
            b.exec(b.compile(source, "<test>", "exec"), scope)
        except b.AssertionError as error:
            result = {"name": name, "passed": False, "message": b.str(error) or "Assertion failed"}
        except b.BaseException as error:
            # BaseException too, so exit() in the reader's code fails one test.
            result = {"name": name, "passed": False, "message": f"{b.type(error).__name__}: {error}"}
        if "message" in result:
            result["message"] = result["message"][:${MAX_MESSAGE_CHARS}]
        b.print(${JSON.stringify(RESULT_MARKER)} + json.dumps(result, ensure_ascii=False), flush=True)

_bytewise_run_tests([${list}], _bytewise_builtins.globals())
`;
}

// Runs inside the reader's program, so it's plain JavaScript in a block that
// keeps its names out of the reader's scope. __show follows the console's
// formatting (lib/runner/format.ts) closely enough for messages.
const JS_HELPERS = `
  class AssertionError extends Error { name = "AssertionError"; }
  const __show = (value, depth = 0) => {
    if (typeof value === "string") return JSON.stringify(value);
    if (typeof value === "bigint") return value + "n";
    if (typeof value !== "object" || value === null) return Object.is(value, -0) ? "-0" : String(value);
    if (depth > 3) return Array.isArray(value) ? "[Array]" : "[Object]";
    const inner = (v) => __show(v, depth + 1);
    if (Array.isArray(value)) return "[" + value.map(inner).join(", ") + "]";
    if (value instanceof Date) return value.toISOString?.() ?? String(value);
    if (value instanceof Set) return "Set(" + value.size + ") {" + [...value].map(inner).join(", ") + "}";
    if (value instanceof Map) return "Map(" + value.size + ") {" + [...value].map(([k, v]) => inner(k) + " => " + inner(v)).join(", ") + "}";
    return "{" + Object.entries(value).map(([k, v]) => k + ": " + inner(v)).join(", ") + "}";
  };
  const __equal = (a, b) => {
    if (Object.is(a, b)) return true;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
    if (a instanceof Date) return a.getTime() === b.getTime();
    if (a instanceof Set) return a.size === b.size && [...a].every((v) => b.has(v));
    if (a instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && __equal(v, b.get(k)));
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && __equal(a[k], b[k]));
  };
  const assert = (condition, message = "Assertion failed") => {
    if (!condition) throw new AssertionError(message);
  };
  const assertEqual = (actual, expected) => {
    if (!__equal(actual, expected)) throw new AssertionError(\`Expected \${__show(expected)}, got \${__show(actual)}\`);
  };`;

function javascriptProgram(code: string, tests: TestCase[]): string {
  const cases = tests
    .map(
      (test) =>
        `[${JSON.stringify(test.name)}, async () => {\n${test.code}\n}]`,
    )
    .join(",\n");
  return `${code}
;{${JS_HELPERS}
  const __cases = [${cases}];
  for (const [__name, __run] of __cases) {
    const __result = { name: __name, passed: true };
    try {
      await __run();
    } catch (error) {
      __result.passed = false;
      __result.message = (error instanceof AssertionError ? error.message
        : error instanceof Error ? \`\${error.name}: \${error.message}\`
        : \`Threw \${__show(error)}\`).slice(0, ${MAX_MESSAGE_CHARS});
    }
    globalThis.console.log(${JSON.stringify(RESULT_MARKER)} + JSON.stringify(__result));
  }
}
`;
}

/** The reader's code followed by the harness that runs `tests` against it. */
export function buildTestProgram(
  language: CodeLanguage,
  code: string,
  tests: TestCase[],
): string {
  return language === "python"
    ? pythonProgram(code, tests)
    : javascriptProgram(code, tests);
}

/**
 * Whether `results` is the harness's full report on `tests`: one result per
 * test, in order. Anything else is a reader's print that only looks like
 * results, or a run that ended early.
 */
export function isCompleteReport(
  tests: TestCase[],
  results: TestResult[],
): boolean {
  return (
    results.length === tests.length &&
    results.every((result, i) => result.name === tests[i].name)
  );
}

function isTestResult(value: unknown): value is TestResult {
  if (typeof value !== "object" || value === null) return false;
  const { name, passed, message } = value as Record<string, unknown>;
  return (
    typeof name === "string" &&
    typeof passed === "boolean" &&
    (message === undefined || typeof message === "string")
  );
}

/**
 * Splits an output line into what the program printed and a test result, if
 * the line carries one. Text printed without a newline just before the
 * result (Python's `print(x, end="")`) comes back as `output`.
 */
export function parseResultLine(text: string): {
  output?: string;
  result?: TestResult;
} {
  const at = text.indexOf(RESULT_MARKER);
  if (at === -1) return { output: text };
  try {
    const parsed: unknown = JSON.parse(text.slice(at + RESULT_MARKER.length));
    if (!isTestResult(parsed)) return { output: text };
    const { name, passed, message } = parsed;
    const result: TestResult =
      passed || message === undefined
        ? { name, passed }
        : { name, passed, message: message.slice(0, MAX_MESSAGE_CHARS) };
    return { output: text.slice(0, at) || undefined, result };
  } catch {
    return { output: text };
  }
}
