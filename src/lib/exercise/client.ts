import type { CodeLanguage } from "@/lib/content/code-languages";
import { fetchLatestAttempts } from "@/lib/progress/client";

/**
 * The signed-in reader's latest code for an exercise, per language. Empty
 * when signed out or never attempted.
 */
export async function fetchLatestCode(
  lessonId: string,
  exerciseId: string,
): Promise<Partial<Record<CodeLanguage, string>>> {
  return Object.fromEntries(
    (await fetchLatestAttempts(lessonId))
      .filter(
        (attempt) =>
          attempt.kind === "exercise" && attempt.item_id === exerciseId,
      )
      .map((attempt) => [attempt.language, attempt.code]),
  );
}
