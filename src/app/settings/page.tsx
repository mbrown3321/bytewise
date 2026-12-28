import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SettingsForm } from "@/components/profile/settings-form";
import { authHref } from "@/lib/auth/redirect";
import { getCurrentProfile } from "@/lib/profile/queries";
import { toFormValues } from "@/lib/profile/validation";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Settings />
        </Suspense>
      </div>
    </div>
  );
}

// Reads the session, so it renders at request time.
async function Settings() {
  const profile = await getCurrentProfile();
  if (!profile) redirect(authHref("/login", "/settings"));
  // Listed here, not in the form, since browsers can list different ones.
  const timezones = [
    ...new Set(["UTC", ...Intl.supportedValuesOf("timeZone")]),
  ];
  return (
    <SettingsForm
      // A rerender for another reader mustn't keep what the last one typed.
      key={profile.id}
      readerId={profile.id}
      initial={toFormValues(profile)}
      timezones={timezones}
    />
  );
}
