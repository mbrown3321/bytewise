import { formatArgs, formatValue } from "./format";
import { waitForInput } from "./input-channel";
import type { OutputLine } from "./types";

/**
 * Runs inside the worker: compiles the user's code as the body of an async
 * function (so top-level await works) and reports console output and errors.
 * Kept free of worker globals so it can be unit-tested in Node.
 */

const SOURCE_URL = "user-code.js";
const SOURCE_SUFFIX = `\n//# sourceURL=${SOURCE_URL}`;
const MAX_SYNTAX_SCAN_LINES = 500;

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<unknown>;

// No parameters, so user code can declare any name (even `let console`); the
// worker installs the capturing console as the global one.
function compile(code: string) {
  return new AsyncFunction(code + SOURCE_SUFFIX);
}

/** Whether `code` parses as a program the runner accepts, without running it. */
export function compiles(code: string): boolean {
  try {
    compile(code);
    return true;
  } catch {
    return false;
  }
}

type Emit = (line: OutputLine) => void;

/** Lines of output kept per run, so `while (true) console.log(i++)` can't flood the page. */
export const MAX_OUTPUT_LINES = 1000;

/**
 * Wraps `emit` to pass at most MAX_OUTPUT_LINES lines, then one notice.
 * `full()` says whether further lines would be dropped.
 */
export function createLineCap(emit: Emit) {
  let lines = 0;
  return {
    push(line: OutputLine) {
      lines++;
      if (lines <= MAX_OUTPUT_LINES) emit(line);
      else if (lines === MAX_OUTPUT_LINES + 1) {
        emit({
          stream: "stderr",
          text: `Output stopped after ${MAX_OUTPUT_LINES} lines.`,
        });
      }
    },
    full: () => lines > MAX_OUTPUT_LINES,
  };
}

export function createConsole(emit: Emit) {
  const cap = createLineCap(emit);
  const to =
    (stream: OutputLine["stream"]) =>
    (...args: unknown[]) => {
      if (!cap.full()) cap.push({ stream, text: formatArgs(args) });
    };
  return {
    log: to("stdout"),
    info: to("stdout"),
    debug: to("stdout"),
    warn: to("stderr"),
    error: to("stderr"),
  };
}

export const NO_PROMPT =
  "prompt() isn't available here: this page can't pause the program to wait for typing.";

/**
 * The worker's `prompt(message)`: shows `message` through `ask`, blocks until
 * the reader answers through `buffer`, echoes the exchange like a terminal,
 * and returns the answer. Throws when there's no buffer (the page isn't
 * cross-origin isolated) or the answer was refused.
 */
export function createPrompt(
  buffer: SharedArrayBuffer | undefined,
  ask: (prompt: string) => void,
  echo: (text: string) => void,
) {
  return function prompt(message: unknown = ""): string {
    if (!buffer) throw new Error(NO_PROMPT);
    const shown = String(message);
    ask(shown);
    const answer = waitForInput(buffer);
    // The browser's prompt() returns null when cancelled, but here no answer
    // means the run can't go on (input is off, as in exercise checks), so
    // stop with an error instead.
    if (answer === null)
      throw new Error(
        "prompt() got no answer: typing isn't available for this run.",
      );
    echo(shown + answer);
    return answer;
  };
}

/** Runs `code` against the global console; resolves with an error message, or undefined on success. */
export async function executeUserCode(
  code: string,
): Promise<string | undefined> {
  let fn;
  try {
    fn = compile(code);
  } catch (err) {
    return formatError(err, code);
  }
  try {
    await fn();
  } catch (err) {
    return formatError(err);
  }
}

type TimerScope = {
  setTimeout: typeof setTimeout;
  clearTimeout: typeof clearTimeout;
  setInterval: typeof setInterval;
  clearInterval: typeof clearInterval;
};

/**
 * Wraps the scope's timer functions to count pending timers. `idle()` resolves
 * once none are left (an interval that's never cleared runs until the timeout).
 */
