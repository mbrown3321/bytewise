import { loadPyodide } from "pyodide";
import { HARNESS } from "@/lib/runner/py-harness";
import { createAnswerer } from "./answers";

/** Where lessons say their Python programs live, as tracebacks show it. */
export const PYTHON_FILE = "/home/you/hello.py";

// Runs a program the way `python3 hello.py` would, with the site's harness so
// asyncio works as it does in the browser: a traceback trimmed to the
// reader's file (none at all for a syntax error), and exit() ends it quietly.
const DRIVER = `
import linecache, sys, traceback

def _check_run(code):
    scope = _prepare(code)
    scope["__file__"] = ${JSON.stringify(PYTHON_FILE)}
    # Lets tracebacks show the program's lines.
    linecache.cache[${JSON.stringify(PYTHON_FILE)}] = (len(code), None, code.splitlines(True), ${JSON.stringify(PYTHON_FILE)})
    try:
        exec(compile(code, ${JSON.stringify(PYTHON_FILE)}, "exec"), scope)
    except SystemExit as error:
        # Like Python: exit("message") prints it, exit(1) prints nothing.
        if error.code is not None and not isinstance(error.code, int):
            print(error.code, file=sys.stderr)
    except BaseException as error:
        sys.stdout.flush()
        if isinstance(error, SyntaxError):
            traceback.print_exception(error, limit=0)
        else:
            tb = error.__traceback__
            while tb and tb.tb_frame.f_code.co_filename != ${JSON.stringify(PYTHON_FILE)}:
                tb = tb.tb_next
            traceback.print_exception(error.with_traceback(tb))
    finally:
        scope.clear()
        _finish()
`;

export type PythonRunner = {
  /**
   * Runs `code` and returns everything it printed, stdout and stderr in the
   * order written. input() takes its answers from `expected`.
   */
  run(code: string, expected?: string): string;
};

/** Loads Pyodide (a few seconds) for any number of runs. */
export async function createPythonRunner(): Promise<PythonRunner> {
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
    const text = answer(prompt);
    if (text === undefined)
      return [false, `The expected output has no answer for ${prompt}`];
    // Echo the exchange, as a terminal would show it.
    output += `${prompt}${text}\n`;
    return [true, text];
  });
  pyodide.runPython(HARNESS);
  pyodide.runPython(DRIVER);
  const checkRun = pyodide.globals.get("_check_run");

  return {
    run(code, expected = "") {
      output = "";
      answer = createAnswerer(expected);
      checkRun(code);
      return output;
    },
  };
}
