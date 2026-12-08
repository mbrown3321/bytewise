"use server";

import { refresh } from "next/cache";
import { awardBadges } from "@/achievements/award";
import { isCodeLanguage } from "@/lib/content/code-languages";
import { getLessonExercises } from "@/lib/content/exercises";
import { getLesson, type LessonSummary } from "@/lib/content/loader";
import { getUserId, saveLessonStatus } from "@/lib/progress/data";
import { createClient, type SupabaseClient } from "@/lib/supabase/server";
import { MAX_CODE_BYTES, type AttemptInput } from "./attempts";
import { testsHash } from "./tests-hash";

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
 * completes every exercise in the lesson, the lesson is marked completed.
 */
export async function recordExerciseAttempt(
  input: AttemptInput,
): Promise<AttemptResult> {
  const lesson = getLesson(input.track, input.module, input.lesson);
  const exercises = lesson ? getLessonExercises(lesson) : undefined;
  const tests = isCodeLanguage(input.language)
    ? exercises?.get(input.exerciseId)?.[input.language]
    : undefined;
  if (!lesson || !exercises || !tests) {
    return { saved: false, error: "This exercise no longer exists." };
  }
  // The tab was open while a deploy changed the tests.
  const currentHash = testsHash(tests);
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

  const lessonCompleted = await completeLessonIfPassed(
    supabase,
    userId,
    lesson,
    [...exercises.keys()],
  );
  await awardBadges(supabase, userId);
  return { saved: true, lessonCompleted };
}

/**
 * Marks the lesson completed once each of its exercises has a pass, in either
 * language. Returns whether it did.
 */
async function completeLessonIfPassed(
  supabase: SupabaseClient,
  userId: string,
  lesson: LessonSummary,
  exerciseIds: string[],
): Promise<boolean> {
  // One row per exercise, so repeat passes can't crowd any out.
  const checks = await Promise.all(
    exerciseIds.map((exerciseId) =>
      supabase
        .from("exercise_attempts")
        .select("id")
        .match({
          user_id: userId,
          track_slug: lesson.trackSlug,
          module_slug: lesson.moduleSlug,
          lesson_slug: lesson.slug,
          exercise_id: exerciseId,
          passed: true,
        })
        .limit(1),
    ),
  );
  const passesError = checks.find((check) => check.error)?.error;
  if (passesError) {
    console.error("Couldn't load exercise passes:", passesError.message);
    return false;
  }
  if (!checks.every((check) => check.data?.length)) {
    return false;
  }
  const { error: progressError } = await saveLessonStatus(
    supabase,
    userId,
    lesson,
    true,
  );
  if (progressError) {
    console.error("Couldn't save lesson progress:", progressError.message);
    return false;
  }
  return true;
}
