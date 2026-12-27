/**
 * Answers a program's input() or prompt() from the output the lesson expects,
 * which shows each exchange as the prompt followed by what the reader typed.
 * Each prompt takes the first line at or after the last answer that starts
 * with it, so a run reads its answers in order. Returns undefined when no line
 * matches.
 *
 * No imports, so the JavaScript runner's preamble can require it directly.
 */
export function createAnswerer(expected: string) {
  const lines = expected.split("\n");
  return (prompt: string): string | undefined => {
    const at = lines.findIndex(
      (line) =>
        // A line that's only the prompt is an empty answer, unless the
        // prompt is just whitespace or nothing at all, which every line
        // starts with.
        (line.startsWith(prompt) && line !== prompt.trimEnd()) ||
        (prompt !== "" && line === prompt),
    );
    if (at === -1) return undefined;
    const answer = lines[at].slice(prompt.length);
    lines.splice(0, at + 1);
    return answer;
  };
}
