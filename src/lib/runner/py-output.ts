import { createLineCap } from "./execute";
import type { OutputLine } from "./types";

type Stream = OutputLine["stream"];

/** An unfinished line is shown once it reaches this length. */
export const MAX_PARTIAL_CHARS = 1000;

/**
 * Turns Python's stdout/stderr text into OutputLines: one per completed line,
 * capped at MAX_OUTPUT_LINES per run like the JavaScript console.
 */
export function createOutput(emit: (line: OutputLine) => void) {
  let cap = createLineCap(emit);
  const partial: Record<Stream, string> = { stdout: "", stderr: "" };

  return {
    write(stream: Stream, text: string) {
      // Past the cap, skip the string work: nothing more will be shown.
      if (cap.full()) return;
      const lines = (partial[stream] + text).split("\n");
      partial[stream] = lines.pop() ?? "";
      for (const line of lines) cap.push({ stream, text: line });
      // Show a long unfinished line (`print(".", end="")` in a loop) in pieces,
      // so it isn't lost on a timeout and doesn't grow without bound.
      while (partial[stream].length >= MAX_PARTIAL_CHARS && !cap.full()) {
        cap.push({ stream, text: partial[stream].slice(0, MAX_PARTIAL_CHARS) });
        partial[stream] = partial[stream].slice(MAX_PARTIAL_CHARS);
      }
    },
    /** Takes the unfinished stdout line, e.g. `print("Name: ", end="")` before input(). */
    takePartial(): string {
      const text = partial.stdout;
      partial.stdout = "";
      return text;
    },
    /** Emits any unfinished lines at the end of a run. */
    flush() {
      for (const stream of ["stdout", "stderr"] as const) {
        if (partial[stream] && !cap.full())
          cap.push({ stream, text: partial[stream] });
        partial[stream] = "";
      }
    },
    /** Starts the next run with a fresh line count. */
    reset() {
      cap = createLineCap(emit);
      partial.stdout = partial.stderr = "";
    },
  };
}
