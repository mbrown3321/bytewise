import { createClient } from "@/lib/supabase/server";

export type LeaderboardEntry = {
  rank: number;
  username: string;
  display_name: string | null;
  weekly_xp: number;
};

/** How many readers the leaderboard lists. */
export const LEADERBOARD_SIZE = 50;

/**
 * This week's top readers who opted in, best first. A request-time read;
 * render it inside Suspense.
 */
export async function getWeeklyLeaderboard(): Promise<LeaderboardEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_weekly_leaderboard", {
    p_limit: LEADERBOARD_SIZE,
  });
  if (error) throw error;
  // Generated types mark table-function columns non-null; display_name can
  // be null.
  return data;
}
