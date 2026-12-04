import Link from "next/link";
import type { Module, Track } from "@/lib/content/loader";
import {
  LEARN_PATH,
  lessonHref,
  moduleHref,
  trackHref,
} from "@/lib/content/urls";
import { navLinkClass } from "@/lib/site";

// The /learn index pages: all tracks, one track's modules, and one module's
// lessons. They share a layout and differ only in what they list.

export function TracksIndex({ tracks }: { tracks: readonly Track[] }) {
  return (
    <IndexPage
      title="Tracks"
      listLabel="Tracks"
      description="Pick the starting point that fits where you are."
      empty="Tracks are on the way. Check back soon."
      items={tracks.map((track) => ({
        href: trackHref(track),
        title: track.title,
        eyebrow: track.audience,
        description: track.description,
        meta: count(track.modules.length, "module"),
      }))}
    />
  );
}

export function TrackIndex({ track }: { track: Track }) {
  return (
    <IndexPage
      crumbs={[{ href: LEARN_PATH, label: "Tracks" }]}
      eyebrow={track.audience}
      title={track.title}
      description={track.description}
      listLabel="Modules"
      empty="Modules for this track are on the way."
      items={track.modules.map((mod) => ({
        href: moduleHref(mod),
        title: mod.title,
        description: mod.description,
        meta: count(mod.lessons.length, "lesson"),
      }))}
    />
  );
}

export function ModuleIndex({ track, mod }: { track: Track; mod: Module }) {
  return (
    <IndexPage
      crumbs={[
        { href: LEARN_PATH, label: "Tracks" },
        { href: trackHref(track), label: track.title },
      ]}
      title={mod.title}
      description={mod.description}
      listLabel="Lessons"
      empty="Lessons for this module are on the way."
      items={mod.lessons.map((lesson) => ({
        href: lessonHref(lesson),
        title: lesson.title,
        description: lesson.summary,
        meta: `${lesson.minutes} min`,
      }))}
    />
  );
}

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

const eyebrowClass = "mb-1 text-sm font-medium text-accent";

type Item = {
  href: string;
  title: string;
  eyebrow?: string;
  description: string;
  meta: string;
};

function IndexPage({
  crumbs,
  eyebrow,
  title,
  description,
  listLabel,
  empty,
  items,
}: {
  crumbs?: { href: string; label: string }[];
  eyebrow?: string;
  title: string;
  description: string;
  listLabel: string;
  empty: string;
  items: Item[];
}) {
  return (
    <div className="container-page py-12 sm:py-16">
      {crumbs && (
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
      )}
      {eyebrow && (
        <p className={eyebrowClass}>{eyebrow}</p>
      )}
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-pretty text-muted">
        {description}
      </p>

      {items.length === 0 ? (
        <p className="mt-10 rounded-xl border border-dashed border-border p-6 text-muted">
          {empty}
        </p>
      ) : (
        <ol aria-label={listLabel} className="mt-10 grid gap-4">
          {items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="group block rounded-xl border border-border bg-surface p-6 transition-colors hover:border-accent"
              >
                {item.eyebrow && (
                  <p className={eyebrowClass}>{item.eyebrow}</p>
                )}
                <h2 className="text-xl font-semibold group-hover:text-accent">
                  {item.title}
                </h2>
                <p className="mt-2 text-muted">{item.description}</p>
                <p className="mt-3 font-mono text-xs text-muted">
                  {item.meta}
                </p>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
