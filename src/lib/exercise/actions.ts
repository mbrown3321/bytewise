"use server";

import { refresh } from "next/cache";
import { awardBadges } from "@/achievements/award";
import { isCodeLanguage } from "@/lib/content/code-languages";
import { getLessonItems } from "@/lib/content/lesson-items";
import { getLesson } from "@/lib/content/loader";
import { completeLessonIfDone } from "@/lib/progress/completion";
import { getUserId } from "@/lib/progress/data";
import { createClient } from "@/lib/supabase/server";
import { MAX_CODE_BYTES, type AttemptInput } from "./attempts";

export type AttemptResult =
  { saved: false; error?: string } | { saved: true; lessonCompleted: boolean };

const SAVE_ERROR = "Couldn't save this attempt.";
const OUTDATED_ERROR =
  "Not saved: this exercise has been updated. Copy your code, refresh the page, and check it again.";

/**
 * Records one Check of an exercise for the signed-in reader. Signed out,
 * nothing is saved. The tests run in the browser, so the counts are the
 * client's word: this checks the exercise exists, the page ran its current
 * tests, and the counts fit them, stores the code and a hash of the tests
 * for auditing, and lets record_exercise_attempt rate-limit. When this pass
 * finishes the lesson's exercises and quizzes, the lesson is marked completed.
 */
export async function recordExerciseAttempt(
  input: AttemptInput,
): Promise<AttemptResult> {
  const lesson = getLesson(input.track, input.module, input.lesson);
  const items = lesson ? await getLessonItems(lesson) : undefined;
  const exercise = items?.exercises.get(input.exerciseId);
  if (!lesson || !items || !exercise || !isCodeLanguage(input.language)) {
    return { saved: false, error: "This exercise no longer exists." };
  }
  const tests = exercise.tests[input.language];
  const currentHash = exercise.testsHash[input.language];
  // The tab was open while a deploy changed the tests.
  if (input.testsHash !== currentHash) {
    return { saved: false, error: OUTDATED_ERROR };
  }
  if (
    typeof input.code !== "string" ||
    !Number.isInteger(input.passed) ||
    input.passed < 0 ||
    input.passed > tests.length
  ) {
    return { saved: false, error: SAVE_ERROR };
  }
  if (Buffer.byteLength(input.code) > MAX_CODE_BYTES) {
    return { saved: false, error: "Your code is too long to save (20 KB)." };
  }

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return { saved: false };

  const { data: passed, error } = await supabase.rpc(
    "record_exercise_attempt",
    {
      p_track_slug: lesson.trackSlug,
      p_module_slug: lesson.moduleSlug,
      p_lesson_slug: lesson.slug,
      p_exercise_id: input.exerciseId,
      p_language: input.language,
      p_code: input.code,
      p_tests_hash: currentHash,
      p_passed_count: input.passed,
      p_total_count: tests.length,
    },
  );
  if (error) {
    if (error.code === "PT429") return { saved: false, error: error.message };
    console.error("Couldn't save an exercise attempt:", error.message);
    return { saved: false, error: SAVE_ERROR };
  }
  if (!passed) return { saved: true, lessonCompleted: false };

  // Show the XP from a first pass, and the lesson if this completes it, in
  // the page's dynamic parts. They rerender once this action finishes.
  refresh();

  const lessonCompleted = await completeLessonIfDone(
    supabase,
    userId,
    lesson,
    items,
  );
  await awardBadges(supabase, userId);
  return { saved: true, lessonCompleted };
}
