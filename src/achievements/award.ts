import { getTracks } from "@/lib/content/loader";
import { completedLessons, progressOf } from "@/lib/progress/progress";
import type { SupabaseClient } from "@/lib/supabase/server";
import { BADGES, type Stats } from "./badges";

/**
 * Saves the badges the signed-in user has newly earned. Call it after saving
 * progress. A failure is only logged, since the progress is already saved and
 * the next call catches up.
 */
export async function awardBadges(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  try {
    const [stats, saved] = await Promise.all([
      loadStats(supabase, userId),
      supabase
        .from("user_achievements")
        .select("achievement_id")
        .eq("user_id", userId),
    ]);
    if (saved.error) throw saved.error;
    const savedIds = new Set(saved.data.map((row) => row.achievement_id));
    const earned = BADGES.filter(
      (badge) => !savedIds.has(badge.id) && badge.check(stats),
    );
    if (earned.length === 0) return;
    // Another request may save the same badge first.
    const { error } = await supabase.from("user_achievements").upsert(
      earned.map((badge) => ({ achievement_id: badge.id })),
      { onConflict: "user_id,achievement_id", ignoreDuplicates: true },
    );
    if (error) throw error;
  } catch (error) {
    console.error("Couldn't award badges:", error);
  }
}

/** Counts from xp_events, which keeps a lesson's row when it's undone. */
async function loadStats(
  supabase: SupabaseClient,
  userId: string,
): Promise<Stats> {
  const [lessons, exercises, streaks] = await Promise.all([
    supabase
      .from("xp_events")
      .select("track_slug, module_slug, lesson_slug")
      .eq("user_id", userId)
      .eq("reason", "lesson_completed"),
    supabase
      .from("xp_events")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("reason", "exercise_passed"),
    supabase.rpc("get_my_streaks").single(),
  ]);
  if (lessons.error) throw lessons.error;
  if (exercises.error) throw exercises.error;
  if (streaks.error) throw streaks.error;

  const completed = completedLessons(lessons.data);
  const modules = getTracks().flatMap((track) => track.modules);
  return {
    lessonsCompleted: completed.size,
    exercisesPassed: exercises.count ?? 0,
    modulesCompleted: modules.filter((mod) => {
      const { done, total } = progressOf(mod.lessons, completed);
      return total > 0 && done === total;
    }).length,
    longestStreak: streaks.data.longest_streak,
  };
}
