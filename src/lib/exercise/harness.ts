import type { CodeLanguage } from "@/lib/content/code-languages";

/*
 * Exercise tests run in the ordinary code runners: the test harness is
 * appended to the reader's code, so the tests see the reader's functions and
 * variables. Each test runs separately and its failure is caught, then the
 * harness prints one line, RESULT_MARKER followed by the results as JSON.
 * The exercise reads that line out of the output instead of showing it, so
 * the reader sees their own print output and per-test results, never the
 * test source or a traceback into it.
 *
 * Test bodies can use plain assertions (`assert` in Python, `assert(cond,
 * message)` in JavaScript) and `assert_equal(actual, expected)` /
 * `assertEqual(actual, expected)`, which explain the mismatch.
 */

/** Starts the harness's result line. Unlikely in program output. */
export const RESULT_MARKER = "\u001ebytewise-test-results:";

export type TestCase = { name: string; code: string };

export type TestResult = { name: string; passed: boolean; message?: string };

/** Longest failure message kept, so a huge value can't flood the results. */
const MAX_MESSAGE_CHARS = 500;

function pythonProgram(code: string, tests: TestCase[]): string {
  // Each test body runs with exec in the program's globals, so it needs no
  // re-indenting (which would change multi-line strings).
  const list = tests
    .map(
      (test) => `(${JSON.stringify(test.name)}, ${JSON.stringify(test.code)})`,
    )
    .join(", ");
  return `${code}

def assert_equal(actual, expected):
    if actual != expected:
        raise AssertionError(f"Expected {expected!r}, got {actual!r}")

def _bytewise_run_tests(tests, scope):
    import builtins, json
    results = []
    for name, source in tests:
        try:
            exec(compile(source, "<test>", "exec"), scope)
            results.append({"name": name, "passed": True})
        except AssertionError as error:
            message = str(error) or "Assertion failed"
            results.append({"name": name, "passed": False, "message": message[:${MAX_MESSAGE_CHARS}]})
        except BaseException as error:
            # BaseException too, so exit() in the reader's code fails one test.
            message = f"{type(error).__name__}: {error}"
            results.append({"name": name, "passed": False, "message": message[:${MAX_MESSAGE_CHARS}]})
    builtins.print(${JSON.stringify(RESULT_MARKER)} + json.dumps(results), flush=True)

_bytewise_run_tests([${list}], globals())
`;
}

// Runs inside the reader's program, so it's plain JavaScript in a block that
// keeps its names out of the reader's scope.
const JS_HELPERS = `
  class AssertionError extends Error { name = "AssertionError"; }
  const __show = (value) => {
    if (value instanceof Map || value instanceof Set) return \`\${value.constructor.name}(\${__show([...value])})\`;
    try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
  };
  const __equal = (a, b) => {
    if (Object.is(a, b)) return true;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
    if (a instanceof Date) return a.getTime() === b.getTime();
    if (a instanceof Map || a instanceof Set) return __equal([...a], [...b]);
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
  const __results = [];
  for (const [__name, __run] of __cases) {
    try {
      await __run();
      __results.push({ name: __name, passed: true });
    } catch (error) {
      const __message = error instanceof AssertionError ? error.message
        : error instanceof Error ? \`\${error.name}: \${error.message}\`
        : \`Threw \${__show(error)}\`;
      __results.push({ name: __name, passed: false, message: __message.slice(0, ${MAX_MESSAGE_CHARS}) });
    }
  }
  globalThis.console.log(${JSON.stringify(RESULT_MARKER)} + JSON.stringify(__results));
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
 * Splits an output line into what the program printed and the harness's
 * results, if the line carries them. Text printed without a newline just
 * before the results (Python's `print(x, end="")`) comes back as `output`.
 */
export function parseResultLine(text: string): {
  output?: string;
  results?: TestResult[];
} {
  const at = text.indexOf(RESULT_MARKER);
  if (at === -1) return { output: text };
  const before = text.slice(0, at) || undefined;
  try {
    const parsed: unknown = JSON.parse(text.slice(at + RESULT_MARKER.length));
    if (!Array.isArray(parsed) || !parsed.every(isTestResult)) {
      return { output: text };
    }
    const results = parsed.map(({ name, passed, message }) => ({
      name,
      passed,
      ...(message === undefined || passed
        ? {}
        : { message: message.slice(0, MAX_MESSAGE_CHARS) }),
    }));
    return { output: before, results };
  } catch {
    return { output: text };
  }
}
