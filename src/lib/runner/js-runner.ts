import {
  CANCELLED,
  failedToStart,
  timedOut,
  type RunRequest,
  type WorkerLike,
  type WorkerMessage,
} from "./protocol";
import type { RunOptions, RunResult, Runner } from "./types";

export type { WorkerLike } from "./protocol";

function createJsWorker(): WorkerLike {
  return new Worker(new URL("./js.worker.ts", import.meta.url), {
    type: "module",
    name: "js-runner",
  });
}

/**
 * Runs JavaScript in a dedicated Web Worker. Every run gets a fresh worker that
 * is terminated afterwards, so runs can't share state and an infinite loop is
 * stopped by the timeout without freezing the page. Browser-only.
 */
export function createJsRunner(
  createWorker: () => WorkerLike = createJsWorker,
): Runner {
  const active = new Set<() => void>();

  function run(
    code: string,
    { onOutput, onStatus, timeoutMs, signal }: RunOptions,
  ): Promise<RunResult> {
    if (signal?.aborted) return Promise.resolve(CANCELLED);

    return new Promise<RunResult>((resolve) => {
      let worker: WorkerLike;
      try {
        worker = createWorker();
      } catch (err) {
        resolve(failedToStart("code runner", err));
        return;
      }

      const settle = (result: RunResult) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
        active.delete(cancel);
        worker.terminate();
        resolve(result);
      };
      const cancel = () => settle(CANCELLED);
      const timer = setTimeout(() => settle(timedOut(timeoutMs)), timeoutMs);
      signal?.addEventListener("abort", cancel);
      active.add(cancel);

      worker.addEventListener(
        "message",
        (event: MessageEvent<WorkerMessage>) => {
          const message = event.data;
          if (!active.has(cancel)) return;
          if (message.type === "output") onOutput(message.line);
          else if (message.type === "done") {
            settle(
              message.error === undefined
                ? { status: "ok" }
                : { status: "error", error: message.error },
            );
          }
        },
      );
      worker.addEventListener("error", (event: ErrorEvent) => {
        event.preventDefault?.();
        settle({
          status: "error",
          error: event.message || "The code runner failed to start",
        });
      });

      onStatus?.("running");
      worker.postMessage({ type: "run", code } satisfies RunRequest);
    });
  }

  return {
    run,
    dispose() {
      for (const cancel of [...active]) cancel();
    },
  };
}
