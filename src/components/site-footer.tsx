export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Bytewise is built in public, one commit at a time.</p>
        <a
          href="https://github.com/mbrown3321/bytewise"
          className="transition-colors hover:text-foreground"
        >
          Source on GitHub
        </a>
      </div>
    </footer>
  );
}
