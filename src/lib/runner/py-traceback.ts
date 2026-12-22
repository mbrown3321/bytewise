/** The file name the Python worker compiles the reader's code under. */
export const USER_FILE = "main.py";

const FRAME = /^ {2}File "(.*)", line (\d+)/;
const HEADER = "Traceback (most recent call last):";
const GROUP_HEADER = "  + Exception Group Traceback (most recent call last):";
// The left edge Python draws around an exception group, e.g. from a TaskGroup.
// It gets deeper for each nested exception; separators are all edge.
const MARGIN = /^ +(?:\| ?|\+ |\+-.*$)/;
const OUTER_MARGIN = "  | ".length;

export type TrimmedTraceback = {
  /** The traceback with only the reader's frames, as Python would print it. */
  text: string;
  /** "NameError: name 'x' is not defined (line 3)", for RunResult.error. */
  summary: string;
};

/**
 * Drops the frames that belong to Pyodide and the worker's harness (and to
 * library code the reader called), keeping those in the reader's file so the
 * traceback points at their own lines. Handles chained exceptions and exception
 * groups; a group's summary is the group itself, not the exceptions inside it.
 */
export function trimTraceback(traceback: string): TrimmedTraceback {
  const kept: { margin: string; body: string }[] = [];
  let last = "Error";
  let lastUserLine: number | undefined;
  let inGroup = false;
  let inFrame = false;
  let keepFrame = false;

  for (const line of traceback.replace(/\s+$/, "").split("\n")) {
    // Only look for a margin inside a group: a source line can start with "|" too.
    if (line === GROUP_HEADER) inGroup = true;
    const margin = inGroup ? (MARGIN.exec(line)?.[0] ?? "") : "";
    if (margin === "") inGroup = false;
    const body = line.slice(margin.length);
    const outer = margin.length <= OUTER_MARGIN;

    const frame = FRAME.exec(body);
    if (frame) {
      inFrame = true;
      keepFrame = frame[1] === USER_FILE;
      if (keepFrame && outer) lastUserLine = Number(frame[2]);
    } else if (!(inFrame && body.startsWith("    "))) {
      // Not part of a frame: a header, the exception, or a chaining message.
      inFrame = keepFrame = false;
      kept.push({ margin, body });
      if (outer && body.trim() !== "") last = body;
      continue;
    }
    // A frame's first line, or its indented source line and caret markers.
    if (keepFrame) kept.push({ margin, body });
  }

  // A header with none of the reader's frames under it says nothing.
  const text = kept
    .filter(
      ({ body }, i) => body !== HEADER || FRAME.test(kept[i + 1]?.body ?? ""),
    )
    .map(({ margin, body }) => margin + body)
    .join("\n");
  return {
    text,
    summary:
      lastUserLine === undefined ? last : `${last} (line ${lastUserLine})`,
  };
}
