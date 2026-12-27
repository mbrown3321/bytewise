import { Worker } from "node:worker_threads";
import type { PythonMessage, PythonRequest } from "./python-worker";

/** How long a program may run before it's stopped, as JavaScript is. */
const TIMEOUT_MS = 10_000;

export type PythonRunner = {
  /**
   * Runs `code` and returns everything it printed, stdout and stderr in the
   * order written. input() takes its answers from `expected`. A run that
   * goes on too long, or crashes Python itself, says so at the end. One run
   * at a time.
   */
  run(code: string, expected?: string): Promise<string>;
  dispose(): void;
};

/** Starts a worker and waits for it to load Pyodide (a second or so). */
async function startWorker(): Promise<Worker> {
  const worker = new Worker(new URL("./python-worker.ts", import.meta.url), {
    // As in package.json's check:content: resolves the worker's `@/` imports.
    execArgv: [
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      "--import",
      new URL("../../../../scripts/ts-paths.mjs", import.meta.url).href,
    ],
    // Pyodide needs a bigger stack than Node gives by default (browsers give
    // more) to free a deeply nested object.
    resourceLimits: { stackSizeMb: 64 },
  });
  // Without a listener, a worker that fails between runs would end this
  // process. run() replaces one that has exited.
  worker.on("error", () => {});
  await receive(worker, (message) => message.type === "ready");
  return worker;
}

/**
 * Passes the worker's messages to `onMessage` until it returns true. Rejects
 * if the worker fails, and resolves to false if `timeoutMs` passes first.
 */
function receive(
  worker: Worker,
  onMessage: (message: PythonMessage) => boolean,
  timeoutMs?: number,
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const settle = (finish: () => void) => {
      clearTimeout(timer);
      worker.off("message", listener).off("error", fail).off("exit", exited);
      finish();
    };
    const listener = (message: PythonMessage) => {
      if (onMessage(message)) settle(() => resolve(true));
    };
    const fail = (error: unknown) => settle(() => reject(error));
    const exited = () => fail(new Error("The Python worker stopped."));
    const timer =
      timeoutMs === undefined
        ? undefined
        : setTimeout(() => settle(() => resolve(false)), timeoutMs);
    worker.on("message", listener).on("error", fail).on("exit", exited);
  });
}

/** Loads Pyodide for any number of runs. */
export async function createPythonRunner({
  timeoutMs = TIMEOUT_MS,
} = {}): Promise<PythonRunner> {
  let worker: Worker | undefined = await startWorker();

  return {
    async run(code, expected = "") {
      // A worker's threadId is -1 once it has exited.
      if (!worker || worker.threadId === -1) worker = await startWorker();
      let output = "";
      worker.postMessage({ code, expected } satisfies PythonRequest);
      let problem = `stopped after ${timeoutMs / 1000} seconds`;
      try {
        const finished = await receive(
          worker,
          (message) => {
            if (message.type === "output") output += message.text;
            return message.type === "done";
          },
          timeoutMs,
        );
        if (finished) return output;
      } catch (error) {
        problem = `Python crashed: ${error instanceof Error ? error.message : error}`;
      }
      // Interrupting Python isn't enough, as a program can catch that and
      // carry on. The next run starts a new worker.
      await worker.terminate();
      worker = undefined;
      return `${output}[${problem}]\n`;
    },
    dispose() {
      void worker?.terminate();
    },
  };
}
