import type { RunRequest, WorkerMessage } from "./protocol";
import type { RunOptions, RunResult, Runner } from "./types";

/** The slice of the Worker API the runner uses, so tests can pass a fake. */
export interface WorkerLike {
  postMessage(message: RunRequest): void;
  terminate(): void;
  addEventListener(type: "message", listener: (event: MessageEvent<WorkerMessage>) => void): void;
  addEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
}

function createJsWorker(): WorkerLike {
  return new Worker(new URL("./js.worker.ts", import.meta.url), { type: "module", name: "js-runner" });
}

/**
 * Runs JavaScript in a dedicated Web Worker. Every run gets a fresh worker that
 * is terminated afterwards, so runs can't share state and an infinite loop is
 * stopped by the timeout without freezing the page. Browser-only.
 */
export function createJsRunner(createWorker: () => WorkerLike = createJsWorker): Runner {
  const active = new Set<() => void>();

  function run(code: string, { onOutput, timeoutMs, signal }: RunOptions): Promise<RunResult> {
    if (signal?.aborted) return Promise.resolve({ status: "error", error: "Run cancelled" });

    return new Promise<RunResult>((resolve) => {
      let worker: WorkerLike;
      try {
        worker = createWorker();
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        resolve({ status: "error", error: `The code runner failed to start: ${reason}` });
        return;
      }

      const settle = (result: RunResult) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
        active.delete(cancel);
        worker.terminate();
        resolve(result);
      };
      const cancel = () => settle({ status: "error", error: "Run cancelled" });
      const timer = setTimeout(
        () => settle({ status: "timeout", error: `Stopped after ${timeoutMs / 1000}s: the code took too long (is there an infinite loop?)` }),
        timeoutMs,
      );
      signal?.addEventListener("abort", cancel);
      active.add(cancel);

      worker.addEventListener("message", (event: MessageEvent<WorkerMessage>) => {
        const message = event.data;
        if (!active.has(cancel)) return;
        if (message.type === "output") onOutput(message.line);
        else if (message.type === "done") {
          settle(message.error === undefined ? { status: "ok" } : { status: "error", error: message.error });
        }
      });
      worker.addEventListener("error", (event: ErrorEvent) => {
        event.preventDefault?.();
        settle({ status: "error", error: event.message || "The code runner failed to start" });
      });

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
