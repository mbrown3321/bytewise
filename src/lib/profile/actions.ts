"use server";

import { refresh } from "next/cache";
import {
  type CodeLanguage,
  isCodeLanguage,
} from "@/lib/content/code-languages";
import { createClient } from "@/lib/supabase/server";
import {
  isTimezone,
  OTHER_READER_ERROR,
  type ProfileFields,
  type ProfileFormState,
  profileSchema,
  toFormValues,
  type UsernameStatus,
  usernameSchema,
} from "./validation";

// Postgres unique_violation.
const UNIQUE_VIOLATION = "23505";

/**
 * Saves the settings form. It's refused unless its `readerId`, the reader it
 * was rendered for, is still the one signed in.
 */
export async function updateProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const values: Record<ProfileFields, string> = {
    username: String(formData.get("username") ?? ""),
    display_name: String(formData.get("display_name") ?? ""),
    preferred_language: String(formData.get("preferred_language") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
    // An unchecked checkbox isn't submitted.
    leaderboard_opt_in: String(formData.get("leaderboard_opt_in") ?? ""),
  };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: ProfileFormState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[issue.path[0] as ProfileFields] ??= issue.message;
    }
    return { values, fieldErrors };
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return { values, error: "Your session expired. Log in again." };
  // Someone else signed in after the page loaded.
  if (userId !== formData.get("readerId")) {
    return { values, error: OTHER_READER_ERROR };
  }

  const { error } = await supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", userId);
  if (error) {
    // Someone can take the name between the live check and saving.
    if (error.code === UNIQUE_VIOLATION) {
      return { values, fieldErrors: { username: "That username is taken." } };
    }
    return { values, error: "Couldn't save your settings. Try again." };
  }

  // Update the username in the header. Not revalidatePath: that drops every
  // prerendered page, and none of those pages hold profile data.
  refresh();
  return { values: toFormValues(parsed.data), saved: true };
}

/**
 * Saves a code-tab choice made on `readerId`'s page. Saves
 * nothing when signed out, or when someone else is signed in now.
 */
export async function savePreferredLanguage(
  language: CodeLanguage,
  readerId: string,
): Promise<{ saved: boolean }> {
  if (!isCodeLanguage(language)) return { saved: false };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId || userId !== readerId) return { saved: false };
  const { error } = await supabase
    .from("profiles")
    .update({ preferred_language: language })
    .eq("id", userId);
  if (error) throw error;
  return { saved: true };
}

/**
 * Saves the browser's timezone unless the profile already has one. Does
 * nothing when signed out.
 */
export async function saveDetectedTimezone(timezone: string) {
  if (!isTimezone(timezone)) return;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return;
  const { error } = await supabase
    .from("profiles")
    .update({ timezone })
    .eq("id", userId)
    .is("timezone", null);
  if (error) throw error;
  // The streak can change with the timezone.
  refresh();
}

/** The live check on /settings. The user's own username counts as available. */
export async function checkUsername(username: string): Promise<UsernameStatus> {
  const parsed = usernameSchema.safeParse(username);
  if (!parsed.success) return "invalid";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("username_available", {
    p_username: parsed.data,
  });
  if (error) return "error";
  return data ? "available" : "taken";
}
