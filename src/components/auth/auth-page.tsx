import { Suspense } from "react";
import { AuthFormWithNext, type AuthMode } from "./auth-form";

// The narrow, centered column every auth page uses.
export function AuthShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {intro && <p className="text-muted">{intro}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Holds the form's space while it loads. A form here would be swapped for the
 * real one just after the page loads, wiping what had been typed or autofilled.
 */
export function AuthFormFallback() {
  return <div className="h-64" />;
}

export function AuthPage({
  mode,
  title,
  intro,
}: {
  mode: AuthMode;
  title: string;
  intro?: string;
}) {
  return (
    <AuthShell title={title} intro={intro}>
      <Suspense fallback={<AuthFormFallback />}>
        <AuthFormWithNext mode={mode} />
      </Suspense>
    </AuthShell>
  );
}
