import { cache } from "react";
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
    .select("username, display_name, preferred_language")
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
