import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import {
  isCodeLanguage,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { createClient } from "@/lib/supabase/client";

/**
 * The signed-in user's id, from the session cookie. Only an expired session
 * needs the network, to refresh it; throws if that can't be reached, since
 * the user may still be signed in.
 */
export async function getSessionUserId(): Promise<string | undefined> {
  const { data, error } = await createClient().auth.getSession();
  if (isAuthRetryableFetchError(error)) throw error;
  return data.session?.user.id;
}

/** Whether someone is signed in; see getSessionUserId. */
export async function hasSession() {
  return (await getSessionUserId()) !== undefined;
}

/**
 * The signed-in user's saved code language, read from the browser. Null when
 * signed out or not chosen yet. Saving goes through the savePreferredLanguage
 * server action.
 */
export async function fetchPreferredLanguage(): Promise<CodeLanguage | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const { data, error } = await createClient()
    .from("profiles")
    .select("preferred_language")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  const language = data?.preferred_language;
  return isCodeLanguage(language) ? language : null;
}
