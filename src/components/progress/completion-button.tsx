"use client";

import { useActionState, useEffect } from "react";
import { ReaderField } from "@/components/profile/reader-field";
import { checkReader } from "@/lib/profile/reader";
import { setLessonCompleted } from "@/lib/progress/actions";
import { CompletedMark } from "./progress-display";

// "Mark complete", or "Completed" with an undo, for a signed-in user.
export function CompletionButton({
  readerId,
  lessonId,
  completed,
}: {
  readerId: string;
  lessonId: string;
  completed: boolean;
}) {
  const [state, action, pending] = useActionState(setLessonCompleted, {});
  // It may have been refused because someone else signed in, so reload if so.
  useEffect(() => {
    if (state.error) void checkReader();
  }, [state]);
  const label = completed ? "Mark as not complete" : "Mark complete";
  return (
    <form action={action} className="flex flex-wrap items-center gap-4">
      <ReaderField readerId={readerId} />
      <input type="hidden" name="lessonId" value={lessonId} />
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
