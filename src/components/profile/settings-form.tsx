"use client";

import clsx from "clsx";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/button";
import { applyCodeLanguage } from "@/components/code-tabs/code-language";
import {
  CODE_LANGUAGE_LABELS,
  CODE_LANGUAGES,
  isCodeLanguage,
} from "@/lib/content/code-languages";
import { checkUsername, updateProfile } from "@/lib/profile/actions";
import { checkReader } from "@/lib/profile/reader";
import {
  DISPLAY_NAME_MAX,
  type ProfileFields,
  type ProfileFormState,
  USERNAME_MAX,
  type UsernameStatus,
  usernameSchema,
} from "@/lib/profile/validation";
import { ReaderField } from "./reader-field";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 aria-[invalid=true]:border-danger";

// How long typing must pause before the username is checked.
export const CHECK_DELAY_MS = 400;

const USERNAME_STATUS: Record<UsernameStatus | "checking", string> = {
  checking: "Checking…",
  available: "Available.",
  taken: "That username is taken.",
  invalid: "",
  error: "Couldn't check this username. You can still try to save it.",
};

export function SettingsForm({
  readerId,
  initial,
  timezones,
}: {
  readerId: string;
  initial: Record<ProfileFields, string>;
  timezones: string[];
}) {
  const [state, formAction, pending] = useActionState<
    ProfileFormState,
    FormData
  >(
    async (prev, formData) => {
      const next = await updateProfile(prev, formData);
      // It may have been refused because someone else signed in, so reload if so.
      if (!next.saved) await checkReader();
      // Remember the saved username across later failed submits.
      return {
        ...next,
        savedUsername: next.saved ? next.values?.username : prev.savedUsername,
      };
    },
    { values: initial, savedUsername: initial.username },
  );
  const values = state.values ?? initial;
  const errors = state.fieldErrors ?? {};

  // The username saved on the server, which the live check skips.
  const savedUsername = state.savedUsername ?? initial.username;
  const [username, setUsername] = useState(values.username);
  const [check, setCheck] = useState<{
    username: string;
    status: UsernameStatus;
  }>();

  const parsed = usernameSchema.safeParse(username);
  const formatError = parsed.success
    ? undefined
    : parsed.error.issues[0].message;
  const normalized = parsed.success ? parsed.data : undefined;

  useEffect(() => {
    if (!normalized || normalized === savedUsername) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let status: UsernameStatus;
      try {
        status = await checkUsername(normalized);
      } catch {
        status = "error";
      }
      if (!cancelled) setCheck({ username: normalized, status });
    }, CHECK_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalized, savedUsername]);

  // Code tabs on this device follow the saved choice right away.
  useEffect(() => {
    const language = state.values?.preferred_language;
    if (state.saved && isCodeLanguage(language)) applyCodeLanguage(language);
  }, [state]);

  // What to say under the username field. A server error wins until the
  // username is edited.
  let usernameMessage: { text: string; error: boolean } | undefined;
  if (errors.username && username === values.username) {
    usernameMessage = { text: errors.username, error: true };
  } else if (username.trim() === "" || normalized === savedUsername) {
    usernameMessage = undefined;
  } else if (formatError) {
    usernameMessage = { text: formatError, error: true };
  } else if (!check || check.username !== normalized) {
    usernameMessage = { text: USERNAME_STATUS.checking, error: false };
  } else if (check.status !== "invalid") {
    usernameMessage = {
      text: USERNAME_STATUS[check.status],
      error: check.status === "taken",
    };
  }

  return (
    <form action={formAction} className="space-y-5">
      <ReaderField readerId={readerId} />
      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          {state.error}
        </p>
      )}
      {state.saved && (
        <p
          role="status"
          className="rounded-md bg-success-soft px-3 py-2 text-sm text-success"
        >
          Settings saved.{" "}
          <Link href={`/u/${values.username}`} className="underline">
            View your profile
          </Link>
        </p>
      )}

      <Field
        label="Username"
        name="username"
        hint={`Your profile is at /u/${normalized ?? savedUsername}. Lowercase letters, digits, and hyphens.`}
        message={usernameMessage}
      >
        <input
          id="username"
          name="username"
          required
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={USERNAME_MAX}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          aria-invalid={usernameMessage?.error || undefined}
          aria-describedby="username-message username-hint"
          className={inputClass}
        />
      </Field>

      <Field
        label="Display name"
        name="display_name"
        hint="Optional. Shown on your profile instead of your username."
        message={asError(errors.display_name)}
      >
        <input
          id="display_name"
          name="display_name"
          autoComplete="name"
          maxLength={DISPLAY_NAME_MAX}
          defaultValue={values.display_name}
          // Remount so defaultValue applies after each submission.
          key={`name-${values.display_name}`}
          aria-invalid={errors.display_name ? true : undefined}
          aria-describedby="display_name-message display_name-hint"
          className={inputClass}
        />
      </Field>

      <Field
        label="Code language"
        name="preferred_language"
        hint="Lessons show code examples in this language first."
        message={asError(errors.preferred_language)}
      >
        <select
          id="preferred_language"
          name="preferred_language"
          defaultValue={values.preferred_language}
          key={`language-${values.preferred_language}`}
          aria-describedby="preferred_language-message preferred_language-hint"
          className={inputClass}
        >
          <option value="">No preference</option>
          {CODE_LANGUAGES.map((language) => (
            <option key={language} value={language}>
              {CODE_LANGUAGE_LABELS[language]}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label="Timezone"
        name="timezone"
        hint="Decides when a new day starts for your streak. Changing it also regroups past days, which can change your streak."
        message={asError(errors.timezone)}
      >
        <select
          id="timezone"
          name="timezone"
          defaultValue={values.timezone}
          key={`timezone-${values.timezone}`}
          aria-describedby="timezone-message timezone-hint"
          className={inputClass}
        >
          <option value="">Detect from my browser</option>
          {/* Browsers can report an older name that isn't in the list. */}
          {values.timezone && !timezones.includes(values.timezone) && (
            <option>{values.timezone}</option>
          )}
          {timezones.map((timezone) => (
            <option key={timezone}>{timezone}</option>
          ))}
        </select>
      </Field>

      <div className="space-y-1.5">
        <label className="flex items-start gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="leaderboard_opt_in"
            defaultChecked={values.leaderboard_opt_in === "on"}
            // Remount so defaultChecked applies after each submission.
            key={`leaderboard-${values.leaderboard_opt_in}`}
            aria-describedby="leaderboard_opt_in-hint"
            className="mt-0.5 accent-accent"
          />
          Show me on the weekly leaderboard
        </label>
        <p id="leaderboard_opt_in-hint" className="text-sm text-muted">
          Everyone can see your username, display name, and weekly XP there.
        </p>
      </div>

      <Button type="submit" size="md" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

const asError = (text?: string) => (text ? { text, error: true } : undefined);

function Field({
  label,
  name,
  hint,
  message,
  children,
}: {
  label: string;
  name: string;
  hint: string;
  message?: { text: string; error: boolean };
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      <p
        id={`${name}-message`}
        aria-live="polite"
        className={clsx(
          "text-sm",
          message?.error ? "text-danger" : "text-muted",
        )}
      >
        {message?.text}
      </p>
      <p id={`${name}-hint`} className="text-sm text-muted">
        {hint}
      </p>
    </div>
  );
}
