import type { Metadata } from "next";
import { Suspense } from "react";
import {
  LeaderboardView,
  type LeaderboardViewer,
} from "@/components/leaderboard/leaderboard-view";
import { getWeeklyLeaderboard } from "@/lib/leaderboard/queries";
import { getCurrentProfile } from "@/lib/profile/queries";

export const metadata: Metadata = { title: "Weekly leaderboard" };

export default function LeaderboardPage() {
  return (
    <div className="container-page py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-4 text-3xl font-semibold tracking-tight">
          Weekly leaderboard
        </h1>
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Leaderboard />
        </Suspense>
      </div>
    </div>
  );
}

// Reads the session and this week's XP, so it renders at request time.
async function Leaderboard() {
  const [entries, profile] = await Promise.all([
    getWeeklyLeaderboard(),
    getCurrentProfile(),
  ]);
  const viewer: LeaderboardViewer = profile && {
    username: profile.username,
    optedIn: profile.leaderboard_opt_in,
  };
  return <LeaderboardView entries={entries} viewer={viewer} now={new Date()} />;
}
