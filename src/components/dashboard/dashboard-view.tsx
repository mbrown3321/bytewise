import Link from "next/link";
import { ProgressBar } from "@/components/progress/progress-display";
import { LEARN_PATH, lessonHref, trackHref } from "@/lib/content/urls";
import type { Dashboard } from "@/lib/progress/dashboard";

const linkClass = "font-medium text-accent hover:underline";

/** The signed-in user's dashboard: where to pick up, recent lessons, totals. */
export function DashboardView({ dashboard }: { dashboard: Dashboard }) {
  const { overall, tracks, recent } = dashboard;
  return (
    <div className="space-y-12">
      <section aria-labelledby="continue-heading">
        <h2 id="continue-heading" className="text-xl font-semibold">
          Continue where you left off
        </h2>
        {tracks.length === 0 ? (
          <p className="mt-3 text-muted">
            You haven&apos;t started a lesson yet.{" "}
            <Link href={LEARN_PATH} className={linkClass}>
              Pick a track
            </Link>{" "}
            to begin.
          </p>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {tracks.map(({ track, progress, next }) => (
              <li
                key={track.slug}
                className="rounded-xl border border-border p-5"
              >
                <h3 className="font-semibold">
                  <Link href={trackHref(track)} className="hover:underline">
                    {track.title}
                  </Link>
                </h3>
                <ProgressBar
                  progress={progress}
                  label={`${track.title} progress`}
                />
                <p className="mt-4 text-sm">
                  {next ? (
                    <Link href={lessonHref(next)} className={linkClass}>
                      Next: {next.title} →
                    </Link>
                  ) : (
                    <span className="text-muted">Track complete.</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="text-xl font-semibold">
            Recent activity
          </h2>
          <ul className="mt-4 divide-y divide-border">
            {recent.map(({ lesson, completed }) => (
              <li
                key={lessonHref(lesson)}
                className="flex items-center justify-between gap-4 py-3"
              >
                <Link href={lessonHref(lesson)} className="hover:underline">
                  {lesson.title}
                </Link>
                <span className="shrink-0 text-sm text-muted">
                  {completed ? "Completed" : "In progress"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="overall-heading">
        <h2 id="overall-heading" className="text-xl font-semibold">
          Overall progress
        </h2>
        <ProgressBar progress={overall} label="Overall progress" />
      </section>
    </div>
  );
}
