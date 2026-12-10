import { createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import { type LessonSummary, readLessonSource } from "./loader";
import { type QuizAnswerKey, remarkQuiz } from "./remark-quiz";

export type { QuizAnswerKey };

/**
 * The quiz questions in a lesson's MDX, by id, in document order: what the
 * server needs to grade an answer. Uses remarkQuiz, as the page does, so it
 * throws for the same invalid ids, naming the file and line.
 */
export function parseQuizzes(
  source: string,
  path = "lesson",
): Map<string, QuizAnswerKey> {
  const file = createProcessor({
    remarkPlugins: [remarkGfm, remarkQuiz],
  }).processSync({ value: source, path });
  return file.data.quizzes ?? new Map();
}

const cache = new Map<string, Map<string, QuizAnswerKey>>();

/** A curriculum lesson's quiz questions; cached outside development. */
export function getLessonQuizzes(
  lesson: LessonSummary,
): Map<string, QuizAnswerKey> {
  const cached = cache.get(lesson.file);
  if (cached) return cached;
  const quizzes = parseQuizzes(
    readLessonSource(lesson),
    `content/${lesson.file}`,
  );
  if (process.env.NODE_ENV !== "development") cache.set(lesson.file, quizzes);
  return quizzes;
}

/** Whether `selected` (option indexes) is exactly the correct options. */
export function isCorrect(key: QuizAnswerKey, selected: readonly number[]) {
  const chosen = new Set(selected);
  return (
    chosen.size === key.correct.length &&
    key.correct.every((index) => chosen.has(index))
  );
}
