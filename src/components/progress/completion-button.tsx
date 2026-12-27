"use client";

import { useActionState } from "react";
import { setLessonCompleted } from "@/lib/progress/actions";
import type { LessonSummary } from "@/lib/content/loader";
import { CompletedMark } from "./progress-display";

// "Mark complete", or "Completed" with an undo, for a signed-in user.
export function CompletionButton({
  lesson,
  completed,
}: {
  lesson: Pick<LessonSummary, "trackSlug" | "moduleSlug" | "slug">;
  completed: boolean;
}) {
  const [state, action, pending] = useActionState(setLessonCompleted, {});
  const label = completed ? "Mark as not complete" : "Mark complete";
  return (
    <form action={action} className="flex flex-wrap items-center gap-4">
      <input type="hidden" name="track" value={lesson.trackSlug} />
      <input type="hidden" name="module" value={lesson.moduleSlug} />
      <input type="hidden" name="lesson" value={lesson.slug} />
      <input type="hidden" name="completed" value={String(!completed)} />
      {completed && <CompletedMark />}
      <button
        type="submit"
        disabled={pending}
        className={
          completed
            ? "text-sm text-muted underline hover:text-foreground"
            : "rounded-lg bg-accent px-4 py-2 font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        }
      >
        {pending ? "Saving…" : label}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
