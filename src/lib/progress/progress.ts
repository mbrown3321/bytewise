// Progress math, kept pure so it's easy to test. Progress is always counted
// against the curriculum: completions of lessons that no longer exist are
// ignored because only curriculum lessons are looked up.

/** A lesson by its permanent id, which outlives its slug, module and track. */
export type LessonRef = { id: string };

export type Progress = { done: number; total: number };

/** The ids of one user's completed lessons. */
export type CompletedLessons = ReadonlySet<string>;

export function completedLessons(
  rows: readonly { lesson_id: string }[],
): CompletedLessons {
  return new Set(rows.map((row) => row.lesson_id));
}

export function isCompleted(
  lesson: LessonRef,
  completed: CompletedLessons,
): boolean {
  return completed.has(lesson.id);
}

/** Progress through a list of curriculum lessons (a module's or a track's). */
export function progressOf(
  lessons: readonly LessonRef[],
  completed: CompletedLessons,
): Progress {
  return {
    done: lessons.filter((lesson) => isCompleted(lesson, completed)).length,
    total: lessons.length,
  };
}

/** Whole-number percentage; 0 when there's nothing to complete. */
export function percent({ done, total }: Progress): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}
