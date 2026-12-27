import { Worker } from "node:worker_threads";
import { loadPyodide } from "pyodide";
import { HARNESS } from "@/lib/runner/py-harness";
import { createAnswerer } from "./answers";

/** Where lessons say their Python programs live, as tracebacks show it. */
export const PYTHON_FILE = "/home/you/hello.py";
const FILE = JSON.stringify(PYTHON_FILE);

/** How long a program may run before it's stopped, as JavaScript is. */
const TIMEOUT_MS = 10_000;

// Runs a program the way `python3 hello.py` would, with the site's harness so
// asyncio works as it does in the browser: a traceback trimmed to the
// reader's own frames (so none for a syntax error in the program), and exit()
// ends it quietly. Returns True if the run was stopped for taking too long.
const DRIVER = `
import linecache, sys, traceback

def _own_frames(exception, seen):
    # Keeps only the program's frames, in this exception and those it chains to.
    if exception is None or id(exception) in seen:
        return
    seen.add(id(exception))
    exception.stack = traceback.StackSummary.from_list(
        [frame for frame in exception.stack if frame.filename == ${FILE}]
    )
    _own_frames(exception.__cause__, seen)
    _own_frames(exception.__context__, seen)
    for inner in exception.exceptions or ():
        _own_frames(inner, seen)

def _check_run(code):
    scope = _prepare(code)
    scope["__file__"] = ${FILE}
    # Lets tracebacks show the program's lines.
    linecache.cache[${FILE}] = (len(code), None, code.splitlines(True), ${FILE})
    try:
        exec(compile(code, ${FILE}, "exec"), scope)
    except SystemExit as error:
        # Like Python: exit("message") prints it, exit(1) prints nothing.
        if error.code is not None and not isinstance(error.code, int):
            print(error.code, file=sys.stderr)
    except KeyboardInterrupt:
        return True
    except BaseException as error:
        sys.stdout.flush()
        report = traceback.TracebackException.from_exception(error)
        _own_frames(report, set())
        print("".join(report.format()), end="", file=sys.stderr)
    finally:
        scope.clear()
        _finish()
    return False
`;

// Python can't be stopped from the thread it runs on, so this thread sets
// Pyodide's interrupt flag (a SIGINT, which raises KeyboardInterrupt) once a
// run has gone on too long. `state` counts runs started and finished, so
// it's odd while one is running.
const WATCHDOG = `
const { workerData } = require("node:worker_threads");
const state = new Int32Array(workerData.state);
const interrupt = new Uint8Array(workerData.interrupt);
for (;;) {
  const run = Atomics.load(state, 0);
  if (run % 2 === 1 && Atomics.wait(state, 0, run, workerData.timeout) === "timed-out") {
    interrupt[0] = 2;
    Atomics.wait(state, 0, run);
  } else if (run % 2 === 0) {
    Atomics.wait(state, 0, run);
  }
}
`;

export type PythonRunner = {
  /**
   * Runs `code` and returns everything it printed, stdout and stderr in the
   * order written. input() takes its answers from `expected`. A run that
   * goes on too long is stopped, and says so at the end.
   */
  run(code: string, expected?: string): string;
  dispose(): void;
};

/** Loads Pyodide (a few seconds) for any number of runs. */
export async function createPythonRunner({
  timeoutMs = TIMEOUT_MS,
} = {}): Promise<PythonRunner> {
  const pyodide = await loadPyodide({
    env: { HOME: "/home/you", PYTHON_COLORS: "0" },
  });
  let output = "";
  let answer: ReturnType<typeof createAnswerer> = () => undefined;
  const decoder = new TextDecoder();
  const writer = {
    // A TTY makes Python line-buffer, so stdout and stderr interleave.
    isatty: true,
    write(buffer: Uint8Array) {
      output += decoder.decode(buffer, { stream: true });
      return buffer.length;
    },
  };
  pyodide.setStdout(writer);
  pyodide.setStderr(writer);
  pyodide.setStdin({ error: true });
  pyodide.globals.set("read_input", (prompt: string) => {
    const text = answer(prompt, output);
    if (text === undefined)
      return [false, `The expected output has no answer for ${prompt}`];
    // Echo the exchange, as a terminal would show it.
    output += `${prompt}${text}\n`;
    return [true, text];
  });
  pyodide.runPython(HARNESS);
  pyodide.runPython(DRIVER);
  const checkRun = pyodide.globals.get("_check_run");

  const interrupt = new Uint8Array(new SharedArrayBuffer(1));
  const state = new Int32Array(new SharedArrayBuffer(4));
  pyodide.setInterruptBuffer(interrupt);
  const watchdog = new Worker(WATCHDOG, {
    eval: true,
    workerData: {
      state: state.buffer,
      interrupt: interrupt.buffer,
      timeout: timeoutMs,
    },
  });
  watchdog.unref();
  const tick = () => {
    Atomics.add(state, 0, 1);
    Atomics.notify(state, 0);
  };

  return {
    run(code, expected = "") {
      output = "";
      answer = createAnswerer(expected);
      interrupt[0] = 0;
      tick();
      let stopped: boolean;
      try {
        stopped = checkRun(code);
      } finally {
        tick();
      }
      return stopped
        ? `${output}[stopped after ${timeoutMs / 1000} seconds]\n`
        : output;
    },
    dispose() {
      void watchdog.terminate();
    },
  };
}
