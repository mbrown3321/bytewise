import {
  isCodeLanguage,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { createClient } from "@/lib/supabase/client";

/** Whether someone is signed in. Reads the session cookie; no network request. */
export async function hasSession() {
  const { data } = await createClient().auth.getSession();
  return data.session !== null;
}

/**
 * The signed-in user's saved code language, read from the browser. Null when
 * signed out or not chosen yet. Saving goes through the savePreferredLanguage
 * server action.
 */
export async function fetchPreferredLanguage(): Promise<CodeLanguage | null> {
  const supabase = createClient();
  // Reads the session cookie; no network request.
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("preferred_language")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  const language = data?.preferred_language;
  return isCodeLanguage(language) ? language : null;
}
