import Link from "next/link";
import { navLinkClass } from "@/lib/site";

export type Crumb = { href: string; label: string };

/** Links to the pages above the current one, outermost first. */
export function Breadcrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-sm">
      <ol className="flex flex-wrap items-center gap-2">
        {crumbs.map((crumb, i) => (
          <li key={crumb.href} className="flex items-center gap-2">
            {i > 0 && (
              <span aria-hidden className="text-muted">
                /
              </span>
            )}
            <Link href={crumb.href} className={navLinkClass}>
              {crumb.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
