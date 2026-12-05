import { z } from "zod";
import { CODE_LANGUAGES } from "@/lib/content/code-languages";
import { SLUG_PATTERN } from "@/lib/content/schema";

// Same rule as the profiles.username column (the public.slug domain plus a
// length check, see supabase/migrations): 3-30 lowercase letters and digits
// in groups joined by single hyphens.
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;
export const DISPLAY_NAME_MAX = 50;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN, `Use at least ${USERNAME_MIN} characters.`)
  .max(USERNAME_MAX, `Use at most ${USERNAME_MAX} characters.`)
  .regex(
    SLUG_PATTERN,
    "Use letters and digits, with single hyphens between them.",
  );

export const profileSchema = z.object({
  username: usernameSchema,
  // Blank clears it, and the profile page shows the username instead.
  display_name: z
    .string()
    .trim()
    .max(DISPLAY_NAME_MAX, `Use at most ${DISPLAY_NAME_MAX} characters.`)
    .transform((name) => name || null),
  // Blank means no preference yet.
  preferred_language: z
    .union([z.enum(CODE_LANGUAGES), z.literal("")], "Choose a language.")
    .transform((language) => language || null),
});

export type ProfileFields = keyof z.input<typeof profileSchema>;

export type ProfileFormState = {
  // Echoed back so the form keeps what was typed.
  values?: Record<ProfileFields, string>;
  fieldErrors?: Partial<Record<ProfileFields, string>>;
  error?: string;
  saved?: boolean;
  // Set by the form, not the action: the username as last saved.
  savedUsername?: string;
};

/** A saved profile row as form values, with blanks for nulls. */
export function toFormValues(profile: {
  username: string;
  display_name: string | null;
  preferred_language: string | null;
}): Record<ProfileFields, string> {
  return {
    username: profile.username,
    display_name: profile.display_name ?? "",
    preferred_language: profile.preferred_language ?? "",
  };
}

export type UsernameStatus = "available" | "taken" | "invalid" | "error";
