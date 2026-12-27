import { fetchLatestAttempts } from "@/lib/progress/client";

/**
 * The signed-in reader's latest answer to a question (option indexes).
 * Undefined when signed out, never answered, or answered before the question
 * changed (`keyHash`).
 */
export async function fetchLatestAnswer(
  lessonId: string,
  questionId: string,
  keyHash: string,
): Promise<number[] | undefined> {
  const latest = (await fetchLatestAttempts(lessonId)).find(
    (attempt) => attempt.kind === "question" && attempt.item_id === questionId,
  );
  return latest?.content_hash === keyHash ? latest.selected : undefined;
}
