"use server";

import type { AMREntry } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { OTHER_READER_ERROR } from "@/lib/profile/validation";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "./redirect";
import {
  type AuthFormState,
  emailSchema,
  logInSchema,
  newPasswordSchema,
  parseForm,
  signUpSchema,
} from "./validation";

const RATE_LIMITED = "Too many attempts. Try again in a few minutes.";
const WEAK_PASSWORD = "Choose a stronger password.";

// Messages for the Supabase Auth error codes users can act on. Anything else
// gets the action's generic message.
const LOG_IN_ERRORS: Record<string, string> = {
  email_not_confirmed:
    "Confirm your email first. Check your inbox for the link.",
  invalid_credentials: "Incorrect email or password.",
  over_request_rate_limit: RATE_LIMITED,
};

const SIGN_UP_ERRORS: Record<string, string> = {
  user_already_exists:
    "An account with this email already exists. Log in instead.",
  weak_password: WEAK_PASSWORD,
  over_email_send_rate_limit: RATE_LIMITED,
  over_request_rate_limit: RATE_LIMITED,
};

const RESET_ERRORS: Record<string, string> = {
  over_email_send_rate_limit: RATE_LIMITED,
  over_request_rate_limit: RATE_LIMITED,
};

const UPDATE_PASSWORD_ERRORS: Record<string, string> = {
  same_password: "Choose a password different from your current one.",
  weak_password: WEAK_PASSWORD,
};

export async function logIn(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "");
  const parsed = parseForm(logInSchema, formData);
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
  const parsed = parseForm(signUpSchema, formData);
  if (!parsed.success) return { email, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  // The confirmation email links to /auth/confirm, which signs the user in
  // and sends them here. Supabase ignores URLs not on its redirect allow
  // list and uses the site URL instead.
  const origin = (await headers()).get("origin");
  const next = safeRedirectPath(formData.get("next"));
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: origin ? { emailRedirectTo: origin + next } : undefined,
  });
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

  redirect(next);
}

// Emails a link to /auth/confirm, which signs the user in and opens
// /reset-password. Says the same thing whether or not the account exists.
export async function requestPasswordReset(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "");
  const parsed = parseForm(emailSchema, formData);
  if (!parsed.success) return { email, fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
  );
  if (error) {
    return {
      email,
      error:
        RESET_ERRORS[error.code ?? ""] ??
        "Couldn't send the email. Try again in a moment.",
    };
  }
  return { email, checkEmail: true };
}

// Reset links sign the user in with an email OTP. Only a recent one lets
// them set a password without the current one, so a session left open on a
// shared computer can't be used to take over the account.
const RESET_WINDOW_SECONDS = 60 * 60;

function signedInByEmailLink(amr: (AMREntry | string)[] = []) {
  const now = Date.now() / 1000;
  return amr.some(
    (entry) =>
      typeof entry === "object" &&
      entry.method === "otp" &&
      now - entry.timestamp < RESET_WINDOW_SECONDS,
  );
}

// Sets a new password for the user signed in by a reset link. Refused unless
// the form's `readerId`, the user it was rendered for, is still that user:
// opening someone else's link in another tab signs them in instead.
export async function updatePassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = parseForm(newPasswordSchema, formData);
  if (!parsed.success) return { fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!signedInByEmailLink(data?.claims.amr)) {
    return {
      error: "Your reset link has expired. Request a new one to continue.",
    };
  }
  if (data?.claims.sub !== formData.get("readerId")) {
    return { error: OTHER_READER_ERROR };
  }
  const { error } = await supabase.auth.updateUser(parsed.data);
  if (error) {
    return {
      error:
        UPDATE_PASSWORD_ERRORS[error.code ?? ""] ??
        "Couldn't update your password. Try again in a moment.",
    };
  }

  redirect("/dashboard");
}
