import {
  type CodeLanguage,
  CODE_LANGUAGES,
} from "@/lib/content/code-languages";
import { createClient } from "@/lib/supabase/client";
import type { ExerciseLesson } from "./attempts";

/**
 * The signed-in reader's latest code for an exercise, per language, read
 * from the browser so lesson pages stay static. Empty when signed out or
 * never attempted.
 */
export async function fetchLatestCode(
  lesson: ExerciseLesson,
  exerciseId: string,
): Promise<Partial<Record<CodeLanguage, string>>> {
  const supabase = createClient();
  // Reads the session cookie; no network request.
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return {};

  const latest = await Promise.all(
    CODE_LANGUAGES.map(async (language) => {
      const { data, error } = await supabase
        .from("exercise_attempts")
        .select("code")
        .match({
          user_id: userId,
          track_slug: lesson.track,
          module_slug: lesson.module,
          lesson_slug: lesson.lesson,
          exercise_id: exerciseId,
          language,
        })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return [language, data?.code] as const;
    }),
  );
  return Object.fromEntries(latest.filter(([, code]) => code !== undefined));
}
