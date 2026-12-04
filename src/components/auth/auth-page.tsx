import { Suspense } from "react";
import { AuthForm, AuthFormWithNext } from "./auth-form";

export function AuthPage({
  mode,
  title,
}: {
  mode: "login" | "signup";
  title: string;
}) {
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Suspense fallback={<AuthForm mode={mode} />}>
          <AuthFormWithNext mode={mode} />
        </Suspense>
      </div>
    </div>
  );
}
