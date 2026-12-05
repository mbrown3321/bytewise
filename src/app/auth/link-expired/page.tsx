import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-page";
import { linkClass } from "@/lib/site";

export const metadata: Metadata = { title: "Link expired" };

export default function LinkExpiredPage() {
  return (
    <AuthShell
      title="That link didn't work"
      intro="Email links work once and expire after an hour. If you already confirmed your email, log in. To reset your password, request a new link."
    >
      <div className="flex gap-4">
        <Link href="/login" className={linkClass}>
          Log in
        </Link>
        <Link href="/forgot-password" className={linkClass}>
          Reset your password
        </Link>
      </div>
    </AuthShell>
  );
}
