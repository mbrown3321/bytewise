// Pure helpers for type-along code blocks (<CodeTabs type>), where the reader
// types the example out instead of reading it.

const lines = (code: string) => code.replace(/\r\n?/g, "\n").split("\n");

/**
 * Lines with trailing spaces removed, and no trailing blank lines. Leading
 * indentation counts, because it's part of a Python program's meaning.
 */
function normalize(code: string) {
  const result = lines(code).map((line) => line.trimEnd());
  while (result.length > 0 && result.at(-1) === "") result.pop();
  return result;
}

/**
 * Whether the reader typed the target program. Trailing spaces on a line and
 * blank lines at the end don't count; everything else, including indentation
 * and case, must match.
 */
export function matchesTarget(typed: string, target: string): boolean {
  return normalize(typed).join("\n") === normalize(target).join("\n");
}

export type Ghost = {
  /**
   * For each typed line, the rest of the target line to show faintly after
   * it, or null when the line doesn't match the start of its target line.
   */
  suffixes: (string | null)[];
  /** Target lines below the last typed line. */
  rest: string[];
};

/** The faint target text to show around what the reader has typed so far. */
export function ghostText(typed: string, target: string): Ghost {
  const want = normalize(target);
  const have = lines(typed);
  const suffixes = have.map((line, index) => {
    const goal = want[index] ?? "";
    if (goal.startsWith(line)) return goal.slice(line.length);
    // Trailing spaces are forgiven, as in matchesTarget.
    return goal === line.trimEnd() ? "" : null;
  });
  return { suffixes, rest: want.slice(have.length) };
}
