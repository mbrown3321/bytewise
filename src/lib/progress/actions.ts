"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { authHref } from "@/lib/auth/redirect";
import { getLesson } from "@/lib/content/loader";
import { lessonHref } from "@/lib/content/urls";
import { createClient } from "@/lib/supabase/server";
import { getUserId } from "./data";

export type CompletionState = { error?: string };

const SAVE_ERROR = "Couldn't save your progress. Try again in a moment.";

/**
 * Marks a lesson complete, or undoes that (`completed` is "false"). Undoing
 * keeps the row as `in_progress` rather than deleting it, so the lesson still
 * counts as started. Completing an already-completed lesson (say, from a stale
 * tab) keeps its original completed_at.
 */
export async function setLessonCompleted(
  _prev: CompletionState,
  formData: FormData,
): Promise<CompletionState> {
  const lesson = getLesson(
    String(formData.get("track")),
    String(formData.get("module")),
    String(formData.get("lesson")),
  );
  if (!lesson) return { error: "This lesson no longer exists." };
  const completed = formData.get("completed") === "true";

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect(authHref("/login", lessonHref(lesson)));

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
    if (error) return logged(error);
    if (existing?.status === "completed") {
      refresh();
      return {};
    }
  }

  const { error } = await supabase.from("lesson_progress").upsert({
    ...key,
    status: completed ? "completed" : "in_progress",
    completed_at: completed ? new Date().toISOString() : null,
  });
  if (error) return logged(error);

  // Progress isn't cached on the server, so rerendering the page's dynamic
  // parts is enough to show the change.
  refresh();
  return {};
}

function logged(error: { message: string }): CompletionState {
  console.error("Couldn't save lesson progress:", error.message);
  return { error: SAVE_ERROR };
}
