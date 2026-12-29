"use client";

import { useRef, useState } from "react";
import { useLessonId } from "@/components/lesson-id";
import { saveAsPageReader } from "@/lib/profile/reader";
import { submitAttempt } from "@/lib/progress/actions";
import type { AttemptInput } from "@/lib/progress/attempts";

// Omit on a union drops the fields its members don't share, so do each one.
type WithoutLesson<T> = T extends unknown ? Omit<T, "lessonId"> : never;

/**
 * Saves the reader's attempts at an item in this lesson. Signed out, or
 * outside a lesson, it does nothing. `saveError` says why the latest attempt
 * wasn't saved: `failedMessage` when the server couldn't be reached.
 */
export function useSaveAttempt(failedMessage: string) {
  const lessonId = useLessonId();
  const [saveError, setSaveError] = useState<string>();
  const latest = useRef(0);

  /** Hides the error, including that of a save still in flight. */
  function clearSaveError() {
    latest.current++;
    setSaveError(undefined);
  }

  /** Resolves to whether the attempt was saved. */
  async function save(attempt: WithoutLesson<AttemptInput>): Promise<boolean> {
    if (!lessonId) return false;
    clearSaveError();
    const current = latest.current;
    let saved = false;
    let error: string | undefined;
    try {
      const result = await saveAsPageReader((readerId) =>
        submitAttempt({ ...attempt, lessonId }, readerId),
      );
      if (result?.saved) saved = true;
      else error = result?.error;
    } catch {
      // Offline, or a deploy retired the server action this tab calls.
      error = failedMessage;
    }
    if (current === latest.current) setSaveError(error);
    return saved;
  }

  return { save, saveError, clearSaveError };
}
