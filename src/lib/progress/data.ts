import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { type CompletedLessons, completedLessons } from "./progress";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** The signed-in user's id, or undefined when signed out. */
export async function getUserId(
  supabase: SupabaseClient,
): Promise<string | undefined> {
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub;
}

/**
 * The signed-in user's completed lessons, null when signed out, or undefined
 * when the query failed. Reads the
 * session cookie, so call it only inside a Suspense boundary. `cache` shares
 * one query among every progress slot on a page.
 */
export const getCompletedLessons = cache(
  async (): Promise<CompletedLessons | null | undefined> => {
    const supabase = await createClient();
    const userId = await getUserId(supabase);
    if (!userId) return null;

    const { data, error } = await supabase
      .from("lesson_progress")
      .select("track_slug, module_slug, lesson_slug")
      .eq("user_id", userId)
      .eq("status", "completed");
    if (error) {
      // Progress is an extra on these pages, so a failed load hides it
      // instead of taking the page down.
      console.error("Couldn't load lesson progress:", error.message);
      return undefined;
    }
    return completedLessons(data);
  },
);
