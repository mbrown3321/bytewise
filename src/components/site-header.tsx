import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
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
          <Link
            href="/#tracks"
            className="text-muted transition-colors hover:text-foreground"
          >
            Tracks
          </Link>
          <a
            href="https://github.com/mbrown3321/bytewise"
            className="text-muted transition-colors hover:text-foreground"
          >
            GitHub
          </a>
        </nav>
      </div>
    </header>
  );
}