export function trackTimers(scope: TimerScope) {
  const {
    setTimeout: set,
    clearTimeout: clear,
    setInterval: setEvery,
    clearInterval: clearEvery,
  } = scope;
  const pending = new Set<unknown>();
  let notify: (() => void) | undefined;
  const changed = () => {
    if (pending.size === 0) notify?.();
  };

  scope.setTimeout = ((
    handler: (...a: unknown[]) => void,
    ms?: number,
    ...args: unknown[]
  ) => {
    const id = set(() => {
      pending.delete(id);
      try {
        handler(...args);
      } finally {
        changed();
      }
    }, ms);
    pending.add(id);
    return id;
  }) as typeof setTimeout;
  scope.clearTimeout = ((id: Parameters<typeof clearTimeout>[0]) => {
    clear(id);
    pending.delete(id);
    changed();
  }) as typeof clearTimeout;
  scope.setInterval = ((...a: Parameters<typeof setInterval>) => {
    const id = setEvery(...a);
    pending.add(id);
    return id;
  }) as typeof setInterval;
  scope.clearInterval = ((id: Parameters<typeof clearInterval>[0]) => {
    clearEvery(id);
    pending.delete(id);
    changed();
  }) as typeof clearInterval;

  return {
    /** Resolves when no timers are pending, after one more macrotask so unhandled rejections surface. */
    idle(): Promise<void> {
      return new Promise<void>((resolve) => {
        notify = () => set(resolve, 0);
        changed();
      });
    },
  };
}

/** "TypeError: x is not a function (line 3)", with the line relative to the user's code. */
export function formatError(err: unknown, code?: string): string {
  if (!(err instanceof Error)) return `Uncaught ${formatValue(err)}`;
  const line =
    err instanceof SyntaxError && code !== undefined
      ? syntaxErrorLine(err, code)
      : runtimeErrorLine(err);
  return `${err.name}: ${err.message}${line ? ` (line ${line})` : ""}`;
}

let headerLines: number | undefined;

/** Lines the engine puts before the function body (e.g. "async function anonymous(\n) {"). */
function getHeaderLines(): number {
  if (headerLines === undefined) {
    // The spec makes a dynamic function's toString() the exact source the engine compiled.
    const marker = "/*body*/";
    const source = compile(marker).toString();
    headerLines =
      source.slice(0, source.indexOf(marker)).split("\n").length - 1;
  }
  return headerLines;
}

function stackLine(err: unknown): number | undefined {
  const stack = err instanceof Error ? err.stack : undefined;
  const match = stack?.match(/user-code\.js:(\d+)/);
  return match ? Number(match[1]) : undefined;
}

export function runtimeErrorLine(err: Error): number | undefined {
  const line = stackLine(err);
  if (line === undefined) return undefined;
  const relative = line - getHeaderLines();
  return relative > 0 ? relative : undefined;
}

/**
 * Engines don't report where a syntax error in `new Function` is, so find the
 * shortest prefix of lines that fails with the same message.
 */
export function syntaxErrorLine(
  err: SyntaxError,
  code: string,
): number | undefined {
  const lines = code.split("\n");
  // A missing "}" makes every prefix fail the same way (the engine reports the
  // end of input or its own wrapper's ")"), so the best answer is the last line.
  if (/end of (input|script)/i.test(err.message) || closesWithBraces(code))
    return lines.length;
  const limit = Math.min(lines.length, MAX_SYNTAX_SCAN_LINES);
  for (let n = 1; n <= limit; n++) {
    try {
      compile(lines.slice(0, n).join("\n"));
    } catch (e) {
      if (e instanceof SyntaxError && e.message === err.message) return n;
    }
  }
  return undefined;
}

/** Whether adding a few closing braces makes the code compile. */
function closesWithBraces(code: string): boolean {
  for (let braces = "\n}"; braces.length <= 20; braces += "}") {
    try {
      compile(code + braces);
      return true;
    } catch {
      // Try one more brace.
    }
  }
  return false;
}
