"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "./redirect";
import {
  type AuthFormState,
  logInSchema,
  parseCredentials,
  signUpSchema,
} from "./validation";

// Messages for the Supabase Auth error codes users can act on. Anything else
// gets the action's generic message.
const LOG_IN_ERRORS: Record<string, string> = {
  email_not_confirmed:
    "Confirm your email first. Check your inbox for the link.",
  invalid_credentials: "Incorrect email or password.",
  over_request_rate_limit: "Too many attempts. Try again in a few minutes.",
};

const SIGN_UP_ERRORS: Record<string, string> = {
  user_already_exists:
    "An account with this email already exists. Log in instead.",
  weak_password: "Choose a stronger password.",
  over_email_send_rate_limit: "Too many attempts. Try again in a few minutes.",
  over_request_rate_limit: "Too many attempts. Try again in a few minutes.",
};

export async function logIn(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "");
  const parsed = parseCredentials(logInSchema, formData);
  if (!parsed.success) return { email, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      email,
      error:
        LOG_IN_ERRORS[error.code ?? ""] ??
        "Couldn't log in. Try again in a moment.",
    };
  }

  redirect(safeRedirectPath(formData.get("next")));
}

export async function signUp(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "");
  const parsed = parseCredentials(signUpSchema, formData);
  if (!parsed.success) return { email, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp(parsed.data);
  if (error) {
    return {
      email,
      error:
        SIGN_UP_ERRORS[error.code ?? ""] ??
        "Couldn't create your account. Try again in a moment.",
    };
  }

  // With email confirmation on, Supabase returns no session until the user
  // follows the link in their inbox.
  if (!data.session) return { email, checkEmail: true };

  redirect(safeRedirectPath(formData.get("next")));
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
