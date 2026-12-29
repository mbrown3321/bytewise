"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect } from "react";
import { Button } from "@/components/button";
import { ReaderField } from "@/components/profile/reader-field";
import {
  logIn,
  requestPasswordReset,
  signUp,
  updatePassword,
} from "@/lib/auth/actions";
import { authHref } from "@/lib/auth/redirect";
import { checkReader } from "@/lib/profile/reader";
import { linkClass } from "@/lib/site";
import { type AuthFormState, MIN_PASSWORD_LENGTH } from "@/lib/auth/validation";

export type AuthMode = "login" | "signup" | "forgot" | "reset";

type Copy = {
  action: (prev: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  submit: string;
  pending: string;
  // Which fields the form shows. A new password gets a hint and a minimum.
  email: boolean;
  password?: "current-password" | "new-password";
  passwordLabel?: string;
  // Shown beside the password label.
  passwordAction?: React.ReactNode;
  // A link to another auth page, keeping `next`.
  switchTo?: { prompt: string; label: string; page: "/login" | "/signup" };
  checkEmail?: (email?: string) => React.ReactNode;
};

const COPY: Record<AuthMode, Copy> = {
  login: {
    action: logIn,
    submit: "Log in",
    pending: "Logging in…",
    email: true,
    password: "current-password",
    passwordAction: (
      <Link href="/forgot-password" className={linkClass}>
        Forgot password?
      </Link>
    ),
    switchTo: {
      prompt: "New to Bytewise?",
      label: "Create an account",
      page: "/signup",
    },
  },
  signup: {
    action: signUp,
    submit: "Create account",
    pending: "Creating account…",
    email: true,
    password: "new-password",
    switchTo: {
      prompt: "Already have an account?",
      label: "Log in",
      page: "/login",
    },
    checkEmail: (email) => (
      <>
        If <strong>{email}</strong> doesn&apos;t have an account yet, we sent it
        a confirmation link. Follow the link to finish signing up.
      </>
    ),
  },
  forgot: {
    action: requestPasswordReset,
    submit: "Send reset link",
    pending: "Sending…",
    email: true,
    switchTo: { prompt: "Remembered it?", label: "Log in", page: "/login" },
    checkEmail: (email) => (
      <>
        If <strong>{email}</strong> has an account, we sent it a link to reset
        your password. The link expires in an hour.
      </>
    ),
  },
  reset: {
    action: updatePassword,
    submit: "Set password",
    pending: "Saving…",
    email: false,
    password: "new-password",
    passwordLabel: "New password",
  },
};

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 aria-[invalid=true]:border-danger";

// Reads `?next=` so the user returns to where they started. Render it inside
// Suspense, as useSearchParams needs.
export function AuthFormWithNext(props: Omit<AuthFormProps, "next">) {
  const next = useSearchParams().get("next") ?? undefined;
  return <AuthForm {...props} next={next} />;
}

type AuthFormProps = {
  mode: AuthMode;
  next?: string;
  /** Whose password a "reset" form sets: the reader it was rendered for. */
  reader?: { id: string; email?: string };
};

export function AuthForm({ mode, next, reader }: AuthFormProps) {
  const copy = COPY[mode];
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    copy.action,
    {},
  );

  // It may have been refused because someone else signed in, so reload if so.
  const readerId = reader?.id;
  useEffect(() => {
    if (readerId && state.error) void checkReader();
  }, [readerId, state]);

  if (state.checkEmail && copy.checkEmail) {
    return (
      <div role="status" className="space-y-2">
        <h2 className="text-lg font-semibold">Check your email</h2>
        <p className="text-muted">{copy.checkEmail(state.email)}</p>
      </div>
    );
  }

  const errors = state.fieldErrors ?? {};
  const isNewPassword = copy.password === "new-password";
  const hint = isNewPassword
    ? `At least ${MIN_PASSWORD_LENGTH} characters.`
    : undefined;

  return (
    <form action={formAction} noValidate className="space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      {reader && <ReaderField readerId={reader.id} />}
      {reader?.email && (
        <p className="text-muted">
          For <strong className="break-words">{reader.email}</strong>
        </p>
      )}
      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          {state.error}
        </p>
      )}
      {copy.email && (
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
      )}
      {copy.password && (
        <Field
          label={copy.passwordLabel ?? "Password"}
          name="password"
          error={errors.password}
          hint={hint}
          action={copy.passwordAction}
        >
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={copy.password}
            required
            minLength={isNewPassword ? MIN_PASSWORD_LENGTH : undefined}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={describedBy("password", errors.password, hint)}
            className={inputClass}
          />
        </Field>
      )}
      <Button type="submit" size="md" disabled={pending} className="w-full">
        {pending ? copy.pending : copy.submit}
      </Button>
      {copy.switchTo && (
        <p className="text-center text-sm text-muted">
          {copy.switchTo.prompt}{" "}
          <Link
            href={authHref(copy.switchTo.page, next ?? "/")}
            className={linkClass}
          >
            {copy.switchTo.label}
          </Link>
        </p>
      )}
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
  action,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  // Shown at the end of the label row, like a "Forgot password?" link.
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <label htmlFor={name} className="block font-medium">
          {label}
        </label>
        {action}
      </div>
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
