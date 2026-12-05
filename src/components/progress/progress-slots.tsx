import type { LessonSummary } from "@/lib/content/loader";
import { lessonHref } from "@/lib/content/urls";
import { getCompletedLessons } from "@/lib/progress/data";
import {
  isCompleted,
  type LessonRef,
  progressOf,
} from "@/lib/progress/progress";
import { CompletionButton } from "./completion-button";
import {
  CompletedMark,
  ProgressBar,
  SignInToSaveProgress,
} from "./progress-display";

// Per-user progress on the statically prerendered /learn pages. These read
// the session, so render them inside Suspense (IndexPage and LessonPage wrap
// their progress slots) to keep the rest of the page in the static shell.

/** A progress bar over a module's or track's lessons, when signed in. */
export async function LessonsProgress({
  lessons,
  title,
}: {
  lessons: readonly LessonRef[];
  title: string;
}) {
  if (lessons.length === 0) return null;
  const completed = await getCompletedLessons();
  if (!completed) return null;
  return (
    <ProgressBar
      progress={progressOf(lessons, completed)}
      label={`${title} progress`}
    />
  );
}

/** A checkmark on a completed lesson, when signed in. */
export async function LessonCheck({ lesson }: { lesson: LessonRef }) {
  const completed = await getCompletedLessons();
  if (!completed || !isCompleted(lesson, completed)) return null;
  return (
    <p className="mt-3">
      <CompletedMark />
    </p>
  );
}

/** Mark complete (or undo) when signed in; a sign-in prompt otherwise. */
export async function LessonCompletion({ lesson }: { lesson: LessonSummary }) {
  const completed = await getCompletedLessons();
  if (completed === undefined) {
    return (
      <p className="text-sm text-muted">Your progress couldn&apos;t load.</p>
    );
  }
  if (!completed) return <SignInToSaveProgress from={lessonHref(lesson)} />;
  return (
    <CompletionButton
      lesson={{
        trackSlug: lesson.trackSlug,
        moduleSlug: lesson.moduleSlug,
        slug: lesson.slug,
      }}
      completed={isCompleted(lesson, completed)}
    />
  );
}
