/// <reference lib="webworker" />
import type { PyodideAPI } from "pyodide";
import type { PyProxy } from "pyodide/ffi";
import pyodidePackage from "pyodide/package.json";
import { waitForInput } from "./input-channel";
import type { PyWorkerMessage, RunRequest } from "./protocol";
import { HARNESS } from "./py-harness";
import { createOutput } from "./py-output";
import { USER_FILE, trimTraceback } from "./py-traceback";
import { blockGlobal, lockDown } from "./sandbox";

// Pyodide is self-hosted: scripts/copy-pyodide.mjs copies it from the `pyodide`
// package into public/ under a versioned path. Same-origin files need no CORS
// or CORP to load under COEP, and the version always matches the types.
const INDEX_URL = new URL(
  `/pyodide/${pyodidePackage.version}/`,
  self.location.origin,
).href;

// The worker stays warm between runs (Pyodide is ~10 MB); the runner
// terminates it on timeout or cancel and starts a new one.
const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = scope.postMessage.bind(scope) as (
  message: PyWorkerMessage,
) => void;

const NO_INPUT =
  "input() isn't available here: this page can't pause the program to wait for typing.";

type Harness = {
  prepare(code: string): PyProxy;
  flush(): void;
  finish(): void;
};

const output = createOutput((line) => post({ type: "output", line }));
/** The current run's input() mailbox; undefined when the page isn't cross-origin isolated. */
let inputBuffer: SharedArrayBuffer | undefined;

function writer(stream: "stdout" | "stderr") {
  const decoder = new TextDecoder();
  return {
    // A TTY makes Python line-buffer, so output streams while a loop runs.
    isatty: true,
    write(buffer: Uint8Array) {
      output.write(stream, decoder.decode(buffer, { stream: true }));
      return buffer.length;
    },
  };
}

async function load(): Promise<{ pyodide: PyodideAPI; harness: Harness }> {
  // Turbopack starts workers through a classic-script bootstrap even with
  // `type: "module"`, and Pyodide refuses classic workers (it probes for
  // importScripts). Dynamic import() works in either kind, so hide
  // importScripts, which the worker has no other use for.
  blockGlobal(scope, "importScripts");
  const { loadPyodide } = (await import(
    /* webpackIgnore: true */ `${INDEX_URL}pyodide.mjs`
  )) as typeof import("pyodide");
  const pyodide = await loadPyodide({ indexURL: INDEX_URL });
  pyodide.setStdout(writer("stdout"));
  pyodide.setStderr(writer("stderr"));
  pyodide.setStdin({ error: true });
  pyodide.globals.set("read_input", readInput);
  pyodide.runPython(HARNESS);
  const harness: Harness = {
    prepare: pyodide.globals.get("_prepare"),
    flush: pyodide.globals.get("_flush"),
    finish: pyodide.globals.get("_finish"),
  };
  // After loading, since Pyodide fetches its own files.
  lockDown(scope);
  return { pyodide, harness };
}

const loaded = load().then(
  (value) => {
    post({ type: "ready" });
    return value;
  },
  (err: unknown) => {
    post({
      type: "load-error",
      error: err instanceof Error ? err.message : String(err),
    });
    return undefined;
  },
);

function readInput(prompt: string): [boolean, string] {
  const buffer = inputBuffer;
  if (!buffer) return [false, NO_INPUT];
  const shown = output.takePartial() + prompt;
  post({ type: "input", prompt: shown });
  const answer = waitForInput(buffer);
  if (answer === null)
    return [false, "input() was cancelled: there was nothing to read."];
  // Echo the exchange so the console reads like a terminal session.
  output.write("stdout", `${shown}${answer}\n`);
  return [true, answer];
}

scope.addEventListener("message", async (event: MessageEvent<RunRequest>) => {
  if (event.data?.type !== "run") return;
  const ready = await loaded;
  if (!ready) return;
  const { pyodide, harness } = ready;
  const { code } = event.data;
  inputBuffer = event.data.input;

  output.reset();
  let error: string | undefined;
  const globals = harness.prepare(code);
  try {
    pyodide.runPython(code, { globals, filename: USER_FILE });
  } catch (err) {
    // Show what the program printed before its traceback.
    flush(harness.flush);
    error = describeError(err);
  } finally {
    globals.destroy();
  }
  flush(harness.finish);
  post(error === undefined ? { type: "done" } : { type: "done", error });
});

/** Sends any unfinished output, after running the harness step that flushes Python's streams. */
function flush(step: () => void) {
  try {
    step();
  } catch {
    // Nothing more to show.
  }
  output.flush();
}

/**
 * Writes a Python traceback to stderr, trimmed to the reader's frames, and
 * returns its summary, or undefined if the program exited normally.
 */
function describeError(err: unknown): string | undefined {
  if (!(err instanceof Error)) return String(err);
  const type = (err as Error & { type?: string }).type;
  if (type === undefined) return err.message;
  // exit() and sys.exit(0) end the program normally.
  if (
    type === "SystemExit" &&
    /SystemExit(: (0|None|False))?\s*$/.test(err.message)
  )
    return undefined;
  const { text, summary } = trimTraceback(err.message);
  output.write("stderr", `${text}\n`);
  return summary;
}
