import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import type { LessonSummary, Module, Track } from "@/lib/content/loader";
import type { AdjacentLessons } from "@/lib/content/navigation";
import {
  LEARN_PATH,
  lessonHref,
  moduleHref,
  trackHref,
} from "@/lib/content/urls";

/**
 * The frame around a lesson: breadcrumbs, title, summary, and links to the
 * previous and next lessons. `children` is the rendered lesson body.
 */
export function LessonPage({
  track,
  mod,
  lesson,
  previous,
  next,
  progress,
  children,
}: {
  track: Track;
  mod: Module;
  lesson: LessonSummary;
  /** The completion control, shown after the lesson body. */
  progress?: ReactNode;
  children: ReactNode;
} & AdjacentLessons) {
  return (
    <article className="container-page py-12 sm:py-16">
      <Breadcrumbs
        crumbs={[
          { href: LEARN_PATH, label: "Tracks" },
          { href: trackHref(track), label: track.title },
          { href: moduleHref(mod), label: mod.title },
        ]}
      />
      <header className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {lesson.title}
        </h1>
        <p className="mt-3 text-lg text-pretty text-muted">{lesson.summary}</p>
        <p className="mt-3 font-mono text-xs text-muted">
          {lesson.minutes} min read
        </p>
      </header>

      <div className="prose mt-10 max-w-3xl">{children}</div>

      {/* Per-user data: streams in after the static shell. min-h reserves
          the row so the pager doesn't shift when it arrives. */}
      {progress && (
        <div className="mt-12 min-h-10 max-w-3xl">
          <Suspense fallback={null}>{progress}</Suspense>
        </div>
      )}

      {(previous || next) && (
        <nav
          aria-label="Lessons"
          className="mt-16 grid max-w-3xl gap-4 border-t border-border pt-8 sm:grid-cols-2"
        >
          {previous && <PagerLink lesson={previous} rel="prev" />}
          {next && <PagerLink lesson={next} rel="next" />}
        </nav>
      )}
    </article>
  );
}

const PAGER = {
  prev: { label: "Previous", before: "← ", after: "", align: "" },
  next: {
    label: "Next",
    before: "",
    after: " →",
    align: "text-right sm:col-start-2",
  },
};

function PagerLink({
  lesson,
  rel,
}: {
  lesson: LessonSummary;
  rel: keyof typeof PAGER;
}) {
  const { label, before, after, align } = PAGER[rel];
  return (
    <Link
      href={lessonHref(lesson)}
      rel={rel}
      className={`group block rounded-xl border border-border bg-surface p-4 transition-colors hover:border-accent ${align}`}
    >
      <span className="block text-sm text-muted">
        <span aria-hidden>{before}</span>
        {label}
        <span aria-hidden>{after}</span>
      </span>
      <span className="mt-1 block font-medium group-hover:text-accent">
        {lesson.title}
      </span>
    </Link>
  );
}
