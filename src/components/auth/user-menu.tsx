import { logOut } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { navLinkClass } from "@/lib/site";
import { SignInLink } from "./sign-in-link";

// Reads the session cookie, so it renders at request time. Keep it inside
// Suspense so the rest of the page can stay in the static shell.
export async function UserMenu() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims.email;

  if (!email) return <SignInLink />;

  return (
    <div className="flex items-center gap-3">
      <span className="max-w-48 truncate text-muted" title={email}>
        {email}
      </span>
      <form action={logOut}>
        <button type="submit" className={navLinkClass}>
          Log out
        </button>
      </form>
    </div>
  );
}
