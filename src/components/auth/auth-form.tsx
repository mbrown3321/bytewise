"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { logIn, signUp } from "@/lib/auth/actions";
import { authHref } from "@/lib/auth/redirect";
import { type AuthFormState, MIN_PASSWORD_LENGTH } from "@/lib/auth/validation";

type Mode = "login" | "signup";

const COPY = {
  login: {
    action: logIn,
    submit: "Log in",
    pending: "Logging in…",
    autoComplete: "current-password",
    hint: undefined,
    minLength: undefined,
    switchPrompt: "New to Bytewise?",
    switchLabel: "Create an account",
    switchPage: "/signup",
  },
  signup: {
    action: signUp,
    submit: "Create account",
    pending: "Creating account…",
    autoComplete: "new-password",
    hint: `At least ${MIN_PASSWORD_LENGTH} characters.`,
    minLength: MIN_PASSWORD_LENGTH,
    switchPrompt: "Already have an account?",
    switchLabel: "Log in",
    switchPage: "/login",
  },
} as const;

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 aria-[invalid=true]:border-danger";

// Reads `?next=` so the user returns to where they started. Rendered inside
// Suspense; the fallback is the same form without it.
export function AuthFormWithNext({ mode }: { mode: Mode }) {
  const next = useSearchParams().get("next") ?? undefined;
  return <AuthForm mode={mode} next={next} />;
}

export function AuthForm({ mode, next }: { mode: Mode; next?: string }) {
  const copy = COPY[mode];
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    copy.action,
    {},
  );

  if (state.checkEmail) {
    return (
      <div role="status" className="space-y-2">
        <h2 className="text-lg font-semibold">Check your email</h2>
        <p className="text-muted">
          If <strong>{state.email}</strong> doesn&apos;t have an account yet, we
          sent it a confirmation link. Follow the link to finish signing up.
        </p>
      </div>
    );
  }

  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} noValidate className="space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          {state.error}
        </p>
      )}
      <Field label="Email" name="email" error={errors.email}>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          // Remount so defaultValue applies after each submission.
          key={state.email}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy("email", errors.email)}
          className={inputClass}
        />
      </Field>
      <Field
        label="Password"
        name="password"
        error={errors.password}
        hint={copy.hint}
      >
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={copy.autoComplete}
          required
          minLength={copy.minLength}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={describedBy("password", errors.password, copy.hint)}
          className={inputClass}
        />
      </Field>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-accent px-4 py-2 font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? copy.pending : copy.submit}
      </button>
      <p className="text-center text-sm text-muted">
        {copy.switchPrompt}{" "}
        <Link
          href={authHref(copy.switchPage, next ?? "/")}
          className="text-accent hover:underline"
        >
          {copy.switchLabel}
        </Link>
      </p>
    </form>
  );
}

// The id of the message Field shows under the input, if any.
function describedBy(name: string, error?: string, hint?: string) {
  if (error) return `${name}-error`;
  if (hint) return `${name}-hint`;
  return undefined;
}

function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${name}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={`${name}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
