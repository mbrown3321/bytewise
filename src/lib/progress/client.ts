import { getSessionUserId } from "@/lib/profile/client";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/client";

type LatestAttempt =
  Database["public"]["Functions"]["get_latest_attempts"]["Returns"][number];

const loading = new Map<string, Promise<LatestAttempt[]>>();

/**
 * The signed-in reader's latest attempt at each exercise (per language) and
 * quiz question in a lesson, read from the browser so lesson pages stay
 * static. Empty when signed out.
 *
 * Every exercise and question on the page asks for this at once, so they
 * share one request. It isn't kept afterwards: a reader who comes back to the
 * page gets what they've saved since.
 */
export function fetchLatestAttempts(
  lessonId: string,
): Promise<LatestAttempt[]> {
  let request = loading.get(lessonId);
  if (!request) {
    request = load(lessonId).finally(() => loading.delete(lessonId));
    loading.set(lessonId, request);
  }
  return request;
}

async function load(lessonId: string): Promise<LatestAttempt[]> {
  if (!(await getSessionUserId())) return [];
  const { data, error } = await createClient().rpc("get_latest_attempts", {
    p_lesson_id: lessonId,
  });
  if (error) throw error;
  return data;
}
