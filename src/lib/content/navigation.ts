import type { LessonSummary, Track } from "./loader";

// Previous/next links on lesson pages follow curriculum order: the next
// lesson after a module's last one is the first lesson of the track's next
// module. They stop at the track's ends; tracks are separate paths for
// different audiences, so finishing one doesn't lead into another.

export type AdjacentLessons = {
  previous?: LessonSummary;
  next?: LessonSummary;
};

export function adjacentLessons(
  track: Track,
  lesson: Pick<LessonSummary, "moduleSlug" | "slug">,
): AdjacentLessons {
  const lessons = track.modules.flatMap((mod) => mod.lessons);
  const index = lessons.findIndex(
    (l) => l.moduleSlug === lesson.moduleSlug && l.slug === lesson.slug,
  );
  if (index === -1) return {};
  return { previous: lessons[index - 1], next: lessons[index + 1] };
}
