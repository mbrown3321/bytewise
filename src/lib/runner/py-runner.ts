import { createInputBuffer, writeInput } from "./input-channel";
import {
  CANCELLED,
  failedToStart,
  timedOut,
  type PyRunRequest,
  type PyWorkerMessage,
  type WorkerLike,
} from "./protocol";
import type { RunOptions, RunResult, Runner } from "./types";

export type PyWorkerLike = WorkerLike<PyRunRequest, PyWorkerMessage>;

export interface PyRunner extends Runner {
  /** Starts downloading Pyodide ahead of the first run; resolves once it's loaded (or failed to). */
  preload(): Promise<void>;
}

/** How long downloading and starting Pyodide may take before the run gives up. */
export const LOAD_TIMEOUT_MS = 120_000;

function createPyWorker(): PyWorkerLike {
  return new Worker(new URL("./py.worker.ts", import.meta.url), {
    type: "module",
    name: "py-runner",
  });
}

type Warm = {
  worker: PyWorkerLike;
  /** Resolves with undefined once Pyodide is loaded, or with the load error. */
  ready: Promise<string | undefined>;
  loaded: boolean;
  /** Resolves `ready` with an error, for a worker stopped while loading. */
  stopLoading: (error: string) => void;
  /** The active run's message handler. */
  handle?: (message: PyWorkerMessage) => void;
};

/**
 * Runs Python with Pyodide in a Web Worker. Pyodide loads on the first run (or
 * `preload()`) and the worker stays warm between runs, with fresh globals each
 * time; a timeout or cancel terminates it and the next run starts a new one.
 *
 * `input()` blocks the worker on a SharedArrayBuffer until `onInput` answers,
 * which needs a cross-origin isolated page. Waiting for an answer doesn't count
 * toward the timeout. Browser-only.
 */
export function createPyRunner(
  createWorker: () => PyWorkerLike = createPyWorker,
  isIsolated: () => boolean = () => globalThis.crossOriginIsolated === true,
): PyRunner {
  let warm: Warm | undefined;
  let cancelActive: (() => void) | undefined;

  function discard(w: Warm) {
    w.worker.terminate();
    if (warm === w) warm = undefined;
    // So a pending preload() doesn't wait forever (no-op once loaded).
    w.stopLoading("The Python runner was stopped");
  }

  /** The warm worker, started if needed; a RunResult if it can't start. */
  function getWarm(): Warm | RunResult {
    if (warm) return warm;
    let worker: PyWorkerLike;
    try {
      worker = createWorker();
    } catch (err) {
      return failedToStart("Python runner", err);
    }
    // `ready` is filled in below; its listeners need `w` itself.
    const w = { worker, loaded: false } as Warm;
    w.ready = new Promise<string | undefined>((resolve) => {
      w.stopLoading = resolve;
      const fail = (error: string) => {
        // The worker may be in any state now, so never reuse it.
        resolve(error);
        discard(w);
      };
      worker.addEventListener(
        "message",
        (event: MessageEvent<PyWorkerMessage>) => {
          const message = event.data;
          if (message.type === "ready") {
            w.loaded = true;
            resolve(undefined);
          } else if (message.type === "load-error") fail(message.error);
          else w.handle?.(message);
        },
      );
      worker.addEventListener("error", (event: ErrorEvent) => {
        event.preventDefault?.();
        const error = event.message || "The Python runner failed to start";
        fail(error);
        w.handle?.({ type: "done", error });
      });
    });
    return (warm = w);
  }

  function run(
    code: string,
    { onOutput, onInput, onStatus, timeoutMs, signal }: RunOptions,
  ): Promise<RunResult> {
    if (signal?.aborted) return Promise.resolve(CANCELLED);
    // One program at a time: a new run stops the one before it.
    cancelActive?.();

    const w = getWarm();
    if (!("worker" in w)) return Promise.resolve(w);

    return new Promise<RunResult>((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let remaining = timeoutMs;
      let startedAt = 0;
      let posted = false;

      const settle = (result: RunResult, keepWorker = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
        if (cancelActive === cancel) cancelActive = undefined;
        w.handle = undefined;
        if (!keepWorker) discard(w);
        resolve(result);
      };
      // Before the code is posted the worker is only loading Pyodide; keep it
      // so the next run doesn't download it again.
      const cancel = () => settle(CANCELLED, !posted);
      signal?.addEventListener("abort", cancel);
      cancelActive = cancel;

      const startTimer = () => {
        startedAt = Date.now();
        timer = setTimeout(() => settle(timedOut(timeoutMs)), remaining);
      };
      const pauseTimer = () => {
        clearTimeout(timer);
        remaining -= Date.now() - startedAt;
      };

      /** Gets the reader's answer (null refuses it) with the clock stopped. */
      const answer = async (input: SharedArrayBuffer, prompt: string) => {
        pauseTimer();
        const text = (await onInput?.(prompt).catch(() => null)) ?? null;
        if (settled) return;
        try {
          writeInput(input, text);
        } catch (err) {
          // The worker would wait forever otherwise.
          settle({
            status: "error",
            error: `Couldn't pass the input to Python: ${String(err)}`,
          });
          return;
        }
        startTimer();
      };

      if (!w.loaded) {
        onStatus?.("loading");
        timer = setTimeout(
          () =>
            settle({
              status: "error",
              error:
                "Python took too long to load. Check your connection and try again.",
            }),
          LOAD_TIMEOUT_MS,
        );
      }

      void w.ready.then((loadError) => {
        if (settled) return;
        clearTimeout(timer);
        if (loadError !== undefined) {
          settle({
            status: "error",
            error: `Python failed to load: ${loadError}`,
          });
          return;
        }
        const input = isIsolated() ? createInputBuffer() : undefined;
        w.handle = (message) => {
          if (message.type === "output") onOutput(message.line);
          else if (message.type === "done") {
            settle(
              message.error === undefined
                ? { status: "ok" }
                : { status: "error", error: message.error },
              true,
            );
          } else if (message.type === "input" && input)
            void answer(input, message.prompt);
        };
        onStatus?.("running");
        startTimer();
        posted = true;
        w.worker.postMessage({
          type: "run",
          code,
          input,
        } satisfies PyRunRequest);
      });
    });
  }

  return {
    run,
    preload() {
      const w = getWarm();
      return "worker" in w ? w.ready.then(() => undefined) : Promise.resolve();
    },
    dispose() {
      cancelActive?.();
      if (warm) discard(warm);
    },
  };
}
