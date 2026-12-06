import type { OutputLine } from "./types";

/** Main thread -> worker. */
export type RunRequest = { type: "run"; code: string };

/** Worker -> main thread. */
export type WorkerMessage =
  | { type: "output"; line: OutputLine }
  | { type: "done"; error?: string };
