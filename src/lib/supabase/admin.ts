import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

type Args<Name extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][Name]["Args"];

/**
 * A client with the secret key, which skips row level security. Keep it
 * private: export only the calls that need it.
 */
function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Missing SUPABASE_SECRET_KEY. See .env.example.");
  }
  return createClient<Database>(getSupabaseEnv().url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

// The functions that save progress, which readers can't run. They trust
// p_user_id, so always pass the verified session's (getUserId), never one
// from the request.

export const callSubmitAttempt = (args: Args<"submit_attempt">) =>
  createAdminClient().rpc("submit_attempt", args);

export const callSetLessonCompleted = (args: Args<"set_lesson_completed">) =>
  createAdminClient().rpc("set_lesson_completed", args);
