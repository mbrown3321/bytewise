import { parentPort } from "node:worker_threads";
import { loadPyodide } from "pyodide";
import { HARNESS } from "@/lib/runner/py-harness";
import { createAnswerer } from "./answers";

/*
 * The thread the lesson checker's Python runs on. Python blocks its thread
 * while it runs, so python.ts keeps the time and terminates this worker when
 * a program goes on too long. Output is sent as it's written, so what the
 * program printed isn't lost then.
 */

export type PythonRequest = { code: string; expected: string };

export type PythonMessage =
  /** Pyodide has loaded; runs can start. */
  | { type: "ready" }
  | { type: "output"; text: string }
  /** The run is over. */
  | { type: "done" };

/** Output kept per run, so an endless loop that prints can't fill memory. */
const MAX_OUTPUT_CHARS = 1_000_000;

/** Where lessons say their Python programs live, as tracebacks show it. */
const FILE = JSON.stringify("/home/you/hello.py");

// Runs a program the way `python3 hello.py` would, with the site's harness so
// asyncio works as it does in the browser: a traceback trimmed to the
// reader's own frames (so none for a syntax error in the program), and exit()
// ends it quietly.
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
    except BaseException as error:
        sys.stdout.flush()
        report = traceback.TracebackException.from_exception(error)
        _own_frames(report, set())
        print("".join(report.format()), end="", file=sys.stderr)
    finally:
        scope.clear()
        _finish()
`;

// Sends output on as soon as it's written: a program that's stopped can't flush
// an unfinished line. Runs before the harness, which keeps these streams.
const UNBUFFERED = `
import io, sys
sys.stdout, sys.stderr = (
    io.TextIOWrapper(io.FileIO(fd, "w", closefd=False), encoding="utf-8", errors=errors, write_through=True)
    for fd, errors in ((1, "strict"), (2, "backslashreplace"))
)
`;

const post = (message: PythonMessage) => parentPort!.postMessage(message);

const pyodide = await loadPyodide({
  env: { HOME: "/home/you", PYTHON_COLORS: "0" },
});
let output = "";
let answer: ReturnType<typeof createAnswerer> = () => undefined;

function print(text: string) {
  if (output.length >= MAX_OUTPUT_CHARS) return;
  output += text;
  if (output.length >= MAX_OUTPUT_CHARS)
    text += `\n[output cut off after ${MAX_OUTPUT_CHARS} characters]\n`;
  post({ type: "output", text });
}

const decoder = new TextDecoder();
const writer = {
  // As in a terminal, and on the site.
  isatty: true,
  write(buffer: Uint8Array) {
    print(decoder.decode(buffer, { stream: true }));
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
  print(`${prompt}${text}\n`);
  return [true, text];
});
pyodide.runPython(UNBUFFERED);
pyodide.runPython(HARNESS);
pyodide.runPython(DRIVER);
const checkRun = pyodide.globals.get("_check_run");

parentPort!.on("message", ({ code, expected }: PythonRequest) => {
  output = "";
  answer = createAnswerer(expected);
  checkRun(code);
  post({ type: "done" });
});
post({ type: "ready" });
