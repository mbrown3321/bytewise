/** Shared contract for the code runners (JavaScript in a Web Worker, Python in Pyodide). */

export type OutputLine = { stream: "stdout" | "stderr"; text: string };

export type RunResult = {
  status: "ok" | "error" | "timeout";
  /** Human-readable error, with the line number relative to the user's code when known. */
  error?: string;
};

export type RunOptions = {
  /** Called once per console call, in order, while the code runs. */
  onOutput(line: OutputLine): void;
  /** Wall-clock limit; the run is stopped and reported as `timeout` after it. */
  timeoutMs: number;
  /** Aborting stops the run; it resolves as `error` with "Run cancelled". */
  signal?: AbortSignal;
  // Later hooks (e.g. `onInput` for Python's input()) are added here as optional fields.
};

export interface Runner {
  /** Runs `code` in isolation: no state carries over between runs. */
  run(code: string, options: RunOptions): Promise<RunResult>;
  /** Releases any resources (workers, interpreters). */
  dispose(): void;
}
