/**
 * Answers a program's input() or prompt() from the output the lesson expects,
 * which shows each exchange as the prompt followed by what the reader typed.
 * `printed` is everything the program has printed so far: the lines it covers
 * aren't answers, and an unfinished last line (print("Name: ", end="")) is
 * part of the prompt. Each prompt takes the first line after those, and after
 * the last answer, that starts with it, so a run reads its answers in order.
 * Returns undefined when no line matches.
 *
 * No imports, so the JavaScript runner's preamble can require it directly.
 */
export function createAnswerer(expected: string) {
  const lines = expected.split("\n");
  let next = 0;
  return (prompt: string, printed = ""): string | undefined => {
    const lineStart = printed.lastIndexOf("\n") + 1;
    const shown = printed.slice(lineStart) + prompt;
    const printedLines = printed.slice(0, lineStart).split("\n").length - 1;
    const from = Math.max(next, printedLines);
    const at = lines.findIndex(
      (line, i) =>
        i >= from &&
        // A line that's only the prompt is an empty answer, unless the
        // prompt is just whitespace or nothing at all, which every line
        // starts with.
        ((line.startsWith(shown) && line !== shown.trimEnd()) ||
          (shown !== "" && line === shown)),
    );
    if (at === -1) return undefined;
    next = at + 1;
    return lines[at].slice(shown.length);
  };
}
