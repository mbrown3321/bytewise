import type { QuizAnswerKey } from "./lesson-plugins";

/** Whether `selected` (option indexes) is exactly the correct options. */
export function isCorrect(key: QuizAnswerKey, selected: readonly number[]) {
  const chosen = new Set(selected);
  return (
    chosen.size === key.correct.length &&
    key.correct.every((index) => chosen.has(index))
  );
}
