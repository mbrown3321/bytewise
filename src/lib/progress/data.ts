import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ActivityRow } from "./dashboard";
import {
  type CompletedLessons,
  completedLessons,
  type LessonRef,
} from "./progress";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** The signed-in user's id, or undefined when signed out. */
export async function getUserId(
  supabase: SupabaseClient,
): Promise<string | undefined> {
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub;
}

/**
 * Marks a lesson completed for a user, or back to in_progress. Undoing keeps
 * the row rather than deleting it, so the lesson still counts as started.
 * Completing an already-completed lesson (say, from a stale tab, or passing
 * its exercises again) keeps its original completed_at.
 */
export async function saveLessonStatus(
  supabase: SupabaseClient,
  userId: string,
  lesson: LessonRef,
  completed: boolean,
): Promise<{ error?: { message: string } }> {
  const key = {
    user_id: userId,
    track_slug: lesson.trackSlug,
    module_slug: lesson.moduleSlug,
    lesson_slug: lesson.slug,
  };

  if (completed) {
    const { data: existing, error } = await supabase
      .from("lesson_progress")
      .select("status")
      .match(key)
      .maybeSingle();
    if (error) return { error };
    if (existing?.status === "completed") return {};
  }

  const { error } = await supabase.from("lesson_progress").upsert({
    ...key,
    status: completed ? "completed" : "in_progress",
    completed_at: completed ? new Date().toISOString() : null,
  });
  return error ? { error } : {};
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

/**
 * All the signed-in user's lesson_progress rows for the dashboard, null when
 * signed out. Unlike getCompletedLessons, a failed query throws: progress is
 * the whole point of the dashboard. Reads the session cookie, so call it only
 * inside a Suspense boundary.
 */
export async function getLessonActivity(): Promise<ActivityRow[] | null> {
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return null;

  const { data, error } = await supabase
    .from("lesson_progress")
    .select("track_slug, module_slug, lesson_slug, status, updated_at")
    .eq("user_id", userId);
  if (error) throw new Error(`Couldn't load lesson progress: ${error.message}`);
  return data;
}
