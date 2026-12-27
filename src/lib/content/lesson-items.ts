import type { LessonItems } from "./lesson-plugins";
import { type LessonSummary, readLessonSource } from "./loader";
import { compileLesson } from "./mdx";

const cache = new Map<string, Promise<LessonItems>>();

/**
 * A curriculum lesson's exercises and quiz questions, from the same compile
 * as its page; cached outside development.
 */
export function getLessonItems(lesson: LessonSummary): Promise<LessonItems> {
  const cached = cache.get(lesson.file);
  if (cached) return cached;
  const items = compileLesson(
    readLessonSource(lesson),
    `content/${lesson.file}`,
    { highlight: false },
  ).then(({ items }) => items);
  if (process.env.NODE_ENV !== "development") {
    cache.set(lesson.file, items);
    // Let the next request try again instead of reusing the failure.
    items.catch(() => cache.delete(lesson.file));
  }
  return items;
}
