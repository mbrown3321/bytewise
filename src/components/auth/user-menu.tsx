import Link from "next/link";
import { logOut } from "@/lib/auth/actions";
import { getCurrentProfile } from "@/lib/profile/queries";
import { navLinkClass } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { SignInLink } from "./sign-in-link";

// Reads the session cookie, so it renders at request time. Keep it inside
// Suspense so the rest of the page can stay in the static shell.
export async function UserMenu() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return <SignInLink />;

  // A failed profile read shouldn't take the header down with it.
  const profile = await getCurrentProfile().catch((error: unknown) => {
    console.error("Couldn't load the profile for the header", error);
    return null;
  });

  return (
    <div className="flex items-center gap-3">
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
      <form action={logOut}>
        <button type="submit" className={navLinkClass}>
          Log out
        </button>
      </form>
    </div>
  );
}
