import { createHash } from "node:crypto";

/**
 * SHA-256 (hex) of a question's options (their MDX source) and which are
 * correct. The page carries it so the server can spot an answer from an
 * outdated tab, and saved answers store it so one given before the options
 * changed (even just their order) isn't restored or counted. Server only.
 */
export function answerKeyHash(
  options: readonly string[],
  correct: readonly number[],
): string {
  return createHash("sha256")
    .update(JSON.stringify([options, correct]))
    .digest("hex");
}
