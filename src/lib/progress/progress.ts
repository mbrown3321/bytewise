// Progress math, kept pure so it's easy to test. Progress is always counted
// against the curriculum: rows for lessons that no longer exist (for example
// after a slug rename) are ignored because only curriculum lessons are looked
// up.

export type LessonRef = {
  trackSlug: string;
  moduleSlug: string;
  slug: string;
};

export type ProgressRow = {
  track_slug: string;
  module_slug: string;
  lesson_slug: string;
};

export type Progress = { done: number; total: number };

/** One user's completed lessons, as keys from `lessonKey`. */
export type CompletedLessons = ReadonlySet<string>;

export function lessonKey(lesson: LessonRef): string {
  return `${lesson.trackSlug}/${lesson.moduleSlug}/${lesson.slug}`;
}

export function completedLessons(
  rows: readonly ProgressRow[],
): CompletedLessons {
  return new Set(
    rows.map((row) =>
      lessonKey({
        trackSlug: row.track_slug,
        moduleSlug: row.module_slug,
        slug: row.lesson_slug,
      }),
    ),
  );
}

export function isCompleted(
  lesson: LessonRef,
  completed: CompletedLessons,
): boolean {
  return completed.has(lessonKey(lesson));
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
