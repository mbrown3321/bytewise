import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";

export const metadata: Metadata = { title: "Set new password" };

// /auth/confirm sends reset links here once it has signed the user in.
export default function ResetPasswordPage() {
  return <AuthPage mode="reset" title="Set a new password" />;
}
