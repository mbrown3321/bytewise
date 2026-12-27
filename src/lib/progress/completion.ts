import type { LessonItems } from "@/lib/content/lesson-plugins";
import type { LessonSummary } from "@/lib/content/loader";
import type { SupabaseClient } from "@/lib/supabase/server";
import { saveLessonStatus } from "./data";

/**
 * Marks the lesson completed once each of its exercises has a pass, in either
 * language, and each of its quiz questions has a correct answer. `items` are
 * the lesson's, from getLessonItems. Returns whether it did. Call it after a
 * pass or a correct answer.
 */
export async function completeLessonIfDone(
  supabase: SupabaseClient,
  userId: string,
  lesson: LessonSummary,
  { exercises, questions }: LessonItems,
): Promise<boolean> {
  const key = {
    user_id: userId,
    track_slug: lesson.trackSlug,
    module_slug: lesson.moduleSlug,
    lesson_slug: lesson.slug,
  };
  // One row per item, so repeat passes and answers can't crowd any out.
  const checks = await Promise.all([
    ...[...exercises.keys()].map((exerciseId) =>
      supabase
        .from("exercise_attempts")
        .select("id")
        .match({ ...key, exercise_id: exerciseId, passed: true })
        .limit(1),
    ),
    // Only answers to the question as it is now count.
    ...[...questions].map(([questionId, { hash }]) =>
      supabase
        .from("quiz_answers")
        .select("id")
        .match({
          ...key,
          question_id: questionId,
          key_hash: hash,
          correct: true,
        })
        .limit(1),
    ),
  ]);
  const checkError = checks.find((check) => check.error)?.error;
  if (checkError) {
    console.error("Couldn't load lesson results:", checkError.message);
    return false;
  }
  if (!checks.every((check) => check.data?.length)) return false;

  const { error } = await saveLessonStatus(supabase, userId, lesson, true);
  if (error) {
    console.error("Couldn't save lesson progress:", error.message);
    return false;
  }
  return true;
}
