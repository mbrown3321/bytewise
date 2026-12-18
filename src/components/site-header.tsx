import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/components/auth/user-menu";
import { LEARN_PATH } from "@/lib/content/urls";
import { GIT_PATH } from "@/lib/recipes/urls";
import { LEADERBOARD_PATH, navLinkClass, REPO_URL } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="container-page flex h-14 items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 font-semibold tracking-tight"
        >
          <span
            aria-hidden
            className="grid size-7 place-items-center rounded-md bg-accent font-mono text-sm text-accent-foreground"
          >
            b
          </span>
          bytewise
        </Link>
        <nav
          aria-label="Main"
          className="flex items-center gap-3 text-sm sm:gap-5"
        >
          <Link href={LEARN_PATH} className={navLinkClass}>
            Tracks
          </Link>
          {/* On phones, the footer links to it instead. */}
          <Link href={GIT_PATH} className={`max-sm:hidden ${navLinkClass}`}>
            Git recipes
          </Link>
          {/* Phones have no room for it next to the account links. There,
              signed-in readers find it in the account menu, and everyone
              in the footer. */}
          <Link
            href={LEADERBOARD_PATH}
            className={`max-sm:hidden ${navLinkClass}`}
          >
            Leaderboard
          </Link>
          {/* The footer links to it too. */}
          <a href={REPO_URL} className={`max-sm:hidden ${navLinkClass}`}>
            GitHub
          </a>
          {/* Auth state is request-time data, so the menu streams in. The
              fallback is a plain link: it can't read the URL because it sits
              outside any Suspense boundary in the root layout. */}
          <Suspense
            fallback={
              <Link href="/login" className={navLinkClass}>
                Sign in
              </Link>
            }
          >
            <UserMenu />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
