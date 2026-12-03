import { navLinkClass, REPO_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="container-page flex flex-col gap-2 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Bytewise is built in public, one commit at a time.</p>
        <a href={REPO_URL} className={navLinkClass}>
          Source on GitHub
        </a>
      </div>
    </footer>
  );
}
