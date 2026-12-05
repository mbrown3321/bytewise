import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { authHref } from "@/lib/auth/redirect";
import { getTracks } from "@/lib/content/loader";
import { buildDashboard } from "@/lib/progress/dashboard";
import { getLessonActivity } from "@/lib/progress/data";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="container-page py-12 sm:py-16">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Dashboard</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <UserDashboard />
      </Suspense>
    </div>
  );
}

// Reads the session, so it renders at request time.
async function UserDashboard() {
  const rows = await getLessonActivity();
  if (!rows) redirect(authHref("/login", "/dashboard"));
  return <DashboardView dashboard={buildDashboard(getTracks(), rows)} />;
}
