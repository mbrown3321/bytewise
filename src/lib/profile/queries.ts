import { cache } from "react";
import type { XpByDay } from "@/lib/streaks/heatmap";
import { createClient } from "@/lib/supabase/server";

// Request-time reads; render them inside Suspense. Cached per request, since
// the header and the page can both ask.

/** The signed-in user's profile, or null when signed out. */
export const getCurrentProfile = cache(async () => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, username, display_name, preferred_language, timezone, leaderboard_opt_in",
    )
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
});

/** The signed-in user's total XP. Call it only when signed in. */
export async function getMyXp(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_xp");
  if (error) throw error;
  return data;
}

/** The signed-in user's streaks in days. Call it only when signed in. */
export async function getMyStreaks() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_streaks").single();
  if (error) throw error;
  return data;
}

/** Ids of the signed-in user's badges. Call it only when signed in. */
export async function getMyBadgeIds(): Promise<string[]> {
  const supabase = await createClient();
  // RLS limits this to the user's own rows.
  const { data, error } = await supabase
    .from("user_achievements")
    .select("achievement_id");
  if (error) throw error;
  return data.map((row) => row.achievement_id);
}

export type PublicProfile = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
  xp: number;
};

/** Anyone's public profile fields, or null for an unknown username. */
export const getPublicProfile = cache(
  async (username: string): Promise<PublicProfile | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .rpc("get_public_profile", { p_username: username })
      .maybeSingle();
    if (error) throw error;
    // Generated types mark table-function columns non-null; display_name and
    // avatar_url can be null.
    return data;
  },
);

export type PublicActivity = {
  /** Today's date in the user's timezone. */
  today: string;
  current_streak: number;
  longest_streak: number;
  xp_by_day: XpByDay;
};

/** Anyone's streaks and last year of XP, or null for an unknown username. */
export async function getPublicActivity(
  username: string,
): Promise<PublicActivity | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("get_public_activity", { p_username: username })
    .maybeSingle();
  if (error) throw error;
  return data && { ...data, xp_by_day: data.xp_by_day as XpByDay };
}

/** `earned_on` is an ISO date in the user's timezone. */
export type EarnedBadge = { achievement_id: string; earned_on: string };

/** Anyone's earned badges; none for an unknown username. */
export async function getPublicBadges(
  username: string,
): Promise<EarnedBadge[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_badges", {
    p_username: username,
  });
  if (error) throw error;
  return data;
}
