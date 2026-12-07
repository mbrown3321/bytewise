import Link from "next/link";
import { XpCounter } from "@/components/xp-counter";
import { getCurrentProfile, getMyXp } from "@/lib/profile/queries";
import { navLinkClass } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { LogOutButton } from "./log-out-button";
import { SignInLink } from "./sign-in-link";

// Reads the session cookie, so it renders at request time. Keep it inside
// Suspense so the rest of the page can stay in the static shell.
export async function UserMenu() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return <SignInLink />;

  const [profile, xp] = await Promise.all([
    orNull(getCurrentProfile(), "the profile"),
    orNull(getMyXp(), "XP"),
  ]);

  return (
    <div className="flex items-center gap-3">
      {xp !== null && <XpCounter key={data.claims.sub} total={xp} />}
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
      <Link href="/settings" className={navLinkClass}>
        Settings
      </Link>
      <LogOutButton userId={data.claims.sub} />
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
