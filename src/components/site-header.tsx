import Link from "next/link";
import { navLinkClass, REPO_URL } from "@/lib/site";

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
        <nav aria-label="Main" className="flex items-center gap-5 text-sm">
          <Link href="/#tracks" className={navLinkClass}>
            Tracks
          </Link>
          <a href={REPO_URL} className={navLinkClass}>
            GitHub
          </a>
        </nav>
      </div>
    </header>
  );
}
