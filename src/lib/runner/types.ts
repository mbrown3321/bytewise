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
  /**
   * Answers the program's request for a line of input (Python's `input()` or
   * JavaScript's `prompt()`).
   * Time spent waiting for the answer doesn't count toward `timeoutMs`.
   * Without it, `input()` and `prompt()` stop the program with an error.
   */
  onInput?(prompt: string): Promise<string>;
  /**
   * Reports what the runner is doing: `loading` while it downloads its
   * interpreter (Python's first run), then `running` once the code starts and
   * the timeout begins.
   */
  onStatus?(status: "loading" | "running"): void;
};

export interface Runner {
  /** Runs `code` in isolation: no state carries over between runs. */
  run(code: string, options: RunOptions): Promise<RunResult>;
  /** Releases any resources (workers, interpreters). */
  dispose(): void;
}
