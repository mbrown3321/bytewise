import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormWithNext } from "@/components/auth/auth-form";
import { AuthFormFallback, AuthShell } from "@/components/auth/auth-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Set new password" };

// /auth/confirm sends reset links here once it has signed the user in.
export default function ResetPasswordPage() {
  return (
    <AuthShell title="Set a new password">
      <Suspense fallback={<AuthFormFallback />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}

// Reads the session cookie, so it renders at request time. Signed out, the
// action explains that the link has expired.
async function ResetPasswordForm() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  return (
    <AuthFormWithNext
      // A rerender for another reader mustn't keep the password already typed.
      key={claims?.sub}
      mode="reset"
      reader={claims && { id: claims.sub, email: claims.email }}
    />
  );
}
