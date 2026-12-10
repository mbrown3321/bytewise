import type { ExerciseLesson } from "@/lib/exercise/attempts";
import { getSessionUserId } from "@/lib/profile/client";
import { createClient } from "@/lib/supabase/client";

/**
 * The signed-in reader's latest answer to a question (option indexes), read
 * from the browser so lesson pages stay static. Undefined when signed out,
 * never answered, or answered before the question changed (`keyHash`).
 */
export async function fetchLatestAnswer(
  lesson: ExerciseLesson,
  questionId: string,
  keyHash: string,
): Promise<number[] | undefined> {
  const userId = await getSessionUserId();
  if (!userId) return undefined;
  const { data, error } = await createClient()
    .from("quiz_answers")
    .select("selected, key_hash")
    .match({
      user_id: userId,
      track_slug: lesson.track,
      module_slug: lesson.module,
      lesson_slug: lesson.lesson,
      question_id: questionId,
    })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.key_hash === keyHash ? data.selected : undefined;
}
