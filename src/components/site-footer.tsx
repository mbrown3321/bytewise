import Link from "next/link";
import { GIT_PATH } from "@/lib/recipes/urls";
import { LEADERBOARD_PATH, navLinkClass, REPO_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="container-page flex flex-col gap-2 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Bytewise is built in public, one commit at a time.</p>
        <div className="flex gap-4">
          <Link href={GIT_PATH} className={navLinkClass}>
            Git recipes
          </Link>
          <Link href={LEADERBOARD_PATH} className={navLinkClass}>
            Weekly leaderboard
          </Link>
          <a href={REPO_URL} className={navLinkClass}>
            Source on GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
