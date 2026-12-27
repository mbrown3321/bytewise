import { type LessonItems, readLessonItems } from "./lesson-plugins";
import { type LessonSummary, readLessonSource } from "./loader";

const cache = new Map<string, LessonItems>();

/**
 * A curriculum lesson's exercises and quiz questions, read with the same
 * remark plugins as its page; cached outside development, so edits show up
 * in `npm run dev`.
 */
export function getLessonItems(lesson: LessonSummary): LessonItems {
  const cached = cache.get(lesson.file);
  if (cached) return cached;
  const items = readLessonItems(
    readLessonSource(lesson),
    `content/${lesson.file}`,
  );
  if (process.env.NODE_ENV !== "development") cache.set(lesson.file, items);
  return items;
}
