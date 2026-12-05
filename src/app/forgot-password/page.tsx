import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage
      mode="forgot"
      title="Reset your password"
      intro="Enter your email and we'll send you a link to set a new password."
    />
  );
}
