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
  const items = [
    ...[...exercises.keys()].map((id) => ({ kind: "exercise", item_id: id })),
    // Only answers to the question as it is now count.
    ...[...questions].map(([id, { hash }]) => ({
      kind: "question",
      item_id: id,
      content_hash: hash,
    })),
  ];
  // One row per item, so repeat passes and answers can't crowd any out.
  const checks = await Promise.all(
    items.map((item) =>
      supabase
        .from("attempts")
        .select("id")
        .match({ user_id: userId, lesson_id: lesson.id, passed: true, ...item })
        .limit(1),
    ),
  );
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
