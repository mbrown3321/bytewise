import type { OutputLine, RunResult } from "./types";

/** Main thread -> worker. */
export type RunRequest = { type: "run"; code: string };

/** Worker -> main thread. */
export type WorkerMessage =
  { type: "output"; line: OutputLine } | { type: "done"; error?: string };

/**
 * Main thread -> Python worker. `input` is the SharedArrayBuffer that input()
 * blocks on, absent when the page isn't cross-origin isolated.
 */
export type PyRunRequest = {
  type: "run";
  code: string;
  input?: SharedArrayBuffer;
};

/** Python worker -> main thread. */
export type PyWorkerMessage =
  | WorkerMessage
  /** Pyodide finished loading; runs can start. */
  | { type: "ready" }
  /** Pyodide failed to load; the worker is unusable. */
  | { type: "load-error"; error: string }
  /** input() is waiting; answer through the input buffer. */
  | { type: "input"; prompt: string };

/** The slice of the Worker API the runners use, so tests can pass a fake. */
export interface WorkerLike<Request = RunRequest, Message = WorkerMessage> {
  postMessage(message: Request): void;
  terminate(): void;
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<Message>) => void,
  ): void;
  addEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
}

export const CANCELLED: RunResult = { status: "error", error: "Run cancelled" };

export function timedOut(timeoutMs: number): RunResult {
  return {
    status: "timeout",
    error: `Stopped after ${timeoutMs / 1000}s: the code took too long (is there an infinite loop?)`,
  };
}

export function failedToStart(runner: string, err: unknown): RunResult {
  const reason = err instanceof Error ? err.message : String(err);
  return { status: "error", error: `The ${runner} failed to start: ${reason}` };
}
