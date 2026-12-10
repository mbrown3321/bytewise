/** The file name the Python worker compiles the reader's code under. */
export const USER_FILE = "main.py";

const FRAME = /^ {2}File "(.*)", line (\d+)/;
const HEADER = "Traceback (most recent call last):";

export type TrimmedTraceback = {
  /** The traceback with only the reader's frames, as Python would print it. */
  text: string;
  /** "NameError: name 'x' is not defined (line 3)", for RunResult.error. */
  summary: string;
};

/**
 * Drops the frames that belong to Pyodide and the worker's harness (and to
 * library code the reader called), keeping those in the reader's file so the
 * traceback points at their own lines. Handles chained exceptions.
 */
export function trimTraceback(traceback: string): TrimmedTraceback {
  const kept: string[] = [];
  let lastUserLine: number | undefined;
  let inFrame = false;
  let keepFrame = false;

  for (const line of traceback.replace(/\s+$/, "").split("\n")) {
    const frame = FRAME.exec(line);
    if (frame) {
      inFrame = true;
      keepFrame = frame[1] === USER_FILE;
      if (keepFrame) lastUserLine = Number(frame[2]);
    } else if (!(inFrame && line.startsWith("    "))) {
      // Not part of a frame: a header, the exception, or a chaining message.
      inFrame = keepFrame = false;
      kept.push(line);
      continue;
    }
    // A frame's first line, or its indented source line and caret markers.
    if (keepFrame) kept.push(line);
  }

  // A header with none of the reader's frames under it says nothing.
  const text = kept
    .filter((line, i) => line !== HEADER || FRAME.test(kept[i + 1] ?? ""))
    .join("\n");
  const last = kept.findLast((line) => line.trim() !== "") ?? "Error";
  return {
    text,
    summary:
      lastUserLine === undefined ? last : `${last} (line ${lastUserLine})`,
  };
}
