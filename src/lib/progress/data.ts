import { cache } from "react";
import { createClient, type SupabaseClient } from "@/lib/supabase/server";
import type { ActivityRow } from "./dashboard";
import { type CompletedLessons, completedLessons } from "./progress";

/** The signed-in user's id, or undefined when signed out. */
export async function getUserId(
  supabase: SupabaseClient,
): Promise<string | undefined> {
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub;
}

/** getUserId for rendering: `cache` shares one lookup across the page. */
export const getReaderId = cache(async () => getUserId(await createClient()));

/**
 * The signed-in user's completed lessons, null when signed out, or undefined
 * when the query failed. Reads the
 * session cookie, so call it only inside a Suspense boundary. `cache` shares
 * one query among every progress slot on a page.
 */
export const getCompletedLessons = cache(
  async (): Promise<CompletedLessons | null | undefined> => {
    const userId = await getReaderId();
    if (!userId) return null;

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("completions")
      .select("lesson_id")
      .match({ user_id: userId, kind: "lesson", undone: false });
    if (error) {
      // Progress is an extra on these pages, so a failed load hides it
      // instead of taking the page down.
      console.error("Couldn't load lesson progress:", error.message);
      return undefined;
    }
    return completedLessons(data);
  },
);

/**
 * Every lesson the signed-in user has completed, including ones since marked
 * not complete, for the dashboard. Null when signed out. Unlike
 * getCompletedLessons, a failed query throws: progress is the whole point of
 * the dashboard. Reads the session cookie, so call it only inside a Suspense
 * boundary.
 */
export async function getLessonActivity(): Promise<ActivityRow[] | null> {
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return null;

  const { data, error } = await supabase
    .from("completions")
    .select("lesson_id, undone, updated_at")
    .match({ user_id: userId, kind: "lesson" });
  if (error) throw new Error(`Couldn't load lesson progress: ${error.message}`);
  return data;
}
