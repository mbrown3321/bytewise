import Link from "next/link";
import { BadgeToast } from "@/components/badge-toast";
import { RecordReader } from "@/components/profile/reader-field";
import { TimezoneSync } from "@/components/profile/timezone-sync";
import { XpCounter } from "@/components/xp-counter";
import {
  getCurrentProfile,
  getMyBadgeIds,
  getMyStreaks,
  getMyXp,
} from "@/lib/profile/queries";
import { LEADERBOARD_PATH, navLinkClass } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { AccountMenu } from "./account-menu";
import { LogOutButton } from "./log-out-button";
import { SignInLink } from "./sign-in-link";

// Reads the session cookie, so it renders at request time. Keep it inside
// Suspense so the rest of the page can stay in the static shell.
export async function UserMenu() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return <SignInLink />;

  const [profile, xp, streaks, badgeIds] = await Promise.all([
    orNull(getCurrentProfile(), "the profile"),
    orNull(getMyXp(), "XP"),
    orNull(getMyStreaks(), "streaks"),
    orNull(getMyBadgeIds(), "badges"),
  ]);
  const streak = streaks?.current_streak;

  return (
    <div className="flex items-center gap-3">
      <RecordReader readerId={data.claims.sub} />
      {streak ? (
        <span title={`${streak}-day streak`} className="whitespace-nowrap">
          <span aria-hidden>🔥 {streak}</span>
          <span className="sr-only">{streak}-day streak</span>
        </span>
      ) : null}
      {xp !== null && <XpCounter key={data.claims.sub} total={xp} />}
      <BadgeToast key={`badges-${data.claims.sub}`} earnedIds={badgeIds} />
      <AccountMenu>
        {profile && (
          <Link
            href={`/u/${profile.username}`}
            className={`max-w-48 truncate ${navLinkClass}`}
            title="Your profile"
          >
            {profile.username}
          </Link>
        )}
        <Link href="/dashboard" className={navLinkClass}>
          Dashboard
        </Link>
        {/* The header shows it on wider screens. */}
        <Link href={LEADERBOARD_PATH} className={`sm:hidden ${navLinkClass}`}>
          Leaderboard
        </Link>
        <Link href="/settings" className={navLinkClass}>
          Settings
        </Link>
        <LogOutButton />
      </AccountMenu>
      {profile && !profile.timezone && <TimezoneSync />}
    </div>
  );
}

// A failed read shouldn't take the header down with it.
function orNull<T>(read: Promise<T>, what: string): Promise<T | null> {
  return read.catch((error: unknown) => {
    console.error(`Couldn't load ${what} for the header`, error);
    return null;
  });
}
